import { useEffect, useId, useState } from 'react';
import { Button } from '../components/Button';
import { Skeleton } from '../components/Skeleton';
import type { JobId } from '../../shared/agent-protocol';
import {
  JOB_TITLES,
  SAME_MODEL_NOTE,
  type Assignments,
  type ModelProbeSummary,
  type ModelsSnapshot,
  type ProbeStatus,
  type SnapshotProvider,
} from '../../shared/models-overview';
import {
  backupBlockedOf,
  cardLineOf,
  goodForOf,
  SAME_MODEL_TICK_TEXT,
  testAssignPlanOf,
  type AssignAnswer,
  type JobSuggestion,
  type ListingAnswer,
  type ProbeAnswer,
  type TestedModel,
} from '../../shared/test-assign';
import { StepPills } from './AddServerWizard';
import {
  contextText,
  goodToneOf,
  initialTicks,
  PICK_HINT,
  PICK_LIMIT,
  RESULTS_NOTE,
  resultRowsOf,
  rowOrderAfter,
  runQueueOf,
  speedText,
  statusWord,
  STEP_FAILED_TEXT,
  tickDisabled,
  changesToSave,
  toggleTick,
  WIZARD_TITLE,
  type ResultRow,
} from './test-assign-view';
import './TestAssign.css';

/** The loading line of step 3's list, read by a screen reader beside its skeleton (p9-states, G4). */
export const TEST_LISTING_TEXT = 'Listing the models…';

// The Test and assign step (p8-test-and-assign, G7, design Models3Test.dc.html). It lists a saved provider's models, tests
// the ticked ones one after another (each through models.probe, two runs per probe, in main), shows the results, and
// assigns the ticked jobs (Save and use) through models.assign. Reached from the wizard's Next, and from a provider card.
// The model picker is a kept difference: the design has no picker (design-notes). The rules are in test-assign-view.ts
// and src/shared/test-assign.ts. The state is held by TestAssign; TestAssignView only draws it.

/** The job cards, in the order the step shows them (G7). */
export const CARD_ORDER: readonly JobId[] = ['writer', 'reviewer', 'planner', 'reader'];

/** Runs one bridge call. Resolves its answer, or null when the call throws. */
async function guarded<T>(call: () => Promise<T>): Promise<T | null> {
  try {
    return await call();
  } catch {
    return null;
  }
}

/** The stored tested models of every provider, from the overview: each summary with its provider and model. */
function testedFromSnapshot(snapshot: ModelsSnapshot | null): TestedModel[] {
  if (snapshot === null) return [];
  return snapshot.providers.flatMap((provider) =>
    provider.probes.map((summary) => ({
      ref: { provider: provider.id, model: summary.model },
      summary,
    })),
  );
}

/** A tested model list with one entry per model and provider: a new summary replaces the one it was tested with. */
function withSummary(list: readonly TestedModel[], next: TestedModel): TestedModel[] {
  const others = list.filter(
    (entry) => !(entry.ref.provider === next.ref.provider && entry.ref.model === next.ref.model),
  );
  return [...others, next];
}

/** The assignments used before the overview arrives: every job is unset. */
const NO_ASSIGNMENTS: Assignments = {
  planner: { model: null, backup: null },
  writer: { model: null, backup: null },
  reviewer: { model: null, backup: null },
  reader: { model: null, backup: null },
};

/** The summary a row shows, read from the stored tests of this provider. */
function summaryOfProvider(
  tested: readonly TestedModel[],
  providerId: string,
  model: string,
): ModelProbeSummary | undefined {
  return tested.find((entry) => entry.ref.provider === providerId && entry.ref.model === model)
    ?.summary;
}

/** One job card as the view draws it. */
export interface JobCardView {
  job: JobId;
  /** The job's title, from the shared titles. */
  title: string;
  /** True when no tested model qualifies: the box is disabled and the line is the reason. */
  disabled: boolean;
  ticked: boolean;
  line: string;
  /** Reviews code only: the "Use the same model as Writes code" checkbox is shown (D76). */
  sameBox: boolean;
  /** The checkbox's state. It has no effect while the checkbox is hidden. */
  sameTicked: boolean;
  /** The note when the card's model is the writer's model (D76), or null. */
  note: string | null;
}

