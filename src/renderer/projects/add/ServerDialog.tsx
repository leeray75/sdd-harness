import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '../../components/Button';
import type { WizardServer } from '../../../shared/add-project';
import type { AddServerRequest, ServerForm } from '../../../shared/ssh-server-form';
import { serverFormReason, secretKindForAuth, serverAuthOf } from '../../../shared/ssh-server-form';
import '../Dialog.css';
import './ServerDialog.css';
import {
  addRequestOf,
  BEFORE_PROBE_TEXT,
  formAfterAdd,
  CHANGED_TEXT,
  FINGERPRINT_HINT,
  initialServerForm,
  panelOfProbe,
  removeQuestion,
  secretLabelOf,
  signedInText,
  signInFailedText,
  type ServerPanel,
} from './server-view';

const FAILED_REASON = 'the action failed';

/** The line of the host-key panel while its probe runs (the status region reads it too). */
const CHECKING_HOST_KEY = 'Checking the host key…';

/** Runs one bridge call. Resolves its answer, or null when the call throws. */
async function guarded<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    return await call();
  } catch {
    return null;
  }
}

export interface ServerDialogProps {
  /** The saved server to check again (its host key is not trusted yet), or null to add a server. */
  server: WizardServer | null;
  /** Called when the dialog closes. `trusted` is the id of the server this dialog pinned, or null. */
  onDone: (trusted: string | null) => void;
}

/**
 * The Add server dialog (p4-ssh-server-add, D48). Panels: the details (Save only saves), before a probe (the saved server,
 * and Check host key, which is the one click that probes), the host key (the fingerprint to confirm, or why it cannot be
 * trusted) and the result (the sign-in check). Opened from the card's Check host key, it starts at the before-a-probe
 * panel and runs no probe on open. Not now and Escape close it, and the server stays saved and untrusted.
 */
