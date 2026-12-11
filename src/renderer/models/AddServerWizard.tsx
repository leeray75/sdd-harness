import { useId, useState } from 'react';
import { Button } from '../components/Button';
import {
  connectionRequestOf,
  connectPrefill,
  FORMAT_LABELS,
  initialServerForm,
  KEY_HINT,
  offersFormatChoice,
  pillState,
  serverCards,
  serverFormProblem,
  serverRequestOf,
  testInputsOf,
  testMatches,
  WIZARD_PILLS,
  type ServerForm,
  type TestAnswer,
  type WizardStep,
} from '../../shared/add-server';
import { modelCountText, type ProviderCheck } from '../../shared/models-overview';
import { getServerPreset, type ServerPresetId, type WireFormat } from '../../shared/server-presets';
import './AddServerWizard.css';

// The Add a server wizard (p8-add-server, G1, design Models2Add.dc.html). A full page in the Models section: step 1 picks
// the server type, step 2 connects it (name, address, format, key, extra headers, private). Test connection runs in main
// (D65); the key and the header values go in and never come back. Next saves the server, with the test's answer as its
// last check when the test ran with these exact values. Then the page opens step 3, Test and assign, for the saved id
// (p8-test-and-assign, D66); the step is drawn by the page, not by this wizard.

/** The message for a call that threw or did not answer. Fixed text, with nothing the user typed. */
const FAILED_TEXT = 'The action failed.';

/** Runs one bridge call. Resolves its answer, or null when the call throws. */
async function guarded<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    return await call();
  } catch {
    return null;
  }
}

/** The last test: the inputs it ran with (as one text), its answer and the time it ran. */
interface TestRun {
  tested: string | null;
  answer: TestAnswer;
  at: string;
}

export interface AddServerWizardProps {
  /** Called when the wizard closes on Cancel (nothing saved), or after a save when no `onSaved` is given. */
  onDone: () => void;
  /** Called after Next saved the server, with its id and name, so the page can open step 3 for it (D66). */
  onSaved?: (saved: { id: string; name: string }) => void;
}

/** The step pills: a done step is ticked, the current one is marked, the future one is dashed and cannot be reached. */
export function StepPills({ step }: { step: WizardStep }) {
  return (
    <ol aria-label="Steps" className="add-server__steps">
      {WIZARD_PILLS.map((pill, index) => {
        const state = pillState(step, pill.id);
        const className = `add-server__step add-server__step--${state}`;
        return (
          <li
            key={pill.id}
            className={className}
            aria-current={state === 'current' ? 'step' : undefined}
          >
            {state === 'done' ? (
              <svg
                width="12"
                height="12"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                aria-hidden="true"
              >
                <path d="M5 12l5 5 9-10" />
              </svg>
            ) : (
              <span className="add-server__step-number">{index + 1}</span>
            )}
            {pill.label}
          </li>
        );
      })}
    </ol>
  );
}

