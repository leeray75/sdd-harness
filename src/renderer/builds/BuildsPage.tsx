import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import type { FeatureDocs } from '../../shared/bridge';
import type { ModelState } from '../../shared/chat-run';
import { jobRowOf, projectOf } from '../../shared/model-view';
import { buildMainOf, type BuildMain } from '../../shared/build-main';
import { buildTasksOfDocs, type BuildTasks } from '../../shared/build-tasks';
import { DOC_TEXTS } from '../../shared/documents-pane';
import { issueNumberFor } from '../../shared/tracker';
import { parseSpecs } from '../../shared/spec-docs';
import { stepperOf } from '../../shared/stage-stepper';
import type { PathId } from '../../shared/workflow';
import { DocReader } from '../workspace/DocReader';
import { TicketChip } from '../workspace/HeaderChips';
import { StageStepper } from '../workspace/StageStepper';
import { TasksRows } from '../workspace/TasksRows';
import type { BuildStateResult } from '../../shared/bridge';
import {
  approveResultCall,
  isPushed,
  nextBuildOf,
  resumeBuildCall,
  reviseBuildCall,
  type BarActionResult,
  type BarTarget,
} from '../workspace/next-bar-calls';
import { NextBarView } from '../workspace/NextBar';
import { nextBarOf, type NextBarInput } from '../../shared/next-bar';
import { decisionFactsOf, type DecisionChoiceId } from '../../shared/decision-screens';
import { CHAT_REASONS } from '../../shared/chat-sessions';
import { BuildMainColumn } from './BuildMain';
import { buildsBarHandlers } from './builds-bar';
import { ActivityLog } from './ActivityLog';
import { RoundLimitScreen } from './RoundLimitScreen';
import { SpecProblemScreen, SuggestedChangeBlock } from './SpecProblemScreen';
import type { ActivityRecord } from '../../shared/build-activity';
import { costFactText, elapsedFactText, liveTotal, type UsageView } from '../../shared/usage';
import { useNow, useUsageFigures } from '../workspace/usage-hooks';
import './BuildsPage.css';

// The Builds page (p7-tasks-panel, F5, G1 to G6, Design Build.dc.html). It shows the build of the feature the Workspace
// selected: the header (Back to chat, the title "<Feature> · build", the ticket and branch chips, the stage stepper and the
// Build ledger button), a main column for the later rows, and a side panel with the Tasks panel and the facts. It reads the
// feature's documents through the same feature-docs read and watch as the Workspace (D57), and redraws on the same pushes,
// so a tasks.md or ledger change shows within 2 seconds. With no feature, or a feature with no build, it shows an empty
// state that points back to the Workspace. Its text is fixed, and the page uses tokens only.

/** The feature whose build the page shows: its project and its slug. */
export interface BuildsTarget {
  projectId: string;
  feature: string;
}

/** The fixed texts of the page. */
export const BUILDS_TEXTS = {
  back: 'Back to chat',
  backToWorkspace: 'Back to the Workspace',
  ledger: 'Build ledger',
  factsLabel: 'Build facts',
  elapsed: 'Elapsed',
  cost: 'Cost',
  rounds: 'Rounds',
  spec: 'Spec',
  proposedNote: 'Added only if you approve the changed spec.',
  noTarget: {
    heading: 'No build to show',
    text: 'Pick a feature in the Workspace, then open its build with See every step.',
  },
  noBuild: {
    heading: 'No build yet',
    text: 'This feature has no build yet. Start the build in the Workspace.',
  },
} as const;

/** The title of a feature's build page: "<Feature> · build". */
export function buildsTitleOf(feature: string): string {
  return `${feature} · build`;
}

/** The page's facts: the round in words, and the spec version (Rounds "n of limit", Spec "locked · v<n>"). */
export function buildsFactsOf(tasks: BuildTasks): { rounds: string; spec: string } {
  const rounds = tasks.rounds === null ? '—' : `${tasks.rounds.current} of ${tasks.rounds.limit}`;
  const spec = tasks.specVersion === null ? '—' : `locked · v${tasks.specVersion}`;
  return { rounds, spec };
}

/**
 * The page's Elapsed and Cost facts (p9-usage-tracking, G7): the build's working time, counted up while a step runs, and its
 * cost in the fixed texts. Each reads "—" when there is nothing to show.
 */
