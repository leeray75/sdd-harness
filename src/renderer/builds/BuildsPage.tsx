import { useEffect, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import type { FeatureDocs } from '../../shared/bridge';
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
  mainPlaceholder: 'The rounds, the agents, the issues and the files changed are added here.',
  factsLabel: 'Build facts',
  rounds: 'Rounds',
  spec: 'Spec',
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
            <p className="builds-page__placeholder">{BUILDS_TEXTS.mainPlaceholder}</p>
          </section>
        )}
      </div>
      {!loaded || tasks === null || facts === null ? null : (
        <aside className="builds-page__side" aria-label="Build side panel">
          <section aria-label="Tasks" className="builds-page__panel">
            <TasksRows tasks={tasks} heading />
          </section>
          <dl className="builds-page__facts" aria-label={BUILDS_TEXTS.factsLabel}>
            <dt>{BUILDS_TEXTS.rounds}</dt>
            <dd>{facts.rounds}</dd>
            <dt>{BUILDS_TEXTS.spec}</dt>
            <dd>{facts.spec}</dd>
          </dl>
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
}

/** The Builds page's container: it reads the target's documents and the repository, and keeps them in step with the pushes. */
export function BuildsPage({ target, onBackToChat }: BuildsPageProps): ReactNode {
  const projectId = target?.projectId ?? null;
  const feature = target?.feature ?? null;
  const [read, setRead] = useState<{
    key: string;
    docs: FeatureDocs | null;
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
      window.harness.featureDocs.read(projectId, feature).then(
        (result) => {
          if (!current) return;
          setRead((prev) => ({
            key,
            // A refused read keeps the last documents read, as the pane does (D57).
            docs: result.ok ? result.docs : prev?.key === key ? prev.docs : null,
            unreachable: !result.ok,
          }));
        },
        () => {
          if (current)
            setRead((prev) => ({
              key,
              docs: prev?.key === key ? prev.docs : null,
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

  const current = read !== null && read.key === key ? read : null;
  const docs = current?.docs ?? null;
  const ledgerText = docs === null ? null : docs.build.ledgerText;
  // A feature with no ledger has no build: the page shows its empty state, not the rows of tasks.md.
  const tasks = docs === null || ledgerText === null ? null : buildTasksOfDocs(docs);
  const ticket = docs === null ? '' : parseSpecs(docs.files['SPECS.md'].text).ticket;
  const branch = docs?.branch ?? null;
  const knownRepo = repo !== null && repo.project === projectId ? repo.repo : null;
  const opensIssue = ticket !== '' && issueNumberFor(ticket, knownRepo) !== null;
  const refusalText = refusal !== null && refusal.key === key ? refusal.text : null;

  /** Opens the feature's GitHub issue (D56). A refusal is kept here for the feature in view. */
  async function openTicket() {
    if (projectId === null || feature === null || key === null) return;
    const result = await window.harness.tracker.openTicket(projectId, feature);
    if (!result.ok) setRefusal({ key, text: result.reason });
  }

  return (
    <BuildsView
      feature={feature}
      node={docs?.node ?? null}
      ticket={ticket}
      opensIssue={opensIssue}
      branch={branch}
      tasks={tasks}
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
