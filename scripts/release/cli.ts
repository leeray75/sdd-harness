// Thin CLI for the release workflow (p9-signed-builds, D74). The rules are in ./release.ts; this file
// only reads and writes files and reads the secret flags from the environment. Run by
// .github/workflows/release.yml as
//   node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --import ./scripts/register-ts-resolve.mjs scripts/release/cli.ts <command> [options]
//
// Commands:
//   tag-check --ref-name <name>           exit 1 unless the ref name is `v` + the package.json version
//   signing-record --os <os> --out <file> writes the OS's signing state (secret flags from HAS_<NAME>)
//   checksums --dir <dir> --out <file>    writes SHA256SUMS.txt for the installers in <dir>
//   notes --records <dir> --out <file> [--body <file>]
//                                         writes the release body with the signing block
//
// The secret flags are the booleans HAS_CSC_LINK, HAS_WIN_CSC_LINK and so on. A secret's value is
// never read here and never printed.

import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  TARGET_OSES,
  isInstallerName,
  mergeReleaseBody,
  parseSigningRecords,
  releaseNotesLines,
  signingRecordText,
  signingState,
  sha256SumsText,
  tagMatchesVersion,
  expectedTag,
  versionFromPackageJson,
  type FileDigest,
  type TargetOs,
} from './release';

const ROOT = resolve(fileURLToPath(new URL('../..', import.meta.url)));

// Every secret the workflow may pass; only its presence is read.
const SECRET_NAMES = [
  'CSC_LINK',
  'CSC_KEY_PASSWORD',
  'APPLE_API_KEY',
  'APPLE_API_KEY_ID',
  'APPLE_API_ISSUER',
  'WIN_CSC_LINK',
  'WIN_CSC_KEY_PASSWORD',
] as const;

function option(args: readonly string[], name: string): string | undefined {
  const at = args.indexOf(`--${name}`);
  if (at === -1) return undefined;
  const value = args[at + 1];
  if (value === undefined || value.startsWith('--')) throw new Error(`--${name} needs a value`);
  return value;
}

function required(args: readonly string[], name: string): string {
  const value = option(args, name);
  if (value === undefined) throw new Error(`--${name} is required`);
  return value;
}

function setSecretNames(env: NodeJS.ProcessEnv): Set<string> {
  return new Set(SECRET_NAMES.filter((name) => env[`HAS_${name}`] === 'true'));
}

function parseOs(value: string): TargetOs {
  if ((TARGET_OSES as readonly string[]).includes(value)) return value as TargetOs;
  throw new Error(`unknown OS: ${value}`);
}

function tagCheck(args: readonly string[]): number {
  const refName = option(args, 'ref-name') ?? '';
  const version = versionFromPackageJson(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  if (tagMatchesVersion(refName, version)) {
    console.log(`Tag ${refName} matches package.json version ${version}.`);
    return 0;
  }
  const shown = refName === '' ? '(no tag)' : refName;
  console.error(
    `The ref ${shown} does not match package.json version ${version}. Expected the tag ${expectedTag(version)}. Stopping before any build.`,
  );
  return 1;
}

function signingRecord(args: readonly string[], env: NodeJS.ProcessEnv): number {
  const os = parseOs(required(args, 'os'));
  const state = signingState(os, setSecretNames(env));
  writeFileSync(required(args, 'out'), signingRecordText(os, state));
  console.log(`${os}: ${state}`);
  return 0;
}

function sha256Of(path: string): Promise<string> {
  return new Promise((done, failed) => {
    const hash = createHash('sha256');
    const stream = createReadStream(path);
    stream.on('data', (chunk) => hash.update(chunk));
    stream.on('error', failed);
    stream.on('end', () => done(hash.digest('hex')));
  });
}

async function checksums(args: readonly string[]): Promise<number> {
  const dir = required(args, 'dir');
  const names = readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && isInstallerName(entry.name))
    .map((entry) => entry.name);
  if (names.length === 0) throw new Error(`no installers in ${dir}`);
  const files: FileDigest[] = [];
  for (const name of names) {
    files.push({ name, sha256: await sha256Of(join(dir, name)) });
  }
  writeFileSync(required(args, 'out'), sha256SumsText(files));
  console.log(`Wrote ${files.length} checksums.`);
  return 0;
}

function notes(args: readonly string[]): number {
  const recordsDir = required(args, 'records');
  const records = readdirSync(recordsDir)
    .filter((name) => name.endsWith('.json'))
    .map((name) => readFileSync(join(recordsDir, name), 'utf8'));
  const states = parseSigningRecords(records);
  const bodyPath = option(args, 'body');
  const existing =
    bodyPath !== undefined && existsSync(bodyPath) ? readFileSync(bodyPath, 'utf8') : '';
  writeFileSync(required(args, 'out'), mergeReleaseBody(existing, releaseNotesLines(states)));
  console.log('Wrote the release body with the signing lines.');
  return 0;
}

async function main(argv: readonly string[]): Promise<number> {
  const [command, ...args] = argv;
  switch (command) {
    case 'tag-check':
      return tagCheck(args);
    case 'signing-record':
      return signingRecord(args, process.env);
    case 'checksums':
      return checksums(args);
    case 'notes':
      return notes(args);
    default:
      console.error(
        'usage: cli.ts tag-check | signing-record | checksums | notes (see the file header)',
      );
      return 2;
  }
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (error: unknown) => {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  },
);