export function ServerDialog({ server, onDone }: ServerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // The control that opened the dialog gets the focus back when it closes.
  const opener = useRef<HTMLElement | null>(
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  const trustedRef = useRef<string | null>(null);
  const titleId = useId();
  const nameId = useId();
  const hostId = useId();
  const portId = useId();
  const userId = useId();
  const keyId = useId();
  const passphraseId = useId();
  const methodName = useId();
  const alertId = useId();
  const passphraseCheckId = useId();

  const [panel, setPanel] = useState<ServerPanel>(server === null ? 'details' : 'before');
  const [form, setForm] = useState<ServerForm>(initialServerForm);
  const [serverId, setServerId] = useState<string | null>(server?.id ?? null);
  const [serverName, setServerName] = useState(server?.name ?? '');
  const [fingerprint, setFingerprint] = useState('');
  const [failReason, setFailReason] = useState('');
  const [signIn, setSignIn] = useState('');
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  /**
   * Asks main for the host key of a saved server, and opens the panel its answer gives. Only the Check host key button
   * calls it, so each probe has its own user gesture (D33). The caller shows the probing panel and sets busy first.
   */
  async function runProbe(id: string, name: string) {
    const result = await guarded(() => window.harness.servers.probe({ server: id }));
    setBusy(false);
    if (result === null || !result.ok) {
      setFailReason(result === null ? FAILED_REASON : result.reason);
      setPanel('failed');
      return;
    }
    const outcome = result.outcome;
    if (outcome.kind === 'fingerprint') setFingerprint(outcome.fingerprint);
    if (outcome.kind === 'failed') setFailReason(outcome.reason);
    if (outcome.kind === 'trusted') {
      // Already pinned: the probe's own connect signed in, so the result says so.
      trustedRef.current = id;
      setSignIn(signedInText(name));
    }
    setPanel(panelOfProbe(outcome));
  }

  // Opened once: showModal. No probe runs on open; the before-a-probe panel waits for its own click.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
  }, []);

  function update(patch: Partial<ServerForm>) {
    setRefusal(null);
    setForm((previous) => ({ ...previous, ...patch }));
  }

  /** Save: the server is saved untrusted, then the before-a-probe panel shows. Save makes no probe (D33, D48). */
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const request: AddServerRequest | null = addRequestOf(form);
    if (request === null) return;
    setBusy(true);
    setRefusal(null);
    const added = await guarded(() => window.harness.servers.add(request));
    setBusy(false);
    if (added === null) {
      setRefusal(FAILED_REASON);
      return;
    }
    if (!added.ok) {
      setRefusal(added.reason);
      return;
    }
    setServerId(added.server.id);
    setServerName(added.server.name);
    // The secret is saved in main now. Drop it from the renderer, so it is not held for the dialog's life (AC9).
    setForm(formAfterAdd);
    setPanel('before');
  }

  /** Check host key on the before-a-probe panel: the one click that probes the saved server. */
  function checkHostKey() {
    if (serverId === null) return;
    setPanel('probing');
    setBusy(true);
    setRefusal(null);
    void runProbe(serverId, serverName);
  }

  /** Trust this key: main pins the fingerprint it probed, then checks the sign-in. */
  async function trust() {
    if (serverId === null) return;
    setBusy(true);
    setRefusal(null);
    const result = await guarded(() =>
      window.harness.servers.trust({ server: serverId, fingerprint }),
    );
    setBusy(false);
    if (result === null) {
      setRefusal(FAILED_REASON);
      return;
    }
    if (!result.ok) {
      setRefusal(result.reason);
      return;
    }
    trustedRef.current = serverId;
    setSignIn(
      result.signIn.ok ? signedInText(result.server.name) : signInFailedText(result.signIn.reason),
    );
    setPanel('result');
  }

  /** The key file dialog, reached only through its button. A cancel changes nothing. */
  async function browseKey() {
    setRefusal(null);
    const result = await guarded(() => window.harness.servers.browseKey({}));
    if (result === null) {
      setRefusal(FAILED_REASON);
    } else if (!result.ok) {
      setRefusal(result.reason);
    } else if (result.path !== null) {
      update({ keyPath: result.path });
    }
  }

  function close() {
    dialogRef.current?.close();
  }

  /** Runs once the dialog has closed, however it closed: Not now, Close, Done or Escape. */
  function handleClose() {
    onDone(trustedRef.current);
    if (opener.current?.isConnected) opener.current.focus();
  }

  const reason = serverFormReason(form);
  const shown = refusal ?? reason;
  const auth = serverAuthOf(form);
  const needsSecret = secretKindForAuth(auth) !== null;
  const title =
    panel === 'details'
      ? 'Add an SSH server'
      : panel === 'result'
        ? 'Sign-in check'
        : `Host key of ${serverName}`;
  // The dialog's own status region (p9-accessibility, G5): it is in the dialog from the moment it opens, so the page behind is
  // not needed to read it. The visible line of each panel is hidden from screen readers, so it is read once.
  const liveText = panel === 'probing' ? CHECKING_HOST_KEY : panel === 'result' ? signIn : '';

  return (
    <dialog
      ref={dialogRef}
      className="dialog server-dialog"
      aria-labelledby={titleId}
      onClose={handleClose}
    >
      <p role="status" className="sr-only">
        {liveText}
      </p>
      {panel === 'details' ? (
        <form className="dialog__form" onSubmit={(event) => void save(event)}>
          <h2 id={titleId} className="dialog__title">
            {title}
          </h2>

          <label htmlFor={nameId} className="dialog__label">
            Name
          </label>
          <input
            id={nameId}
            className="dialog__input"
            type="text"
            autoComplete="off"
            value={form.name}
            onChange={(event) => update({ name: event.target.value })}
          />

          <label htmlFor={hostId} className="dialog__label">
            Host
          </label>
          <input
            id={hostId}
            className="dialog__input dialog__input--mono"
            type="text"
            spellCheck={false}
            autoComplete="off"
            value={form.host}
            onChange={(event) => update({ host: event.target.value })}
          />

          <label htmlFor={portId} className="dialog__label">
            Port
          </label>
          <input
            id={portId}
            className="dialog__input dialog__input--mono"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            value={form.port}
            onChange={(event) => update({ port: event.target.value })}
          />

          <label htmlFor={userId} className="dialog__label">
            User
          </label>
          <input
            id={userId}
            className="dialog__input dialog__input--mono"
            type="text"
            spellCheck={false}
            autoComplete="off"
            value={form.user}
            onChange={(event) => update({ user: event.target.value })}
          />

          <fieldset className="server-dialog__methods">
            <legend className="dialog__label">Sign-in method</legend>
            <label className="server-dialog__choice">
              <input
                type="radio"
                name={methodName}
                value="key"
                checked={form.method === 'key'}
                onChange={() => update({ method: 'key' })}
              />
              Key file
            </label>
            <label className="server-dialog__choice">
              <input
                type="radio"
                name={methodName}
                value="agent"
                checked={form.method === 'agent'}
                onChange={() => update({ method: 'agent' })}
              />
              SSH agent
            </label>
            <label className="server-dialog__choice">
              <input
                type="radio"
                name={methodName}
                value="password"
                checked={form.method === 'password'}
                onChange={() => update({ method: 'password' })}
              />
              Password
            </label>
          </fieldset>

          {form.method === 'key' ? (
            <>
              <label htmlFor={keyId} className="dialog__label">
                Key file
              </label>
              <div className="server-dialog__row">
                <input
                  id={keyId}
                  className="dialog__input dialog__input--mono"
                  type="text"
                  spellCheck={false}
                  autoComplete="off"
                  value={form.keyPath}
                  onChange={(event) => update({ keyPath: event.target.value })}
                />
                <Button onClick={() => void browseKey()}>Browse…</Button>
              </div>
              <label className="server-dialog__choice" htmlFor={passphraseCheckId}>
                <input
                  id={passphraseCheckId}
                  type="checkbox"
                  checked={form.hasPassphrase}
                  onChange={(event) => update({ hasPassphrase: event.target.checked, secret: '' })}
                />
                The key has a passphrase
              </label>
            </>
          ) : null}

          {needsSecret ? (
            <>
              <label htmlFor={passphraseId} className="dialog__label">
                {secretLabelOf(form)}
              </label>
              <input
                id={passphraseId}
                className="dialog__input"
                type="password"
                autoComplete="off"
                value={form.secret}
                onChange={(event) => update({ secret: event.target.value })}
              />
            </>
          ) : null}

          {shown === null ? null : (
            <p id={alertId} role="alert" className="dialog__alert">
              {shown}
            </p>
          )}

          <div className="dialog__actions">
            <Button variant="ghost" onClick={close}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              disabled={busy || reason !== null}
              aria-describedby={shown === null ? undefined : alertId}
            >
              Save
            </Button>
          </div>
        </form>
      ) : null}

      {panel === 'before' ? (
        <div className="dialog__form">
          <h2 id={titleId} className="dialog__title">
            {title}
          </h2>
          <p className="server-dialog__text">{BEFORE_PROBE_TEXT}</p>
          {refusal === null ? null : (
            <p id={alertId} role="alert" className="dialog__alert">
              {refusal}
            </p>
          )}
          <div className="dialog__actions">
            <Button variant="ghost" onClick={close}>
              Not now
            </Button>
            <Button
              variant="primary"
              disabled={busy}
              onClick={checkHostKey}
              aria-describedby={refusal === null ? undefined : alertId}
            >
              Check host key
            </Button>
          </div>
        </div>
      ) : null}

      {panel === 'probing' ? (
        <div className="dialog__form">
          <h2 id={titleId} className="dialog__title">
            {title}
          </h2>
          <p className="server-dialog__text" aria-hidden="true">
            {CHECKING_HOST_KEY}
          </p>
        </div>
      ) : null}

      {panel === 'fingerprint' ? (
        <div className="dialog__form">
          <h2 id={titleId} className="dialog__title">
            {title}
          </h2>
          <p className="dialog__label">{`${serverName} offered this host key:`}</p>
          <p className="server-dialog__fingerprint">{fingerprint}</p>
          <p className="server-dialog__text">{FINGERPRINT_HINT}</p>
          {shown === null ? null : (
            <p id={alertId} role="alert" className="dialog__alert">
              {shown}
            </p>
          )}
          <div className="dialog__actions">
            <Button variant="ghost" onClick={close}>
              Not now
            </Button>
            <Button
              variant="primary"
              disabled={busy}
              onClick={() => void trust()}
              aria-describedby={shown === null ? undefined : alertId}
            >
              Trust this key
            </Button>
          </div>
        </div>
      ) : null}

      {panel === 'changed' ? (
        <div className="dialog__form">
          <h2 id={titleId} className="dialog__title">
            {title}
          </h2>
          <p role="alert" className="dialog__alert">
            {CHANGED_TEXT}
          </p>
          <div className="dialog__actions">
            <Button variant="ghost" onClick={close}>
              Close
            </Button>
          </div>
        </div>
      ) : null}

      {panel === 'failed' ? (
        <div className="dialog__form">
          <h2 id={titleId} className="dialog__title">
            {title}
          </h2>
          <p role="alert" className="dialog__alert">
            {failReason}
          </p>
          <div className="dialog__actions">
            <Button variant="ghost" onClick={close}>
              Close
            </Button>
            <Button
              variant="primary"
              disabled={busy || serverId === null}
              onClick={() => {
                if (serverId === null) return;
                setPanel('probing');
                setBusy(true);
                setRefusal(null);
                void runProbe(serverId, serverName);
              }}
            >
              Try again
            </Button>
          </div>
        </div>
      ) : null}

      {panel === 'result' ? (
        <div className="dialog__form">
          <h2 id={titleId} className="dialog__title">
            {title}
          </h2>
          <p aria-hidden="true">{signIn}</p>
          <div className="dialog__actions">
            <Button variant="primary" onClick={close}>
              Done
            </Button>
          </div>
        </div>
      ) : null}
    </dialog>
  );
}