/** What the view draws. Every value is derived or fixed; the handlers are the only way back to the page. */
export interface TestAssignViewProps {
  name: string;
  fromWizard: boolean;
  listing: ListingAnswer | null;
  models: readonly string[];
  ticked: readonly string[];
  running: boolean;
  rows: readonly ResultRow[];
  anyTested: boolean;
  cards: readonly JobCardView[];
  saving: boolean;
  refusal: string | null;
  onToggle: (model: string) => void;
  onTest: () => void;
  onRetry: () => void;
  onJobTick: (job: JobId, value: boolean) => void;
  onSameTick: (value: boolean) => void;
  onSave: () => void;
  onBack: () => void;
}

/** One summary's status cell: the word always shows, with a tick for passed and a cross otherwise. */
function StatusCell({ status }: { status: ProbeStatus }) {
  const passed = status === 'passed';
  return (
    <span className={`test-assign__status test-assign__status--${passed ? 'passed' : 'bad'}`}>
      <svg
        width="12"
        height="12"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        aria-hidden="true"
      >
        {passed ? <path d="M5 12l5 5 9-10" /> : <path d="M6 6l12 12M18 6L6 18" />}
      </svg>
      {statusWord(status)}
    </span>
  );
}

/** One row of the results table. A failed call shows its fixed text across the result columns. */
function ResultRowView({ row }: { row: ResultRow }) {
  const { summary } = row;
  if (row.reason !== null) {
    return (
      <tr className="test-assign__row">
        <th scope="row" className="test-assign__model">
          {row.model}
        </th>
        <td colSpan={6} className="test-assign__failed" role="alert">
          {row.reason}
        </td>
      </tr>
    );
  }
  if (row.testing || row.waiting || summary === null) {
    const word = row.testing ? 'testing…' : 'waiting';
    return (
      <tr className="test-assign__row">
        <th scope="row" className="test-assign__model">
          {row.model}
        </th>
        <td className="test-assign__muted">{word}</td>
        <td className="test-assign__muted">{word}</td>
        <td className="test-assign__muted">{word}</td>
        <td className="test-assign__muted">—</td>
        <td className="test-assign__muted">—</td>
        <td />
      </tr>
    );
  }
  return (
    <tr className="test-assign__row">
      <th scope="row" className="test-assign__model">
        {row.model}
      </th>
      <td>
        <StatusCell status={summary.chat} />
      </td>
      <td>
        <StatusCell status={summary.toolUse} />
      </td>
      <td>
        <StatusCell status={summary.editRun} />
      </td>
      <td>{contextText(summary.contextWindow)}</td>
      <td>{speedText(summary.tokensPerSecond)}</td>
      <td>
        <span className={`test-assign__good test-assign__good--${goodToneOf(goodForOf(summary))}`}>
          {goodForOf(summary)}
        </span>
      </td>
    </tr>
  );
}

/**
 * One job card: a checkbox with the job's title, and its line. A job with no suggestion is disabled with its reason. The
 * Reviews code card also shows the same-model checkbox (D76) when it is offered, and the note when the model is the writer's.
 */
