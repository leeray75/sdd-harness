import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '../components/Button';
import '../projects/Dialog.css';
import './ModelsDialogs.css';
import type { SettingsResult } from '../../shared/usage-settings';
import {
  budgetFormCents,
  budgetFormProblem,
  budgetPrefill,
  EMPTY_PRICE_FORM,
  pricePrefill,
  priceFormProblems,
  priceFormRequest,
  shownProblems,
  type PriceField,
  type PriceFormProblems,
  type PriceFormValues,
} from './usage-dialog-form';
import type { UsageDialog } from './usage-view';

// The four modal dialogs of the Usage and budgets tab (p9-usage-page-and-budgets, G7): Edit price, Add a price, Set budget and
// Change budget. Each is a native modal `dialog` opened with showModal, as the Add provider dialog is: focus moves in, Escape and
// Cancel close it, Enter saves the form, and focus returns to the control that opened it. A wrong value shows its reason beside
// its field and saves nothing; a refusal from main shows its fixed reason and keeps the dialog open. Nothing typed is repeated.

/** The message when a call threw or did not answer. Fixed text. */
const SAVE_FAILED = 'The change could not be saved; nothing was changed.';

/** Runs one bridge call. Resolves its answer, or null when the call throws. */
async function guarded(call: () => Promise<SettingsResult>): Promise<SettingsResult | null> {
  try {
    return await call();
  } catch {
    return null;
  }
}

/** The shell every usage dialog shares: a native modal, its title, and its closing behaviour (focus back to the opener). */
function useModal(onDone: (saved: boolean) => void) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const savedRef = useRef(false);

  // Opened once: showModal.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog === null || dialog.open) return;
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.showModal();
  }, []);

  /** Runs once the dialog has closed, however it closed: Cancel, Escape or Save. */
  function handleClose() {
    onDone(savedRef.current);
    if (opener.current?.isConnected) opener.current.focus();
  }

  return {
    dialogRef,
    savedRef,
    close: () => dialogRef.current?.close(),
    handleClose,
  };
}

/** A labelled price field with its reason beside it. */
function PriceFieldView({
  id,
  label,
  value,
  onChange,
  problem,
  optional,
  mono,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  problem: string | undefined;
  optional?: boolean;
  mono?: boolean;
}) {
  const reasonId = `${id}-reason`;
  return (
    <>
      <label htmlFor={id} className="dialog__label">
        {optional === true ? `${label} (optional)` : label}
      </label>
      <input
        id={id}
        className={`dialog__input${mono === false ? '' : ' dialog__input--mono'}`}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={value}
        aria-invalid={problem === undefined ? undefined : true}
        aria-describedby={problem === undefined ? undefined : reasonId}
        onChange={(event) => onChange(event.target.value)}
      />
      {problem === undefined ? null : (
        <span id={reasonId} className="dialog__alert">
          {problem}
        </span>
      )}
    </>
  );
}

/** The price dialog's props: Edit a model's price, or Add a price for any name. */
interface PriceDialogProps {
  mode: 'edit' | 'add';
  /** The model Edit opens for; unused by Add. */
  model: string;
  prefill: PriceFormValues;
  onDone: (saved: boolean) => void;
}

/** Edit price and Add a price (G1, G7). */
function PriceDialog({ mode, model, prefill, onDone }: PriceDialogProps) {
  const { dialogRef, savedRef, close, handleClose } = useModal(onDone);
  const titleId = useId();
  const ids = {
    model: useId(),
    input: useId(),
    output: useId(),
    cacheRead: useId(),
    cacheWrite: useId(),
  };
  const [values, setValues] = useState<PriceFormValues>(prefill);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [touched, setTouched] = useState<Partial<Record<PriceField, boolean>>>({});
  const [attempted, setAttempted] = useState(false);
  const modelRequired = mode === 'add';
  const problems: PriceFormProblems = priceFormProblems(values, modelRequired);
  const shown = shownProblems(problems, touched, attempted);
  const idOf: Record<PriceField, string> = {
    model: ids.model,
    input: ids.input,
    output: ids.output,
    cacheRead: ids.cacheRead,
    cacheWrite: ids.cacheWrite,
  };

  const set = (field: PriceField) => (value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    setTouched((prev) => ({ ...prev, [field]: true }));
    setRefusal(null);
  };

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setAttempted(true);
    const request = priceFormRequest(values, modelRequired, model);
    if (request === null) {
      // Nothing is saved; focus goes to the first field with a reason, so the user can fix it.
      const first = (Object.keys(problems) as PriceField[])[0];
      if (first !== undefined) document.getElementById(idOf[first])?.focus();
      return;
    }
    setSaving(true);
    setRefusal(null);
    const result = await guarded(() => window.harness.usage.savePrice(request));
    setSaving(false);
    if (result === null) {
      setRefusal(SAVE_FAILED);
      return;
    }
    if (!result.ok) {
      setRefusal(result.reason);
      return;
    }
    savedRef.current = true;
    close();
  }

  const title = mode === 'edit' ? `Edit the price of ${model}` : 'Add a price';
  return (
    <dialog
      ref={dialogRef}
      className="dialog models-dialog usage-dialog"
      aria-labelledby={titleId}
      onClose={handleClose}
    >
      <form className="dialog__form" onSubmit={(event) => void save(event)} noValidate>
        <h2 id={titleId} className="dialog__title">
          {title}
        </h2>
        {mode === 'add' ? (
          <PriceFieldView
            id={ids.model}
            label="Model name"
            value={values.model}
            onChange={set('model')}
            problem={shown.model}
            mono={false}
          />
        ) : null}
        <PriceFieldView
          id={ids.input}
          label="Input price, per million tokens"
          value={values.input}
          onChange={set('input')}
          problem={shown.input}
        />
        <PriceFieldView
          id={ids.output}
          label="Output price, per million tokens"
          value={values.output}
          onChange={set('output')}
          problem={shown.output}
        />
        <PriceFieldView
          id={ids.cacheRead}
          label="Cache read price"
          value={values.cacheRead}
          onChange={set('cacheRead')}
          problem={shown.cacheRead}
          optional
        />
        <PriceFieldView
          id={ids.cacheWrite}
          label="Cache write price"
          value={values.cacheWrite}
          onChange={set('cacheWrite')}
          problem={shown.cacheWrite}
          optional
        />
        <p className="models-dialog__hint">
          US dollars per million tokens, from 0 to 10,000, with at most 4 decimals. An empty cache
          price uses the input price. Your price applies to every prompt length, including where the
          list price is higher for long prompts. It applies to requests recorded from now on; past
          costs stay as they were.
        </p>
        {refusal === null ? null : (
          <p role="alert" className="dialog__alert">
            {refusal}
          </p>
        )}
        <div className="dialog__actions">
          <Button variant="ghost" onClick={() => close()}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            Save
          </Button>
        </div>
      </form>
    </dialog>
  );
}

