// Pure release rules for the release workflow (p9-signed-builds, D74). No file, network or process
// access here: the thin CLI in cli.ts reads and writes the files and environment variables.
//
// Signing is turned on only by electron-builder's standard secrets, which the workflow passes as
// environment variables. These functions see only the names of the secrets that are set, never
// their values.

export const TARGET_OSES = ['windows', 'macos', 'linux'] as const;
export type TargetOs = (typeof TARGET_OSES)[number];

export const MAC_SIGNED_NOTARIZED = 'signed and notarized';
export const MAC_SIGNED = 'signed, not notarized';
export const MAC_UNSIGNED = 'unsigned';
export const WINDOWS_SIGNED = 'signed';
export const WINDOWS_UNSIGNED = 'unsigned';
export const LINUX_STATE = 'unsigned, check the SHA-256 sum';

// The secrets each OS reads (electron-builder's names). Only these decide the state.
export const MAC_CERTIFICATE_SECRET = 'CSC_LINK';
export const MAC_NOTARY_SECRETS = [
  'APPLE_API_KEY',
  'APPLE_API_KEY_ID',
  'APPLE_API_ISSUER',
] as const;
export const WINDOWS_CERTIFICATE_SECRET = 'WIN_CSC_LINK';

// The installers the release carries: electron-builder's targets in electron-builder.yml.
const INSTALLER_EXTENSIONS = ['.exe', '.dmg', '.zip', '.AppImage', '.deb'] as const;

export const SIGNING_BLOCK_START = '<!-- sdd-signing:start -->';
export const SIGNING_BLOCK_END = '<!-- sdd-signing:end -->';

/** The signing state of one OS, from the names of the secrets that are set. */
export function signingState(os: TargetOs, setSecrets: ReadonlySet<string>): string {
  if (os === 'linux') return LINUX_STATE;
  if (os === 'windows') {
    return setSecrets.has(WINDOWS_CERTIFICATE_SECRET) ? WINDOWS_SIGNED : WINDOWS_UNSIGNED;
  }
  // macOS: notarization needs the certificate and all three Apple API values.
  if (!setSecrets.has(MAC_CERTIFICATE_SECRET)) return MAC_UNSIGNED;
  const notary = MAC_NOTARY_SECRETS.every((name) => setSecrets.has(name));
  return notary ? MAC_SIGNED_NOTARIZED : MAC_SIGNED;
}

/** The signing state of every OS. */
export function signingStates(setSecrets: ReadonlySet<string>): Record<TargetOs, string> {
  return {
    windows: signingState('windows', setSecrets),
    macos: signingState('macos', setSecrets),
    linux: signingState('linux', setSecrets),
  };
}

/** The release-notes lines that say which builds are signed. */
export function releaseNotesLines(states: Record<TargetOs, string>): string[] {
  return [
    '## Signing',
    '',
    `- Windows (x64 installer): ${states.windows}`,
    `- macOS (Apple silicon and Intel): ${states.macos}`,
    `- Linux (x64 AppImage and deb): ${states.linux}`,
  ];
}

/**
 * The release body with the signing block set to `lines`: an existing block (from an earlier run)
 * is replaced, otherwise the block is added after the text that is there.
 */
export function mergeReleaseBody(existing: string, lines: readonly string[]): string {
  const block = [SIGNING_BLOCK_START, ...lines, SIGNING_BLOCK_END].join('\n');
  const start = existing.indexOf(SIGNING_BLOCK_START);
  const end = existing.indexOf(SIGNING_BLOCK_END);
  if (start !== -1 && end > start) {
    const before = existing.slice(0, start);
    const after = existing.slice(end + SIGNING_BLOCK_END.length);
    return `${before}${block}${after}`;
  }
  const head = existing.trimEnd();
  return head === '' ? `${block}\n` : `${head}\n\n${block}\n`;
}

/** The tag a release of this version is pushed with: `v` and the version, nothing else. */
export function expectedTag(version: string): string {
  return `v${version}`;
}

/** True when the ref name is exactly the tag for the version (a suffix such as `-rc1` does not match). */
export function tagMatchesVersion(refName: string, version: string): boolean {
  return refName === expectedTag(version);
}

/** The `version` field of a package.json text. */
export function versionFromPackageJson(text: string): string {
  const parsed: unknown = JSON.parse(text);
  if (typeof parsed !== 'object' || parsed === null || !('version' in parsed)) {
    throw new Error('package.json has no version field');
  }
  const version = (parsed as { version: unknown }).version;
  if (typeof version !== 'string' || version === '') {
    throw new Error('package.json version is not a non-empty string');
  }
  return version;
}

/** True for the installer files a release carries (the blockmap and update files are not installers). */
export function isInstallerName(fileName: string): boolean {
  const lower = fileName.toLowerCase();
  return INSTALLER_EXTENSIONS.some((extension) => lower.endsWith(extension.toLowerCase()));
}

export interface FileDigest {
  readonly name: string;
  readonly sha256: string;
}

/**
 * The SHA256SUMS.txt text: one `<hex>  <file name>` line per installer, sorted by file name, in the
 * format `sha256sum` writes (two spaces, a trailing newline).
 */
export function sha256SumsText(files: readonly FileDigest[]): string {
  const seen = new Set<string>();
  for (const file of files) {
    if (!/^[0-9a-f]{64}$/.test(file.sha256)) {
      throw new Error(`not a SHA-256 hex digest for ${file.name}`);
    }
    if (file.name === '' || /[\r\n/\\]/.test(file.name)) {
      throw new Error(`not a plain file name: ${JSON.stringify(file.name)}`);
    }
    if (seen.has(file.name)) throw new Error(`duplicate file name: ${file.name}`);
    seen.add(file.name);
  }
  const sorted = [...files].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return sorted.map((file) => `${file.sha256}  ${file.name}\n`).join('');
}

/** The text one OS's job writes to record its signing state, read by the final job. */
export function signingRecordText(os: TargetOs, state: string): string {
  return `${JSON.stringify({ os, state })}\n`;
}

/** The states the records hold, one per OS. Throws when an OS is missing or appears twice. */
export function parseSigningRecords(texts: readonly string[]): Record<TargetOs, string> {
  const states: Partial<Record<TargetOs, string>> = {};
  for (const text of texts) {
    const parsed: unknown = JSON.parse(text);
    if (typeof parsed !== 'object' || parsed === null) throw new Error('bad signing record');
    const { os, state } = parsed as { os?: unknown; state?: unknown };
    if (typeof os !== 'string' || !(TARGET_OSES as readonly string[]).includes(os)) {
      throw new Error(`unknown OS in signing record: ${String(os)}`);
    }
    if (typeof state !== 'string') throw new Error(`no state in signing record for ${os}`);
    const key = os as TargetOs;
    if (states[key] !== undefined) throw new Error(`two signing records for ${key}`);
    states[key] = state;
  }
  for (const os of TARGET_OSES) {
    if (states[os] === undefined) throw new Error(`no signing record for ${os}`);
  }
  return states as Record<TargetOs, string>;
}