/** The Test connection section's answer: the listed models, the fixed failure text, or the stale-values note. */
function TestResult({ run, stale }: { run: TestRun; stale: boolean }) {
  const { answer } = run;
  return (
    <div className="add-server__result">
      {answer.ok ? (
        <>
          <p role="status" className="add-server__text">
            {`The server listed ${modelCountText(answer.models.length)}.`}
          </p>
          <ul className="add-server__models" aria-label="Models the server listed">
            {answer.models.map((model) => (
              <li key={model.id} className="add-server__model">
                {model.id}
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p role="alert" className="add-server__alert">
          {answer.reason}
        </p>
      )}
      {stale ? (
        <p className="add-server__note">
          The fields changed after this test, so Next will not record it.
        </p>
      ) : null}
    </div>
  );
}

/** The header rows: a name and a value per row (the value is masked, since it can be a token), with add and remove. */
function HeaderRows({
  form,
  onChange,
}: {
  form: ServerForm;
  onChange: (headers: ServerForm['headers']) => void;
}) {
  const legendId = useId();
  return (
    <fieldset className="add-server__headers" aria-labelledby={legendId}>
      <legend id={legendId} className="add-server__label">
        Extra headers (optional)
      </legend>
      {form.headers.map((row, index) => (
        <div key={index} className="add-server__header-row">
          <label className="sr-only" htmlFor={`${legendId}-name-${index}`}>
            {`Header ${index + 1} name`}
          </label>
          <input
            id={`${legendId}-name-${index}`}
            className="add-server__input add-server__input--mono"
            type="text"
            spellCheck={false}
            autoComplete="off"
            placeholder="X-Team"
            value={row.name}
            onChange={(event) =>
              onChange(
                form.headers.map((item, at) =>
                  at === index ? { ...item, name: event.target.value } : item,
                ),
              )
            }
          />
          <label className="sr-only" htmlFor={`${legendId}-value-${index}`}>
            {`Header ${index + 1} value`}
          </label>
          <input
            id={`${legendId}-value-${index}`}
            className="add-server__input add-server__input--mono"
            type="password"
            autoComplete="off"
            value={row.value}
            onChange={(event) =>
              onChange(
                form.headers.map((item, at) =>
                  at === index ? { ...item, value: event.target.value } : item,
                ),
              )
            }
          />
          <Button
            variant="ghost"
            onClick={() => onChange(form.headers.filter((_item, at) => at !== index))}
          >
            Remove header
          </Button>
        </div>
      ))}
      <div>
        <Button
          variant="secondary"
          onClick={() => onChange([...form.headers, { name: '', value: '' }])}
        >
          Add header
        </Button>
      </div>
    </fieldset>
  );
}

export function AddServerWizard({ onDone, onSaved }: AddServerWizardProps) {
  const titleId = useId();
  const keyId = useId();
  const keyHintId = useId();
  const nameId = useId();
  const addressId = useId();
  const addressHintId = useId();
  const formatId = useId();
  const privateId = useId();
  const problemId = useId();
  const refusalId = useId();

  const [step, setStep] = useState<WizardStep>('type');
  const [presetId, setPresetId] = useState<ServerPresetId>('vllm');
  const [form, setForm] = useState<ServerForm | null>(null);
  const [key, setKey] = useState('');
  const [run, setRun] = useState<TestRun | null>(null);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  /** Step 1's Next: the chosen preset fills step 2 (name, address, first format). */
  function chooseType() {
    const preset = getServerPreset(presetId);
    if (preset === undefined) return;
    setForm(initialServerForm(preset));
    setRun(null);
    setStep('connect');
  }

  function patch(changes: Partial<ServerForm>) {
    setForm((previous) => (previous === null ? previous : { ...previous, ...changes }));
    setRefusal(null);
  }

  /** Test connection: main lists the models with the key in memory; the run keeps the values it ran with. */
  async function testConnection() {
    if (form === null || serverFormProblem(form) !== null || testing) return;
    const tested = testInputsOf(form, key);
    const at = new Date().toISOString();
    setTesting(true);
    setRefusal(null);
    const answer = await guarded(() =>
      window.harness.models.testConnection(connectionRequestOf(form), key === '' ? undefined : key),
    );
    setTesting(false);
    setRun({ tested, at, answer: answer ?? { ok: false, reason: FAILED_TEXT } });
  }

  /** Next: saves the server. The test's answer is its last check only when the test ran with these exact values. */
  async function save() {
    if (form === null || serverFormProblem(form) !== null || saving) return;
    const matched = run !== null && testMatches(run.tested, form, key);
    const check: ProviderCheck | undefined =
      matched && run !== null
        ? {
            at: run.at,
            ok: run.answer.ok,
            models: run.answer.ok ? run.answer.models : [],
          }
        : undefined;
    setSaving(true);
    setRefusal(null);
    const result = await guarded(() =>
      window.harness.models.addServer(serverRequestOf(form), key === '' ? undefined : key, check),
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
    // The key is in the secret store now; drop it from the window before the page changes.
    setKey('');
    if (onSaved !== undefined) {
      onSaved({ id: result.id, name: form.name.trim() });
      return;
    }
    onDone();
  }

  const problem = form === null ? null : serverFormProblem(form);
  const stale = run !== null && form !== null && !testMatches(run.tested, form, key);
  const selected = form === null ? null : (getServerPreset(form.preset) ?? null);
  const prefill = selected === null ? null : connectPrefill(selected);

  return (
    <section className="add-server" aria-labelledby={titleId}>
      <div className="add-server__intro">
        <h1 id={titleId} className="add-server__title">
          Add a self-hosted server
        </h1>
        <p className="add-server__subtitle">Open-weight models on your own hardware or network.</p>
      </div>

      <StepPills step={step} />

      {step === 'type' ? (
        <section className="add-server__section" aria-labelledby={`${titleId}-type`}>
          <h2 id={`${titleId}-type`} className="add-server__section-title">
            Server type
          </h2>
          <div className="add-server__cards">
            {serverCards().map((card) => {
              const chosen = card.id === presetId;
              return (
                <label
                  key={card.id}
                  className={`add-server__card${chosen ? ' add-server__card--chosen' : ''}`}
                >
                  <span className="add-server__card-top">
                    <input
                      type="radio"
                      name="preset"
                      value={card.id}
                      checked={chosen}
                      onChange={() => setPresetId(card.id)}
                    />
                    <span className="add-server__card-name">{card.label}</span>
                  </span>
                  <span className="add-server__card-detail">{card.detail}</span>
                </label>
              );
            })}
          </div>
          <div className="add-server__actions">
            <Button variant="ghost" onClick={onDone}>
              Cancel
            </Button>
            <Button variant="primary" onClick={chooseType}>
              Next
            </Button>
          </div>
        </section>
      ) : null}

      {step === 'connect' && form !== null && selected !== null && prefill !== null ? (
        <>
          <section className="add-server__section" aria-labelledby={`${titleId}-connect`}>
            <h2 id={`${titleId}-connect`} className="add-server__section-title">
              Connect
            </h2>
            <div className="add-server__grid">
              <div className="add-server__field">
                <label htmlFor={nameId} className="add-server__label">
                  Name
                </label>
                <input
                  id={nameId}
                  className="add-server__input"
                  type="text"
                  autoComplete="off"
                  value={form.name}
                  onChange={(event) => patch({ name: event.target.value })}
                />
              </div>

              <div className="add-server__field">
                <label htmlFor={addressId} className="add-server__label">
                  Server address
                </label>
                <input
                  id={addressId}
                  className="add-server__input add-server__input--mono"
                  type="text"
                  spellCheck={false}
                  autoComplete="off"
                  placeholder={selected.defaultBaseURL ?? ''}
                  value={form.address}
                  aria-describedby={addressHintId}
                  onChange={(event) => patch({ address: event.target.value })}
                />
                <span id={addressHintId} className="add-server__hint">
                  {prefill.hint}
                </span>
              </div>

              {offersFormatChoice(selected) ? (
                <fieldset className="add-server__field add-server__formats">
                  <legend id={formatId} className="add-server__label">
                    Format
                  </legend>
                  {selected.formats.map((format: WireFormat) => (
                    <label key={format} className="add-server__choice">
                      <input
                        type="radio"
                        name={formatId}
                        value={format}
                        checked={form.format === format}
                        onChange={() => patch({ format })}
                      />
                      {FORMAT_LABELS[format]}
                    </label>
                  ))}
                </fieldset>
              ) : null}

              <div className="add-server__field">
                <label htmlFor={keyId} className="add-server__label">
                  API key (optional)
                </label>
                <input
                  id={keyId}
                  className="add-server__input add-server__input--mono"
                  type="password"
                  autoComplete="new-password"
                  placeholder="Leave empty if the server has none"
                  value={key}
                  aria-describedby={keyHintId}
                  onChange={(event) => {
                    setKey(event.target.value);
                    setRefusal(null);
                  }}
                />
                <span id={keyHintId} className="add-server__hint">
                  {KEY_HINT}
                </span>
              </div>

              <div className="add-server__field add-server__field--wide">
                <HeaderRows form={form} onChange={(headers) => patch({ headers })} />
              </div>
            </div>

            <label htmlFor={privateId} className="add-server__choice add-server__choice--private">
              <input
                id={privateId}
                type="checkbox"
                checked={form.private}
                onChange={(event) => patch({ private: event.target.checked })}
              />
              Treat this server as private: projects set to &quot;self-hosted only&quot; may use it
            </label>

            {problem === null ? null : (
              <p id={problemId} role="status" className="add-server__problem">
                {problem}
              </p>
            )}
          </section>

          <div role="region" aria-label="Next action" className="add-server__next">
            <span className="add-server__next-icon" aria-hidden="true">
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
              >
                <path d="M5 12h14M13 6l6 6-6 6" />
              </svg>
            </span>
            <span className="add-server__next-text">
              <span className="add-server__next-label">Next</span>
              <span className="add-server__next-title">Test the connection</span>
              <span className="add-server__text">Checks the address and lists the models.</span>
            </span>
            <span className="add-server__next-buttons">
              <Button
                variant="primary"
                disabled={problem !== null || testing}
                aria-describedby={problem === null ? undefined : problemId}
                onClick={() => void testConnection()}
              >
                {testing ? 'Testing…' : 'Test connection'}
              </Button>
              <Button
                variant="secondary"
                disabled={problem !== null || saving}
                onClick={() => void save()}
              >
                Next
              </Button>
              <Button variant="ghost" onClick={onDone}>
                Cancel
              </Button>
            </span>
          </div>

          {testing ? (
            <p role="status" className="add-server__text">
              Testing the connection…
            </p>
          ) : null}
          {run !== null && !testing ? <TestResult run={run} stale={stale} /> : null}
          {refusal === null ? null : (
            <p id={refusalId} role="alert" className="add-server__alert">
              {refusal}
            </p>
          )}
        </>
      ) : null}
    </section>
  );
}