export function usageFactsOf(usage: UsageView | null): { elapsed: string; cost: string } {
  const total = usage === null ? null : liveTotal(usage);
  return { elapsed: elapsedFactText(total?.workMs ?? 0), cost: costFactText(total) };
}

export interface BuildsViewProps {
  /** The feature the page shows, or null when the Workspace has none selected. */
  feature: string | null;
  /** The feature's node, for the stage stepper; null when it is not known. */
  node: PathId | null;
  /** The ticket from SPECS.md; '' when there is none. */
  ticket: string;
  /** True when the ticket is an issue of the project's repository, so the chip opens it. */
  opensIssue: boolean;
  /** The project's current branch, read at every node (the documents read's branch); null when git gives none. */
  branch: string | null;
  /** The Tasks panel's data; null when the feature has no ledger. */
  tasks: BuildTasks | null;
  /** The main column's derivation (rounds, agents, issues, files); null when the feature has no ledger. */
  main?: BuildMain | null;
  /** The page's own Next bar, drawn below the main column (p7-rounds-agents-issues, G6); null or absent when none. */
  nextBar?: ReactNode;
  /**
   * A decision screen (p7-decision-screens, G4), drawn in place of the main column while the build is paused for a spec
   * problem or ends at the round limit; null or absent for the normal main column.
   */
  mainScreen?: ReactNode;
  /** The suggested spec change of the side panel, above Activity, while the spec-problem screen shows; null or absent. */
  sideSuggestion?: ReactNode;
  /** The Activity log of the side panel, under the facts (p7-activity-log, G7); null or absent when none. */
  activity?: ReactNode;
  /** The latest build's time and cost (p9-usage-tracking, G7); null or absent shows "—" for both facts. */
  usage?: UsageView | null;
  /** build-ledger.md's text, for the Build ledger reader; null when absent. */
  ledgerText: string | null;
  /** The project could not be read: the page shows the last documents read, with the fixed text. */
  unreachable: boolean;
  /** False until the first read of the target has come back; the body then waits instead of showing the empty state. */
  loaded: boolean;
  /** The refusal of the ticket chip, or null. */
  refusal: string | null;
  /** True while the Build ledger reader is open. */
  ledgerOpen: boolean;
  onBackToChat: () => void;
  onOpenTicket: () => void;
  onOpenLedger: () => void;
  onCloseLedger: () => void;
}

