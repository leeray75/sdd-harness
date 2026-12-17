import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Button } from '../components/Button';
import '../projects/Dialog.css';
import './ModelsDialogs.css';
import {
  HOSTED_VENDORS,
  hostedFormProblem,
  hostedNameOf,
  hostedTestInputsOf,
  hostedTestMatches,
  KEY_HINT,
  VENDOR_ORDER,
  type TestAnswer,
} from '../../shared/add-server';
import {
  modelCountText,
  type HostedVendor,
  type ProviderCheck,
} from '../../shared/models-overview';

// The Add provider dialog (p8-add-server, G3). A modal opened from the Models page's Add provider button, like the D48 Add
// server dialog. It takes a vendor, a name and the key. Test connection lists the models at the vendor's official address
// (D65); Save stores the provider with the test's answer as its last check when the test ran with this vendor and key. The
// key goes to main and never comes back. The dialog is not drawn in any design.

/** The message for a call that threw or did not answer. Fixed text. */
const FAILED_TEXT = 'The action failed.';

/** Runs one bridge call. Resolves its answer, or null when the call throws. */
async function guarded<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    return await call();
  } catch {
    return null;
  }
}

/** The last test: the inputs it ran with (vendor and key), its answer and the time it ran. */
interface TestRun {
  tested: string;
  answer: TestAnswer;
  at: string;
}

export interface AddProviderDialogProps {
  /** Called when the dialog closes. `saved` is true when a provider was stored. */
  onDone: (saved: boolean) => void;
}

export function AddProviderDialog({ onDone }: AddProviderDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  // The control that opened the dialog gets the focus back when it closes; it is read when the dialog opens.
  const opener = useRef<HTMLElement | null>(null);
  const savedRef = useRef(false);
  const titleId = useId();
  const vendorGroup = useId();
  const nameId = useId();
  const keyId = useId();
  const keyHintId = useId();

  const [vendor, setVendor] = useState<HostedVendor>('anthropic');
  const [name, setName] = useState(hostedNameOf('anthropic'));
  const [key, setKey] = useState('');
  const [run, setRun] = useState<TestRun | null>(null);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  // Opened once: showModal.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null || dialog.open) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
  }, []);

  /** A new vendor brings its own name in; the test of the old vendor no longer matches. */
  function chooseVendor(next: HostedVendor) {
    setVendor(next);
    setName(hostedNameOf(next));
    setRefusal(null);
  }

  /** Test connection: main lists the vendor's models with the key in memory. */
  async function testConnection() {
    if (key === '' || testing) return;
    const tested = hostedTestInputsOf(vendor, key);
    const at = new Date().toISOString();
    setTesting(true);
    setRefusal(null);
    const answer = await guarded(() =>
      window.harness.models.testConnection({ kind: 'hosted', vendor }, key),
    );
    setTesting(false);
    setRun({ tested, at, answer: answer ?? { ok: false, reason: FAILED_TEXT } });
  }

  /** Save: stores the provider with the key, and the test's answer as its check when it ran with this vendor and key. */
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (hostedFormProblem(name, key) !== null || saving) return;
    const matched = run !== null && hostedTestMatches(run.tested, vendor, key);
    const check: ProviderCheck | undefined =
      matched && run !== null
        ? { at: run.at, ok: run.answer.ok, models: run.answer.ok ? run.answer.models : [] }
        : undefined;
    setSaving(true);
    setRefusal(null);
    const result = await guarded(() =>
      window.harness.models.addHosted({ kind: 'hosted', name: name.trim(), vendor }, key, check),
    );
    setSaving(false);
    if (result === null) {
      setRefusal(FAILED_TEXT);
      return;
    }
    if (!result.ok) {
      setRefusal(result.reason);
      return;
    }
    // The key is in the secret store now; drop it from the window before the dialog closes.
    setKey('');
    savedRef.current = true;
    dialogRef.current?.close();
  }

  function close() {
    dialogRef.current?.close();
  }

  /** Runs once the dialog has closed, however it closed: Cancel, Escape or Save. */
  function handleClose() {
    onDone(savedRef.current);
    if (opener.current?.isConnected) opener.current.focus();
  }

  const problem = hostedFormProblem(name, key);
  const stale = run !== null && !hostedTestMatches(run.tested, vendor, key);
  // The text the dialog's status region reads: the testing line, or the listed-models line (G5, R1-1).
  const liveText = testing
    ? 'Testing the connection…'
    : run !== null && run.answer.ok
      ? `The server listed ${modelCountText(run.answer.models.length)}.`
      : '';

  return (
    <dialog
      ref={dialogRef}
      className="dialog models-dialog"
      aria-labelledby={titleId}
      onClose={handleClose}
    >
      <form className="dialog__form" onSubmit={(event) => void save(event)}>
        <h2 id={titleId} className="dialog__title">
          Add a provider
        </h2>

        <fieldset className="models-dialog__vendors">
          <legend className="dialog__label">Vendor</legend>
          {VENDOR_ORDER.map((option) => (
            <label key={option} className="models-dialog__choice">
              <input
                type="radio"
                name={vendorGroup}
                value={option}
                checked={vendor === option}
                onChange={() => chooseVendor(option)}
              />
              {HOSTED_VENDORS[option].label}
            </label>
          ))}
        </fieldset>

        <label htmlFor={nameId} className="dialog__label">
          Name
        </label>
        <input
          id={nameId}
          className="dialog__input"
          type="text"
          autoComplete="off"
          value={name}
          onChange={(event) => setName(event.target.value)}
        />

        <label htmlFor={keyId} className="dialog__label">
          API key
        </label>
        <input
          id={keyId}
          className="dialog__input dialog__input--mono"
          type="password"
          autoComplete="new-password"
          value={key}
          aria-describedby={keyHintId}
          onChange={(event) => {
            setKey(event.target.value);
            setRefusal(null);
          }}
        />
        <span id={keyHintId} className="models-dialog__hint">
          {KEY_HINT}
        </span>

        {/* The dialog's own status region (p9-accessibility, G5): it is in the dialog from the moment it opens, so its text is read.
            It is visually hidden, so it adds no space to the form's gap (R1-1); the visible lines are hidden from screen readers,
            so each text is read once. */}
        <p role="status" className="sr-only">
          {liveText}
        </p>
        {testing ? (
          <p className="models-dialog__text" aria-hidden="true">
            Testing the connection…
          </p>
        ) : null}
        {run !== null && !testing && run.answer.ok ? (
          <p className="models-dialog__text" aria-hidden="true">
            {`The server listed ${modelCountText(run.answer.models.length)}.`}
          </p>
        ) : null}
        {run !== null && !testing ? (
          <div className="models-dialog__result">
            {run.answer.ok ? null : (
              <p role="alert" className="dialog__alert">
                {run.answer.reason}
              </p>
            )}
            {stale ? (
              <p className="models-dialog__hint">
                The fields changed after this test, so Save will not record it.
              </p>
            ) : null}
          </div>
        ) : null}

        {refusal === null ? null : (
          <p role="alert" className="dialog__alert">
            {refusal}
          </p>
        )}
        {problem === null ? null : <p className="models-dialog__hint">{problem}</p>}

        <div className="dialog__actions">
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button
            variant="secondary"
            busy={testing}
            disabled={key === ''}
            onClick={() => void testConnection()}
          >
            Test connection
          </Button>
          <Button type="submit" variant="primary" disabled={problem !== null || saving}>
            Save
          </Button>
        </div>
      </form>
    </dialog>
  );
}
