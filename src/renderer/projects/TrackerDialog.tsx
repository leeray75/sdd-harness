import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '../components/Button';
import { TRACKER_TEXTS, type TrackerStatus } from '../../shared/tracker';
import './Dialog.css';
import './TrackerDialog.css';

export interface TrackerDialogProps {
  /**
   * The project whose GitHub repository this dialog sets (D54). Absent for the token-only mode the add-project wizard
   * opens: the token is then the only part shown.
   */
  project?: { id: string; name: string };
  /** Called after the dialog closes, on Close or Escape. The parent unmounts it and restores focus. */
  onDone: () => void;
}

/**
 * The Connect GitHub Issues dialog (p5-tracker-read, D54). It keeps one token for the app, shows who it belongs to,
 * and replaces or removes it. In project mode it also sets the project's repository. Every value is shown as plain
 * text; every failure is one fixed text from the tracker, in an alert. The token is sent once, to main, and is not
 * kept in the window after it is saved.
 */
export function TrackerDialog({ project, onDone }: TrackerDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const tokenId = useId();
  const repoId = useId();
  const tokenHintId = useId();
  const repoHintId = useId();
  const tokenAlertId = useId();
  const repoAlertId = useId();
  const [status, setStatus] = useState<TrackerStatus | null>(null);
  const [token, setToken] = useState('');
  const [replacing, setReplacing] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const [tokenError, setTokenError] = useState<string | null>(null);
  const [repoText, setRepoText] = useState('');
  const [repoError, setRepoError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const projectId = project?.id;

  /** Reads the connection, the login and the project's repository again. */
  async function refresh() {
    const next = await window.harness.tracker.status(projectId);
    setStatus(next);
    setRepoText(next.repoSource === 'set' && next.repo !== null ? next.repo : '');
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
    let current = true;
    void window.harness.tracker.status(projectId).then((next) => {
      if (!current) return;
      setStatus(next);
      setRepoText(next.repoSource === 'set' && next.repo !== null ? next.repo : '');
    });
    return () => {
      current = false;
    };
  }, [projectId]);

  const connected = status?.connected === true;
  const editingToken = status !== null && (!connected || replacing);

  async function saveToken(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setTokenError(null);
    setBusy(true);
    const result = await window.harness.tracker.saveToken(token);
    setBusy(false);
    if (result.ok) {
      setToken('');
      setReplacing(false);
      await refresh();
    } else {
      setTokenError(result.reason);
    }
  }

  async function removeToken() {
    setTokenError(null);
    setBusy(true);
    const result = await window.harness.tracker.removeToken();
    setBusy(false);
    if (result.ok) {
      setConfirmingRemove(false);
      setReplacing(false);
      await refresh();
    } else {
      setTokenError(result.reason);
    }
  }

  async function saveRepo(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (projectId === undefined) return;
    const trimmed = repoText.trim();
    setRepoError(null);
    setBusy(true);
    const result = await window.harness.tracker.setRepo(projectId, trimmed === '' ? null : trimmed);
    setBusy(false);
    if (result.ok) {
      setStatus(result.value);
      setRepoText(
        result.value.repoSource === 'set' && result.value.repo !== null ? result.value.repo : '',
      );
    } else {
      setRepoError(result.reason);
    }
  }

  /** The line that says where the project's repository comes from. */
  function repoSourceText(): string | null {
    if (status === null) return null;
    if (status.repoSource === 'set') return 'Set for this project';
    if (status.repoSource === 'origin') return 'From the origin remote';
    return null;
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog tracker-dialog"
      aria-labelledby={titleId}
      onClose={onDone}
    >
      <div className="dialog__form">
        <h2 id={titleId} className="dialog__title">
          Connect GitHub Issues
        </h2>

        {status === null ? <p className="dialog__hint">Checking GitHub…</p> : null}

        {status !== null && connected && !replacing ? (
          <section className="tracker-dialog__section" aria-label="GitHub token">
            <p className="tracker-dialog__line">Connected as {status.login}</p>
            {confirmingRemove ? (
              <>
                <p className="dialog__hint">{TRACKER_TEXTS.removeNotice}</p>
                <div className="dialog__actions">
                  <Button
                    variant="ghost"
                    onClick={() => setConfirmingRemove(false)}
                    disabled={busy}
                  >
                    Cancel
                  </Button>
                  <Button variant="danger" onClick={() => void removeToken()} disabled={busy}>
                    Remove token
                  </Button>
                </div>
              </>
            ) : (
              <div className="dialog__actions">
                <Button variant="secondary" onClick={() => setReplacing(true)} disabled={busy}>
                  Replace token
                </Button>
                <Button variant="ghost" onClick={() => setConfirmingRemove(true)} disabled={busy}>
                  Remove
                </Button>
              </div>
            )}
          </section>
        ) : null}

        {editingToken ? (
          <form className="tracker-dialog__section" onSubmit={(event) => void saveToken(event)}>
            <label htmlFor={tokenId} className="dialog__label">
              GitHub token
            </label>
            <input
              id={tokenId}
              className="dialog__input dialog__input--mono"
              type="password"
              autoComplete="off"
              spellCheck={false}
              value={token}
              aria-invalid={tokenError !== null}
              aria-describedby={tokenError === null ? tokenHintId : tokenAlertId}
              onChange={(event) => setToken(event.target.value)}
            />
            <p id={tokenHintId} className="dialog__hint">
              A personal access token with read access to issues.
            </p>
            <div className="dialog__actions">
              {replacing ? (
                <Button
                  variant="ghost"
                  onClick={() => {
                    setReplacing(false);
                    setToken('');
                    setTokenError(null);
                  }}
                  disabled={busy}
                >
                  Cancel
                </Button>
              ) : null}
              <Button type="submit" variant="primary" disabled={busy}>
                Save token
              </Button>
            </div>
          </form>
        ) : null}

        {tokenError === null ? null : (
          <p id={tokenAlertId} role="alert" className="dialog__alert">
            {tokenError}
          </p>
        )}

        {status !== null && project !== undefined ? (
          <form className="tracker-dialog__section" onSubmit={(event) => void saveRepo(event)}>
            <label htmlFor={repoId} className="dialog__label">
              Repository (owner/name)
            </label>
            <input
              id={repoId}
              className="dialog__input dialog__input--mono"
              type="text"
              spellCheck={false}
              value={repoText}
              placeholder={status.originRepo ?? 'owner/name'}
              aria-invalid={repoError !== null}
              aria-describedby={
                repoError !== null
                  ? repoAlertId
                  : repoSourceText() === null
                    ? undefined
                    : repoHintId
              }
              onChange={(event) => setRepoText(event.target.value)}
            />
            {repoSourceText() === null ? null : (
              <p id={repoHintId} className="dialog__hint">
                {repoSourceText()}
              </p>
            )}
            {repoError === null ? null : (
              <p id={repoAlertId} role="alert" className="dialog__alert">
                {repoError}
              </p>
            )}
            <div className="dialog__actions">
              <Button type="submit" variant="secondary" disabled={busy}>
                Save repository
              </Button>
            </div>
          </form>
        ) : null}

        <div className="dialog__actions">
          <Button variant="ghost" onClick={() => dialogRef.current?.close()}>
            Close
          </Button>
        </div>
      </div>
    </dialog>
  );
}