function JobCard({
  card,
  onTick,
  onSameTick,
}: {
  card: JobCardView;
  onTick: (value: boolean) => void;
  onSameTick: (value: boolean) => void;
}) {
  const lineId = useId();
  const noteId = useId();
  const sameId = useId();
  const describedBy = card.note === null ? lineId : `${lineId} ${noteId}`;
  return (
    <div className={`test-assign__card${card.disabled ? ' test-assign__card--off' : ''}`}>
      <label className="test-assign__job">
        <input
          type="checkbox"
          checked={card.ticked && !card.disabled}
          disabled={card.disabled}
          aria-describedby={describedBy}
          onChange={(event) => onTick(event.target.checked)}
        />
        {card.title}
      </label>
      <span id={lineId} className="test-assign__line">
        {card.line}
      </span>
      {card.sameBox ? (
        <label className="test-assign__same" htmlFor={sameId}>
          <input
            id={sameId}
            type="checkbox"
            checked={card.sameTicked}
            onChange={(event) => onSameTick(event.target.checked)}
          />
          {SAME_MODEL_TICK_TEXT}
        </label>
      ) : null}
      {card.note === null ? null : (
        <span id={noteId} className="test-assign__note">
          {card.note}
        </span>
      )}
    </div>
  );
}

/** The step as it draws from its state. Pure apart from the ids the controls use. */
export function TestAssignView(props: TestAssignViewProps) {
  const titleId = useId();
  const pickId = useId();
  const hintId = useId();
  const resultsId = useId();
  const jobsId = useId();
  const {
    name,
    fromWizard,
    listing,
    models,
    ticked,
    running,
    rows,
    anyTested,
    cards,
    saving,
    refusal,
  } = props;
  const atLimit = ticked.length >= PICK_LIMIT;
  const subtitle =
    listing === null
      ? 'Checking the connection…'
      : listing.ok
        ? `${name} answered in ${listing.latencyMs} ms. Here is what each model can do.`
        : `${name} did not list its models.`;

  return (
    <section className="test-assign" aria-labelledby={titleId}>
      <div className="test-assign__intro">
        <h1 id={titleId} className="test-assign__title">
          {fromWizard ? WIZARD_TITLE : name}
        </h1>
        <p className="test-assign__subtitle">{subtitle}</p>
      </div>

      {fromWizard ? <StepPills step="test" /> : null}

      {listing === null ? <Skeleton label={TEST_LISTING_TEXT} shape="row" count={3} /> : null}

      {listing !== null && !listing.ok ? (
        <div className="test-assign__failure">
          <p role="alert" className="test-assign__alert">
            {listing.reason}
          </p>
          <div>
            <Button variant="secondary" onClick={props.onRetry}>
              Try again
            </Button>
          </div>
        </div>
      ) : null}

      {listing !== null && listing.ok ? (
        <section className="test-assign__section" aria-labelledby={pickId}>
          <div className="test-assign__heading">
            <h2 id={pickId} className="test-assign__section-title">
              Models to test
            </h2>
            {atLimit ? (
              <span id={hintId} className="test-assign__hint">
                {PICK_HINT}
              </span>
            ) : null}
          </div>
          <ul className="test-assign__picker">
            {models.map((model) => {
              const disabled = running || tickDisabled(ticked, model);
              return (
                <li key={model} className="test-assign__pick">
                  <label className="test-assign__pick-label">
                    <input
                      type="checkbox"
                      checked={ticked.includes(model)}
                      disabled={disabled}
                      aria-describedby={atLimit ? hintId : undefined}
                      onChange={() => props.onToggle(model)}
                    />
                    <span className="test-assign__mono">{model}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div>
            <Button
              variant="primary"
              busy={running}
              disabled={ticked.length === 0}
              onClick={props.onTest}
            >
              Test
            </Button>
          </div>
        </section>
      ) : null}

      {listing !== null && listing.ok && rows.length > 0 ? (
        <section className="test-assign__section" aria-labelledby={resultsId}>
          <div className="test-assign__heading">
            <h2 id={resultsId} className="test-assign__section-title">
              Test results
            </h2>
            <span className="test-assign__muted-text">3 small tasks per model</span>
          </div>
          <div className="test-assign__table-wrap">
            <table className="test-assign__table">
              <thead>
                <tr>
                  <th scope="col">Model</th>
                  <th scope="col">Chat</th>
                  <th scope="col">Use tools</th>
                  <th scope="col">Edit a file and run tests</th>
                  <th scope="col">Context</th>
                  <th scope="col">Speed</th>
                  <th scope="col">Good for</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <ResultRowView key={row.model} row={row} />
                ))}
              </tbody>
            </table>
          </div>
          <p className="test-assign__muted-text">{RESULTS_NOTE}</p>
        </section>
      ) : null}

      {anyTested ? (
        <section className="test-assign__section" aria-labelledby={jobsId}>
          <div className="test-assign__heading">
            <h2 id={jobsId} className="test-assign__section-title">
              Use these models for
            </h2>
            <span className="test-assign__muted-text">you can change this later</span>
          </div>
          <div className="test-assign__cards">
            {cards.map((card) => (
              <JobCard
                key={card.job}
                card={card}
                onTick={(value) => props.onJobTick(card.job, value)}
                onSameTick={props.onSameTick}
              />
            ))}
          </div>
        </section>
      ) : null}

      <div role="region" aria-label="Next action" className="test-assign__next">
        <span className="test-assign__next-icon" aria-hidden="true">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
          >
            <path d="M5 12l5 5 9-10" />
          </svg>
        </span>
        <span className="test-assign__next-text">
          <span className="test-assign__next-label">Next</span>
          <span className="test-assign__next-title">{`${name} is ready`}</span>
          <span className="test-assign__muted-text">
            Saves the server and updates &quot;Who does what&quot;.
          </span>
          {refusal === null ? null : (
            <span role="alert" className="test-assign__alert">
              {refusal}
            </span>
          )}
        </span>
        <span className="test-assign__next-buttons">
          <Button variant="primary" disabled={saving} onClick={props.onSave}>
            Save and use
          </Button>
          <Button variant="ghost" onClick={props.onBack}>
            Back
          </Button>
        </span>
      </div>
    </section>
  );
}

export interface TestAssignProps {
  /** The provider the step tests: the wizard's saved server, or the card's provider. */
  provider: { id: string; name: string };
  /** True when reached from the wizard: the title is the wizard's and the step pills show. */
  fromWizard: boolean;
  /** The overview the step reads its stored tests, its providers and its assignments from. */
  snapshot: ModelsSnapshot | null;
  /** Returns to the overview with no assignment. The provider is already saved. */
  onBack: () => void;
  /** Returns to the overview after Save and use has applied the changes. */
  onSaved: () => void;
}

/** Holds the step's state and calls the bridge. The rules it applies are in test-assign-view.ts and the shared module. */
export function TestAssign({ provider, fromWizard, snapshot, onBack, onSaved }: TestAssignProps) {
  // The listing: null while it is read, then the answer. A reload starts again from null.
  const [listing, setListing] = useState<ListingAnswer | null>(null);
  const [reloads, setReloads] = useState(0);
  // Each model's tests: the stored ones at the start, then each new answer replaces its model's.
  const [tested, setTested] = useState<TestedModel[]>(() => testedFromSnapshot(snapshot));
  const [order, setOrder] = useState<string[]>(() =>
    (snapshot?.providers.find((item) => item.id === provider.id)?.probes ?? []).map(
      (summary) => summary.model,
    ),
  );
  const [ticked, setTicked] = useState<string[]>([]);
  const [queued, setQueued] = useState<string[]>([]);
  const [current, setCurrent] = useState<string | null>(null);
  const [failures, setFailures] = useState<Readonly<Record<string, string>>>({});
  const [jobTicks, setJobTicks] = useState<Readonly<Record<JobId, boolean>>>({
    planner: false,
    writer: false,
    reviewer: false,
    reader: false,
  });
  // "Use the same model as Writes code" (D76). Off by default; it has no effect while its checkbox is hidden.
  const [sameTicked, setSameTicked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);

  // Lists the provider's models once, and again after Try again.
  useEffect(() => {
    let live = true;
    void guarded(() => window.harness.models.listModels(provider.id)).then((answer) => {
      if (!live) return;
      const next: ListingAnswer = answer ?? { ok: false, reason: STEP_FAILED_TEXT };
      setListing(next);
      if (next.ok) setTicked(initialTicks(next.models.map((model) => model.id)));
    });
    return () => {
      live = false;
    };
  }, [provider.id, reloads]);

  const models = listing !== null && listing.ok ? listing.models.map((model) => model.id) : [];
  const running = current !== null || queued.length > 0;
  const providers: readonly SnapshotProvider[] = snapshot?.providers ?? [];
  const assignments = snapshot?.assignments ?? NO_ASSIGNMENTS;
  // The one rule of the Reviews code choice (D76): the card's lines and notes and Save and use all read this plan.
  const plan = testAssignPlanOf(tested, providers, assignments, jobTicks.writer, sameTicked);
  const suggestions = plan.suggestions;
  const rows = resultRowsOf(
    order,
    (model) => summaryOfProvider(tested, provider.id, model),
    failures,
    current,
    queued,
  );
  const cards: JobCardView[] = CARD_ORDER.map((job) => {
    const suggestion: JobSuggestion = suggestions[job];
    const reviewer = job === 'reviewer';
    return {
      job,
      title: JOB_TITLES[job],
      disabled: suggestion.ref === null,
      ticked: jobTicks[job],
      line: cardLineOf(
        suggestion,
        assignments[job].model,
        providers,
        provider.id,
        backupBlockedOf(job, assignments[job].model, tested),
      ),
      sameBox: reviewer && plan.sameOffered,
      sameTicked: reviewer && sameTicked,
      note: reviewer && plan.note ? SAME_MODEL_NOTE : null,
    };
  });

  /** Tests the ticked models one after another. Each answer updates its row as it arrives. */
  async function runTests() {
    if (running) return;
    const queue = runQueueOf(models, ticked);
    if (queue.length === 0) return;
    setOrder((previous) => rowOrderAfter(previous, queue));
    setQueued(queue);
    for (const model of queue) {
      setCurrent(model);
      const answer: ProbeAnswer | null = await guarded(() =>
        window.harness.models.probe(provider.id, model),
      );
      setQueued((previous) => previous.filter((item) => item !== model));
      if (answer !== null && answer.ok) {
        const summary = answer.summary;
        setTested((previous) =>
          withSummary(previous, { ref: { provider: provider.id, model }, summary }),
        );
        setFailures((previous) =>
          Object.fromEntries(Object.entries(previous).filter(([key]) => key !== model)),
        );
      } else {
        const reason = answer === null ? STEP_FAILED_TEXT : answer.reason;
        setFailures((previous) => ({ ...previous, [model]: reason }));
      }
    }
    setCurrent(null);
  }

  /** Save and use: applies the ticked jobs' changes in order. A refusal keeps the page; success returns to the overview. */
  async function saveAndUse() {
    if (saving) return;
    const changes = changesToSave(CARD_ORDER, jobTicks, suggestions, assignments, tested);
    setSaving(true);
    setRefusal(null);
    const answer: AssignAnswer | null = await guarded(() => window.harness.models.assign(changes));
    setSaving(false);
    if (answer === null) {
      setRefusal(STEP_FAILED_TEXT);
      return;
    }
    if (!answer.ok) {
      setRefusal(answer.reason);
      return;
    }
    onSaved();
  }

  /** Try again: the listing is read again, and the picker starts from the new answer. */
  function retry() {
    setListing(null);
    setReloads((count) => count + 1);
  }

  return (
    <TestAssignView
      name={provider.name}
      fromWizard={fromWizard}
      listing={listing}
      models={models}
      ticked={ticked}
      running={running}
      rows={rows}
      anyTested={tested.length > 0}
      cards={cards}
      saving={saving}
      refusal={refusal}
      onToggle={(model) => setTicked((previous) => toggleTick(previous, model))}
      onTest={() => void runTests()}
      onRetry={retry}
      onJobTick={(job, value) => setJobTicks((previous) => ({ ...previous, [job]: value }))}
      onSameTick={setSameTicked}
      onSave={() => void saveAndUse()}
      onBack={onBack}
    />
  );
}