/** The arrow of the Back to chat button. */
function BackIcon(): ReactNode {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

/** One empty state: its heading and text, and the button that points back to the Workspace or the chat. */
function EmptyState({
  heading,
  text,
  action,
  onAction,
}: {
  heading: string;
  text: string;
  action: string;
  onAction: () => void;
}): ReactNode {
  return (
    <section className="builds-page__empty" aria-label={heading}>
      <h2 className="builds-page__empty-heading">{heading}</h2>
      <p className="builds-page__empty-text">{text}</p>
      <Button variant="secondary" onClick={onAction}>
        {action}
      </Button>
    </section>
  );
}

/** The page as drawn from the values its container reads. Pure: it draws what it is given. */
export function BuildsView({
  feature,
  node,
  ticket,
  opensIssue,
  branch,
  tasks,
  main = null,
  nextBar = null,
  mainScreen = null,
  sideSuggestion = null,
  activity = null,
  usage = null,
  ledgerText,
  unreachable,
  loaded,
  refusal,
  ledgerOpen,
  onBackToChat,
  onOpenTicket,
  onOpenLedger,
  onCloseLedger,
}: BuildsViewProps): ReactNode {
  if (feature === null) {
    return (
      <div className="builds-page">
        <EmptyState
          heading={BUILDS_TEXTS.noTarget.heading}
          text={BUILDS_TEXTS.noTarget.text}
          action={BUILDS_TEXTS.backToWorkspace}
          onAction={onBackToChat}
        />
      </div>
    );
  }
  const stepper = node === null ? null : stepperOf({ kind: 'feature', node, questionOpen: false });
  const facts = tasks === null ? null : buildsFactsOf(tasks);
  const usageFacts = usageFactsOf(usage);
  return (
    <div className="builds-page">
      <div className="builds-page__column">
        <header className="builds-page__head">
          <div className="builds-page__title-row">
            <Button variant="secondary" size="small" onClick={onBackToChat}>
              <BackIcon />
              {BUILDS_TEXTS.back}
            </Button>
            <h1 className="builds-page__title">{buildsTitleOf(feature)}</h1>
            {ticket === '' ? null : (
              <TicketChip ticket={ticket} opensIssue={opensIssue} onOpen={onOpenTicket} />
            )}
            {branch === null ? null : (
              <span className="header-chip header-chip--ticket">{branch}</span>
            )}
            <span className="builds-page__spacer" />
            {ledgerText === null ? null : (
              <Button variant="secondary" size="small" onClick={onOpenLedger}>
                {BUILDS_TEXTS.ledger}
              </Button>
            )}
          </div>
          {refusal === null ? null : (
            <p role="status" className="builds-page__status">
              {refusal}
            </p>
          )}
          {unreachable ? <p className="builds-page__status">{DOC_TEXTS.unreachable}</p> : null}
          {stepper === null ? null : <StageStepper items={stepper} />}
        </header>
        {!loaded ? null : tasks === null || facts === null ? (
          <EmptyState
            heading={BUILDS_TEXTS.noBuild.heading}
            text={BUILDS_TEXTS.noBuild.text}
            action={BUILDS_TEXTS.backToWorkspace}
            onAction={onBackToChat}
          />
        ) : (
          <section className="builds-page__main" aria-label="Build rows">
            {mainScreen ?? (main === null ? null : <BuildMainColumn main={main} />)}
            {nextBar}
          </section>
        )}
      </div>
      {!loaded || tasks === null || facts === null ? null : (
        <aside className="builds-page__side" aria-label="Build side panel">
          <section aria-label="Tasks" className="builds-page__panel">
            <TasksRows tasks={tasks} heading />
            {tasks.rows.some((row) => row.state === 'proposed') ? (
              <p className="builds-page__note">{BUILDS_TEXTS.proposedNote}</p>
            ) : null}
          </section>
          <dl className="builds-page__facts" aria-label={BUILDS_TEXTS.factsLabel}>
            <dt>{BUILDS_TEXTS.elapsed}</dt>
            <dd>{usageFacts.elapsed}</dd>
            <dt>{BUILDS_TEXTS.cost}</dt>
            <dd>{usageFacts.cost}</dd>
            <dt>{BUILDS_TEXTS.rounds}</dt>
            <dd>{facts.rounds}</dd>
            <dt>{BUILDS_TEXTS.spec}</dt>
            <dd>{facts.spec}</dd>
          </dl>
          {sideSuggestion}
          {activity}
        </aside>
      )}
      {ledgerOpen && ledgerText !== null ? (
        <DocReader
          title="Build ledger"
          path={`docs/specs/${feature}/build-ledger.md`}
          text={ledgerText}
          changed={new Set<number>()}
          onClose={onCloseLedger}
        />
      ) : null}
    </div>
  );
}

export interface BuildsPageProps {
  /** The feature the Workspace selected, or null. */
  target: BuildsTarget | null;
  /** Returns to the Workspace with the target's chat selected (or with none, when the target is null). */
  onBackToChat: () => void;
  /** No model is connected: the Next bar's Start and Approve buttons say so, as the Workspace's do. */
  noModel: boolean;
  /** The model state (G6): the agent cards turn red while their job's main model is offline. Unset means none is. */
  modelState?: ModelState | null;
}

/** The Builds page's container: it reads the target's documents and the repository, and keeps them in step with the pushes. */
export function BuildsPage({
  target,
  onBackToChat,
  noModel,
  modelState = null,
}: BuildsPageProps): ReactNode {
  const projectId = target?.projectId ?? null;
  const feature = target?.feature ?? null;
  const [read, setRead] = useState<{
    key: string;
    docs: FeatureDocs | null;
    /** The build state for the Next bar (the same read the Workspace makes); null when it failed. */
    state: BuildStateResult | null;
    unreachable: boolean;
  } | null>(null);
  const [repo, setRepo] = useState<{ project: string; repo: string | null } | null>(null);
  const [refusal, setRefusal] = useState<{ key: string; text: string } | null>(null);
  // The reader is open for one feature's key only, so a change of target closes it (as the refusal is kept per key).
  const [ledgerKey, setLedgerKey] = useState<string | null>(null);
  const key = projectId !== null && feature !== null ? `${projectId}/${feature}` : null;

  // The feature's documents: read on the target, and read again on the watch's push or the build's push. The watch itself
  // is the Workspace's (its documents pane watches the selected feature), so the page does not set another one.
  useEffect(() => {
    if (projectId === null || feature === null || key === null) return;
    let current = true;
    const load = () => {
      Promise.all([
        window.harness.featureDocs.read(projectId, feature),
        window.harness.build.state({ project: projectId, feature }),
      ]).then(
        ([result, state]) => {
          if (!current) return;
          setRead((prev) => ({
            key,
            // A refused read keeps the last documents read, as the pane does (D57).
            docs: result.ok ? result.docs : prev?.key === key ? prev.docs : null,
            state,
            unreachable: !result.ok,
          }));
        },
        () => {
          if (current)
            setRead((prev) => ({
              key,
              docs: prev?.key === key ? prev.docs : null,
              state: null,
              unreachable: true,
            }));
        },
      );
    };
    load();
    const offDocs = window.harness.featureDocs.onChanged((event) => {
      if (event.projectId === projectId && event.feature === feature) load();
    });
    const offBuild = window.harness.build.onChanged((event) => {
      if (event.project === projectId && event.feature === feature) load();
    });
    return () => {
      current = false;
      offDocs();
      offBuild();
    };
  }, [projectId, feature, key]);

  // The project's repository, for the ticket chip (D56): it opens only an issue of that repository.
  useEffect(() => {
    if (projectId === null) return;
    let live = true;
    window.harness.tracker.status(projectId).then(
      (status) => {
        if (live) setRepo({ project: projectId, repo: status.repo });
      },
      () => {
        if (live) setRepo({ project: projectId, repo: null });
      },
    );
    return () => {
      live = false;
    };
  }, [projectId]);

  // The Activity log (p7-activity-log, G5): read on the target, and read again on the log's push. A refused read shows
  // the empty log, with the rest of the page unchanged.
  const [activity, setActivity] = useState<{ key: string; records: ActivityRecord[] } | null>(null);
  useEffect(() => {
    if (projectId === null || feature === null || key === null) return;
    let live = true;
    const load = () => {
      window.harness.build.activity({ project: projectId, feature }).then(
        (records) => {
          if (live) setActivity({ key, records });
        },
        () => {
          if (live) setActivity({ key, records: [] });
        },
      );
    };
    load();
    const off = window.harness.build.onActivityChanged((event) => {
      if (event.project === projectId && event.feature === feature) load();
    });
    return () => {
      live = false;
      off();
    };
  }, [projectId, feature, key]);
  const activityRecords = activity !== null && activity.key === key ? activity.records : [];

  // The build's time and cost (p9-usage-tracking, G7), counted up once a second while a step runs.
  const usageFigures = useUsageFigures(projectId, feature);
  const usageNow = useNow(usageFigures !== null && usageFigures.runningSince !== null);

  const current = read !== null && read.key === key ? read : null;
  const docs = current?.docs ?? null;
  const ledgerText = docs === null ? null : docs.build.ledgerText;
  // The decision screen (p7-decision-screens, G3): the spec-problem pause or the round limit, from the documents and the state.
  const decision = docs === null ? null : decisionFactsOf({ docs, build: current?.state ?? null });
  const proposed =
    decision?.kind === 'spec-problem' ? decision.proposed.map((task) => task.title) : [];
  // A feature with no ledger has no build: the page shows its empty state, not the rows of tasks.md.
  const tasks = docs === null || ledgerText === null ? null : buildTasksOfDocs(docs, proposed);
  const ticket = docs === null ? '' : parseSpecs(docs.files['SPECS.md'].text).ticket;
  const branch = docs?.branch ?? null;
  const knownRepo = repo !== null && repo.project === projectId ? repo.repo : null;
  const opensIssue = ticket !== '' && issueNumberFor(ticket, knownRepo) !== null;
  const refusalText = refusal !== null && refusal.key === key ? refusal.text : null;
  // The main column (p7-rounds-agents-issues, G1 to G5): the derivation over the ledger, changes.md and the line counts.
  const main =
    docs === null || ledgerText === null
      ? null
      : buildMainOf({
          ledgerText,
          changesText: docs.build.changesText,
          feature: docs.feature,
          lineCounts: docs.lineCounts,
          offline: {
            writer: jobRowOf(projectOf(modelState), 'writer')?.offline === true,
            reviewer: jobRowOf(projectOf(modelState), 'reviewer')?.offline === true,
          },
        });

  /** Opens the feature's GitHub issue (D56). A refusal is kept here for the feature in view. */
  async function openTicket() {
    if (projectId === null || feature === null || key === null) return;
    const result = await window.harness.tracker.openTicket(projectId, feature);
    if (!result.ok) setRefusal({ key, text: result.reason });
  }

  // The Next bar (D58 to D61, G6): the Workspace's derivation and buttons for the feature in view. The build facts come from
  // the same state read; the buttons that need the Workspace's own state go back to it (see the notes below).
  const buildState = current?.state ?? null;
  const barTarget: BarTarget | null =
    projectId !== null && feature !== null ? { project: projectId, feature } : null;
  const nextBuild = nextBuildOf(docs === null ? null : { state: buildState, build: docs.build });
  const ship = docs?.ship ?? null;
  const barInput: NextBarInput | null =
    docs === null
      ? null
      : {
          screen: 'feature',
          node: docs.node,
          running: false,
          questionOpen: false,
          // The page shows a feature's build, so the plan's session check does not apply here.
          hasSession: true,
          readOnly: current?.unreachable ?? false,
          noModel,
          build: nextBuild,
          ship,
          pushed: isPushed(ship),
          hasRepo: knownRepo !== null,
          buildLive: buildState?.hasController ?? false,
        };
  const bar = barInput === null ? null : nextBarOf(barInput);
  // Approve sends the commit message the card shows; Push again (an approved result) sends none (D60).
  const commitMessage = ship?.approved === true ? null : (ship?.proposedMessage ?? null);
  // The bar's handlers: the shared calls, and the four buttons that return to the chat (builds-bar.ts).
  const nextBar =
    bar === null ? null : (
      <NextBarView
        bar={bar}
        focusOnAmber={false}
        {...buildsBarHandlers({
          target: barTarget,
          commitMessage,
          onBackToChat,
          onOpenLedger: () => setLedgerKey(key),
        })}
      />
    );

  // The decision screens (p7-decision-screens, G4): each choice runs the call the Workspace's cards and the Next bar run.
  // Not yet changes nothing and keeps the page; Ask for changes goes back to the chat.
  function decide(id: DecisionChoiceId): Promise<BarActionResult> {
    if (barTarget === null) return Promise.resolve({ ok: false, reason: CHAT_REASONS.request });
    switch (id) {
      case 'revise':
        return reviseBuildCall(barTarget);
      case 'continue':
        return resumeBuildCall(barTarget, 'continue');
      case 'stop':
        return resumeBuildCall(barTarget, 'stop');
      case 'approve-and-push':
        return approveResultCall(barTarget, commitMessage);
      case 'ask-for-changes':
        onBackToChat();
        return Promise.resolve({ ok: true });
      case 'not-yet':
        return Promise.resolve({ ok: true });
    }
  }
  const unreachable = current?.unreachable ?? false;
  const screen =
    decision === null ? null : decision.kind === 'spec-problem' ? (
      <SpecProblemScreen
        facts={decision}
        disabled={unreachable}
        onChoice={decide}
        onBackToChat={onBackToChat}
      />
    ) : (
      <RoundLimitScreen
        facts={decision}
        rounds={main?.rounds ?? null}
        disabled={unreachable}
        onChoice={decide}
      />
    );
  const sideSuggestion =
    decision?.kind === 'spec-problem' ? (
      <SuggestedChangeBlock suggestion={decision.suggestion} />
    ) : null;

  return (
    <BuildsView
      feature={feature}
      node={docs?.node ?? null}
      ticket={ticket}
      opensIssue={opensIssue}
      branch={branch}
      tasks={tasks}
      main={main}
      nextBar={nextBar}
      mainScreen={screen}
      sideSuggestion={sideSuggestion}
      activity={<ActivityLog records={activityRecords} />}
      usage={
        usageFigures === null
          ? null
          : { total: usageFigures.build, runningSince: usageFigures.runningSince, now: usageNow }
      }
      ledgerText={ledgerText}
      unreachable={current?.unreachable ?? false}
      loaded={current !== null}
      refusal={refusalText}
      ledgerOpen={ledgerKey !== null && ledgerKey === key}
      onBackToChat={onBackToChat}
      onOpenTicket={() => void openTicket()}
      onOpenLedger={() => setLedgerKey(key)}
      onCloseLedger={() => setLedgerKey(null)}
    />
  );
}