/** The budget dialog's props: Set a budget, or Change the budget of a provider (G3, G7). */
interface BudgetDialogProps {
  providerId: string;
  name: string;
  cents: number | null;
  onDone: (saved: boolean) => void;
}

/** Set budget and Change budget (G3, G7). */
function BudgetDialog({ providerId, name, cents, onDone }: BudgetDialogProps) {
  const { dialogRef, savedRef, close, handleClose } = useModal(onDone);
  const titleId = useId();
  const fieldId = useId();
  const hintId = useId();
  const reasonId = useId();
  const [text, setText] = useState(budgetPrefill(cents));
  const [refusal, setRefusal] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [changed, setChanged] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const problemNow = budgetFormProblem(text);
  // The reason shows once the field was changed or a save was tried (as the price form's do).
  const problem = changed || attempted ? problemNow : null;
  const change = cents !== null;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    setAttempted(true);
    const value = budgetFormCents(text);
    if (value === null) {
      document.getElementById(fieldId)?.focus();
      return;
    }
    setSaving(true);
    setRefusal(null);
    const result = await guarded(() =>
      window.harness.usage.saveBudget({ providerId, cents: value }),
    );
    setSaving(false);
    if (result === null) {
      setRefusal(SAVE_FAILED);
      return;
    }
    if (!result.ok) {
      setRefusal(result.reason);
      return;
    }
    savedRef.current = true;
    close();
  }

  return (
    <dialog
      ref={dialogRef}
      className="dialog models-dialog usage-dialog"
      aria-labelledby={titleId}
      onClose={handleClose}
    >
      <form className="dialog__form" onSubmit={(event) => void save(event)} noValidate>
        <h2 id={titleId} className="dialog__title">
          {change ? `Change the monthly budget of ${name}` : `Set a monthly budget for ${name}`}
        </h2>
        <label htmlFor={fieldId} className="dialog__label">
          Monthly budget, in US dollars
        </label>
        <input
          id={fieldId}
          className="dialog__input dialog__input--mono"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={text}
          aria-invalid={problem === null ? undefined : true}
          aria-describedby={problem === null ? hintId : `${hintId} ${reasonId}`}
          onChange={(event) => {
            setText(event.target.value);
            setChanged(true);
            setRefusal(null);
          }}
        />
        {problem === null ? null : (
          <span id={reasonId} className="dialog__alert">
            {problem}
          </span>
        )}
        <span id={hintId} className="models-dialog__hint">
          From $0.01 to $1,000,000.00, with at most 2 decimals. A warning shows at 80% of the budget
          and again when it is over. Nothing is stopped. Only this app&apos;s work counts toward it.
        </span>
        {refusal === null ? null : (
          <p role="alert" className="dialog__alert">
            {refusal}
          </p>
        )}
        <div className="dialog__actions">
          <Button variant="ghost" onClick={() => close()}>
            Cancel
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            Save
          </Button>
        </div>
      </form>
    </dialog>
  );
}

export interface UsageDialogHostProps {
  dialog: UsageDialog;
  /** Called when the dialog closes; `saved` is true when a change was stored. */
  onDone: (saved: boolean) => void;
}

/** The open usage dialog, by its kind. */
export function UsageDialogHost({ dialog, onDone }: UsageDialogHostProps): ReactNode {
  if (dialog.kind === 'edit-price') {
    return (
      <PriceDialog
        mode="edit"
        model={dialog.row.key}
        prefill={pricePrefill(dialog.row)}
        onDone={onDone}
      />
    );
  }
  if (dialog.kind === 'add-price') {
    return <PriceDialog mode="add" model="" prefill={EMPTY_PRICE_FORM} onDone={onDone} />;
  }
  return (
    <BudgetDialog
      providerId={dialog.providerId}
      name={dialog.name}
      cents={dialog.cents}
      onDone={onDone}
    />
  );
}
