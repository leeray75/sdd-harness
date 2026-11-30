// The Add server dialog's view helpers (p4-ssh-server-add, D48): plain functions the dialog and the Where step call, with
// no React and no DOM. The form checks and the request shape are in src/shared/ssh-server-form.ts; these are the panel
// each probe answer opens, the texts the panels show, and the empty form.

import {
  secretKindForAuth,
  serverAuthOf,
  serverFormReason,
  type AddServerRequest,
  type ProbeOutcome,
  type ServerForm,
} from '../../../shared/ssh-server-form';

/**
 * The panels of the dialog. `before` is the saved server waiting for its own Check host key click (no probe yet);
 * `probing` is the connect that is still running.
 */
export type ServerPanel =
  'details' | 'before' | 'probing' | 'fingerprint' | 'changed' | 'failed' | 'result';

/** The panel a probe answer opens: trusted goes straight to the result, the others show their own panel. */
export function panelOfProbe(
  outcome: ProbeOutcome,
): Exclude<ServerPanel, 'details' | 'before' | 'probing'> {
  return outcome.kind === 'trusted' ? 'result' : outcome.kind;
}

/** The line of the before-a-probe panel: the server is saved, and nothing is trusted until its key is checked. */
export const BEFORE_PROBE_TEXT = 'Saved, not trusted yet. Check its host key to use it.';

/** The line under the fingerprint: how the user checks it before trusting it. */
export const FINGERPRINT_HINT =
  "Check this matches the server's key (run ssh-keygen -lf on the server's host key) before you trust it.";

/** The line of the changed panel. A changed key is never trusted here (D43). */
export const CHANGED_TEXT = "This server's host key has changed, so it cannot be trusted here";

/** The line of the result panel when the sign-in check worked. */
export function signedInText(name: string): string {
  return `Signed in to ${name}`;
}

/** The line of the result panel when the key is pinned but the sign-in check failed. */
export function signInFailedText(reason: string): string {
  return `The key is trusted, but sign-in failed: ${reason}`;
}

/** The question the remove confirmation asks. */
export function removeQuestion(name: string): string {
  return `Remove ${name}? Its password or passphrase is deleted too.`;
}

/** The label of the secret field for a form's sign-in method. */
export function secretLabelOf(form: ServerForm): string {
  const kind = secretKindForAuth(serverAuthOf(form));
  return kind === 'passphrase' ? 'Key passphrase' : 'Password';
}

/** The empty form the dialog opens with: port 22 and the password method, which needs no file. */
export function initialServerForm(): ServerForm {
  return {
    name: '',
    host: '',
    port: '22',
    user: '',
    method: 'password',
    keyPath: '',
    hasPassphrase: false,
    secret: '',
  };
}

/**
 * The form once the server is saved: the password or passphrase is dropped, since main now holds it (AC9). The other
 * fields stay, so a failed probe can be shown without typing them again.
 */
export function formAfterAdd(form: ServerForm): ServerForm {
  return { ...form, secret: '' };
}

/**
 * The request Save sends, or null while the form has a reason it cannot be saved. The name is trimmed here; the
 * other fields go as typed, because the shared checks refuse a space in them rather than trim it.
 */
export function addRequestOf(form: ServerForm): AddServerRequest | null {
  if (serverFormReason(form) !== null) return null;
  const auth = serverAuthOf(form);
  const base = {
    name: form.name.trim(),
    host: form.host,
    port: Number(form.port),
    user: form.user,
    auth,
  };
  return secretKindForAuth(auth) === null ? base : { ...base, secret: form.secret };
}
