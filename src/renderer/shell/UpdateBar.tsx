import { useEffect, useState } from 'react';
import { Button } from '../components/Button';
import type { BarView, UpdateResult, UpdateState } from '../../shared/app-update';
import { announce } from './announcer';
import { WhatsNewDialog } from './WhatsNewDialog';
import './UpdateBar.css';

// The update bar (p9-auto-update, G2, G3, G4, AC6). It sits above the pages, in the place and style of the usage warning bar.
// Ready (in place) offers Restart to update; available (notify) offers Open release page. What's new opens the plain-text notes
// in a modal. Dismiss hides the bar until a newer version is offered (App keeps the dismissed version). Each change of the
// sentence goes through the polite announcer (D72). The notes are data from the network: they are never rendered as HTML.

/** The message for a call that threw. Fixed text, the same one the other dialogs use. */
const FAILED_TEXT = 'The action failed.';

/** The plain-text notes of a state that offers a version, or null when the state offers none. */
export function updateNotesOf(state: UpdateState): string | null {
  return state.kind === 'ready' || state.kind === 'available' ? state.notes : null;
}

/** Runs one bridge call. Its answer, or a fixed refusal when the call throws. */
async function guarded(call: () => Promise<UpdateResult>): Promise<UpdateResult> {
  try {
    return await call();
  } catch {
    return { ok: false, reason: FAILED_TEXT };
  }
}

export interface UpdateBarProps {
  /** The bar's view: the kind, the version and the sentence (barOf in src/shared/app-update.ts). */
  view: BarView;
  /** The notes of the version on offer, as plain text. */
  notes: string;
  /** Hides the bar until a newer version is offered. */
  onDismiss: () => void;
}

export function UpdateBar({ view, notes, onDismiss }: UpdateBarProps) {
  const [notesOpen, setNotesOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  // Each change of the sentence is announced once; the same text is not read again while it stays.
  useEffect(() => {
    announce(view.text);
  }, [view.text]);

  async function run(call: () => Promise<UpdateResult>) {
    setBusy(true);
    setRefusal(null);
    const result = await guarded(call);
    setBusy(false);
    if (!result.ok) setRefusal(result.reason);
  }

  return (
    <>
      <div className="update-bar">
        <p className="update-bar__text">{view.text}</p>
        <div className="update-bar__actions">
          {view.kind === 'ready' ? (
            <Button
              variant="primary"
              size="small"
              busy={busy}
              onClick={() => void run(() => window.harness.update.restart())}
            >
              Restart to update
            </Button>
          ) : (
            <Button
              variant="primary"
              size="small"
              busy={busy}
              onClick={() => void run(() => window.harness.update.openReleasePage())}
            >
              Open release page
            </Button>
          )}
          <Button variant="secondary" size="small" onClick={() => setNotesOpen(true)}>
            What&apos;s new
          </Button>
          <Button variant="ghost" size="small" onClick={onDismiss}>
            Dismiss
          </Button>
        </div>
        {refusal === null ? null : (
          <p role="alert" className="update-bar__alert">
            {refusal}
          </p>
        )}
      </div>
      {notesOpen ? (
        <WhatsNewDialog version={view.version} notes={notes} onClose={() => setNotesOpen(false)} />
      ) : null}
    </>
  );
}
