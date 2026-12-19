// The macOS signing state (p9-auto-update, D75, AC2). On macOS the app is `in-place` only when its code signature is present
// and has a team id. The state is read with the system's `codesign` program, run through the local environment's process
// part, so this folder imports no Node process module. Any failure is unknown (null), which the install mode reads as
// `notify`, the safe mode.

import { dirname } from 'node:path';
import { localEnvironment } from '../env';

/** The time the check may take before it is unknown. */
export const SIGNED_CHECK_TIMEOUT_MS = 10_000;

/**
 * Reads codesign's report: true when a team identifier is set, false when the code is not signed at all or has no team
 * (`TeamIdentifier=not set`), and null when the report says neither. codesign writes its report to stderr, so the caller
 * passes both streams together.
 */
export function signedFromReport(report: string): boolean | null {
  if (/code object is not signed at all/i.test(report)) return false;
  const team = /TeamIdentifier=(\S+)/.exec(report);
  if (team === null) return null;
  return team[1] !== 'not';
}

/**
 * The app bundle that holds the running executable: `SDD Harness.app/Contents/MacOS/SDD Harness` goes up three folders.
 * Only the path is computed here; nothing is read.
 */
export function appBundleOf(executablePath: string): string {
  return dirname(dirname(dirname(executablePath)));
}

/** The signing state of the app bundle at `bundle` (macOS only). Null when it cannot be read or the check times out. */
export async function macSigned(bundle: string): Promise<boolean | null> {
  let report = '';
  const outcome = await localEnvironment().process.spawn(
    'codesign',
    ['-dv', '--verbose=2', bundle],
    {
      cwd: dirname(bundle),
      env: process.env,
      timeoutMs: SIGNED_CHECK_TIMEOUT_MS,
      network: 'none',
      onOutput: (chunk) => {
        report += chunk.toString('utf8');
      },
    },
  );
  if (!outcome.started || outcome.timedOut || outcome.aborted) return null;
  return signedFromReport(report);
}