export interface RemoveServerDialogProps {
  server: WizardServer;
  /** Called when the dialog closes: true when the server was removed. A refusal keeps the dialog open with its reason. */
  onDone: (removed: boolean) => void;
}

/** The remove confirmation of an untrusted server (D48). Its password or passphrase goes with it. */
export function RemoveServerDialog({ server, onDone }: RemoveServerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(
    document.activeElement instanceof HTMLElement ? document.activeElement : null,
  );
  const removedRef = useRef(false);
  const titleId = useId();
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
  }, []);

  async function remove() {
    setBusy(true);
    setRefusal(null);
    const result = await guarded(() => window.harness.servers.remove({ server: server.id }));
    setBusy(false);
    if (result === null) {
      setRefusal(FAILED_REASON);
      return;
    }
    if (!result.ok) {
      setRefusal(result.reason);
      return;
    }
    removedRef.current = true;
    dialogRef.current?.close();
  }

  function handleClose() {
    onDone(removedRef.current);
    if (opener.current?.isConnected) opener.current.focus();
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog server-dialog"
      aria-labelledby={titleId}
      onClose={handleClose}
    >
      <div className="dialog__form">
        <h2 id={titleId} className="dialog__title">
          Remove a saved server
        </h2>
        <p className="server-dialog__text">{removeQuestion(server.name)}</p>
        {refusal === null ? null : (
          <p role="alert" className="dialog__alert">
            {refusal}
          </p>
        )}
        <div className="dialog__actions">
          <Button variant="ghost" onClick={() => dialogRef.current?.close()}>
            Cancel
          </Button>
          <Button variant="danger" disabled={busy} onClick={() => void remove()}>
            Remove
          </Button>
        </div>
      </div>
    </dialog>
  );
}
