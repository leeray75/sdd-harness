// The Builds page's main column (p7-rounds-agents-issues, F5, G1 to G5, G8): the review round cards, the "Who is working"
// agent cards, the issues table and the files changed. A pure derivation over the build ledger's text (parseLedger), the
// changes.md text and the git line counts (FeatureDocs.lineCounts). Shared code: it imports only from src/shared/ and the
// pure policy module src/main/policy/tightening.ts (effectiveTools, which names no Node or Electron API), and no DOM API.
// docs/workflow-engine.md ("Build view and Tasks panel") is the reference for this module.

import type { JobId } from './agent-protocol';
import type { LineCount } from './bridge';
import { BUILD_TASK_TEXTS } from './build-tasks';
import { JOBS } from './jobs';
import {
  parseLedger,
  type LedgerFile,
  type LedgerFindingRow,
  type LedgerReviewSection,
} from './spec-docs';
import type { ToolName } from './tools';
import { effectiveTools, type Tightening } from '../main/policy/tightening';

/** The three jobs the page's agent cards show, in order. The planner is not a build job. */
export type BuildAgentJob = Extract<JobId, 'writer' | 'reviewer' | 'reader'>;

/** The plain-language label of each tool, for the allowed chips. */
export const TOOL_LABELS: Record<ToolName, string> = {
  read_file: 'read files',
  list_files: 'list files',
  search_text: 'search files',
  write_file: 'write files',
  edit_file: 'edit files',
  run_command: 'run commands',
  read_ticket: 'read ticket',
  ask_user: 'ask you',
};

/** The fixed texts of the derivation: the denied chips, the dashed notes and the empty values. */
export const BUILD_MAIN_TEXTS = {
  deniedForEveryJob: ['no spec edits', 'no git', 'no network'],
  deniedForReadOnlyJob: 'no edits',
  readerModel: 'not used',
  noModel: 'not recorded',
  noIssueText: 'not recorded',
  noCriterion: '—',
  firstRound: 'Runs after the code is written.',
  live: 'now',
  matches: 'matches git',
  differs: 'differs from git',
  notChecked: 'not checked against git',
  notInGit: 'not in git',
  notInChangesMd: 'not in changes.md',
} as const;

/** One round card: a finished round, the live round, or a later round that is still to run. */
export interface RoundCard {
  round: number;
  state: 'finished' | 'live' | 'later';
  /** "Round 2", with " · now" on the live round. */
  title: string;
  /** A finished round's verdict and finding count, the live round's worker line, or the dashed note. */
  line: string;
  /** The live round's phase in words ("reviewing code"); null on the other cards. */
  phase: string | null;
}

/** The review rounds of the current revision. */
export interface RoundsView {
  /** "up to 3; the app stops at 3", or null when the ledger has no limit. */
  heading: string | null;
  cards: RoundCard[];
}

/** One agent card's status word. Its chip always shows the word, never only a colour. */
export type AgentStatus = 'writing' | 'waiting' | 'checking' | 'idle';

/** One agent card of "Who is working". */
export interface AgentCard {
  job: BuildAgentJob;
  /** The job's name with a capital letter: "Writes code". */
  title: string;
  /** The ledger's model for the job, "not recorded" when the ledger gives none, "not used" for the reader. */
  model: string;
  status: AgentStatus;
  /**
   * True while the build is not done and the job's main model's provider is offline (p8-backup-switch-over, G6). The card
   * turns red and its chip reads "offline"; the model shown is still the ledger's model in use.
   */
  offline: boolean;
  /** The job's allowed tools, as chip labels, from effectiveTools over BASE_TOOLS. */
  allowed: string[];
  /** The grey chips for what the job may not do. */
  denied: string[];
}

/** The status of one issue, as the table words it. */
export type IssueStatusKind = 'rejected' | 'fixed' | 'checking' | 'open';

/** One row of the issues table: one finding of the current revision, once, with its latest state. */
export interface IssueRow {
  id: string;
  /** The finding's problem text, or "not recorded". */
  issue: string;
  /** The AC ids the problem names, or "see failing: ...", or the dash. */
  criterion: string;
  where: string;
  /** The status in words: "rejected", "fixed in round 2", "checking" or "open". */
  status: string;
  statusKind: IssueStatusKind;
}

/** One row of the files list: a changes.md path, or a path git shows that changes.md does not list. */
export interface FileRow {
  path: string;
  /** The added and removed lines; null when the file has no git count. */
  added: number | null;
  removed: number | null;
  binary: boolean;
  /** The disagreement with git, in words; null when the file and git agree. */
  flag: string | null;
}

/** The files-changed summary and its rows. */
export interface FilesView {
  /** "9 files · +312 −41 · matches git" (or "differs from git", or "not checked against git"). */
  summary: string;
  /** True when every path agrees with git; null when git was not read. */
  matches: boolean | null;
  rows: FileRow[];
}

/** What the derivation reads: the two file texts, the line counts and the tightening of the job tools. */
export interface BuildMainInput {
  /** build-ledger.md's text; null when the file is absent. */
  ledgerText: string | null;
  /** changes.md's text; null when the file is absent. */
  changesText: string | null;
  /** The feature's slug: its own docs/specs/<feature>/ files are left out of the files comparison. */
  feature: string;
  /** FeatureDocs.lineCounts: null at a node that does not read git, or when the read failed. */
  lineCounts: readonly LineCount[] | null;
  /** A project's tightening of the job tools. Omitted, no tool is removed (no project stores one today). */
  tightening?: Tightening;
  /** Whether each build job's main model is offline now (the model state's rows, G6). Omitted, none is. */
  offline?: Partial<Record<'writer' | 'reviewer', boolean>>;
}

/** The whole derivation: the page's main column. */
export interface BuildMain {
  rounds: RoundsView;
  agents: AgentCard[];
  issues: IssueRow[];
  files: FilesView;
}

const NO_TIGHTENING: Tightening = { remove: {} };
const MINUS = '−';

function capitalised(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** "round 2", or "change round U1": how a review section is named in a status. */
function labelOf(section: LedgerReviewSection): string {
  return section.round !== null ? `round ${section.round}` : `change round U${section.change ?? 0}`;
}

/** True while the live round of the ledger is this section's next round: running, reviewing, and the next round is current. */
function nextRoundIsLive(section: LedgerReviewSection, ledger: LedgerFile): boolean {
  return (
    ledger.state === 'running' &&
    ledger.phase === 'reviewing' &&
    section.round !== null &&
    ledger.currentRound === section.round + 1
  );
}

function finishedCard(round: number, section: LedgerReviewSection): RoundCard {
  const found = section.findings.length;
  const verdict = section.verdict === 'PASS' ? 'Passed' : 'Found issues';
  return {
    round,
    state: 'finished',
    title: `Round ${round}`,
    line: `${verdict} · ${plural(found, 'finding', 'findings')}`,
    phase: null,
  };
}

function liveCard(round: number): RoundCard {
  return {
    round,
    state: 'live',
    title: `Round ${round} · ${BUILD_MAIN_TEXTS.live}`,
    line: BUILD_TASK_TEXTS.reviewer,
    phase: 'reviewing code',
  };
}

function laterCard(round: number): RoundCard {
  return {
    round,
    state: 'later',
    title: `Round ${round}`,
    line:
      round === 1 ? BUILD_MAIN_TEXTS.firstRound : `Runs only if round ${round - 1} finds issues.`,
    phase: null,
  };
}

/**
 * The review round cards of the current revision (AC1). One card per round up to the limit: a finished round with its verdict
 * and finding count, the live round (running, reviewing, at the current round) highlighted, and each round after the last one
 * reached as a dashed card that runs only if the round before it finds issues.
 */
function roundsOf(ledger: LedgerFile): RoundsView {
  const sections = ledger.reviews.filter(
    (section) => section.kind === 'round' && section.revision === ledger.revision,
  );
  const liveRound =
    ledger.state === 'running' && ledger.phase === 'reviewing' ? ledger.currentRound : null;
  const reached = Math.max(0, liveRound ?? 0, ...sections.map((section) => section.round ?? 0));
  const last = Math.max(ledger.limit ?? 0, reached);
  const cards: RoundCard[] = [];
  for (let round = 1; round <= last; round += 1) {
    const section = sections.find((item) => item.round === round);
    if (section !== undefined) cards.push(finishedCard(round, section));
    else if (round === liveRound) cards.push(liveCard(round));
    else cards.push(laterCard(round));
  }
  const limit = ledger.limit;
  return {
    heading: limit === null ? null : `up to ${limit}; the app stops at ${limit}`,
    cards,
  };
}

function statusOf(job: BuildAgentJob, ledger: LedgerFile): AgentStatus {
  if (job === 'reader' || ledger.state !== 'running') return 'idle';
  if (job === 'writer') return ledger.phase === 'implementing' ? 'writing' : 'waiting';
  return ledger.phase === 'reviewing' ? 'checking' : 'waiting';
}

/**
 * The agent cards of "Who is working" (AC2). The allowed chips are the job's base tools after the project's tightening, so a
 * removed tool leaves the allowed chips. The denied chips are the three every job has, plus "no edits" for the reviewer and
 * the reader.
 */
function agentsOf(
  ledger: LedgerFile,
  tightening: Tightening,
  offline: BuildMainInput['offline'],
): AgentCard[] {
  const jobs: readonly BuildAgentJob[] = ['writer', 'reviewer', 'reader'];
  return jobs.map((job: BuildAgentJob) => {
    const jobId: JobId = job;
    const model =
      job === 'reader'
        ? BUILD_MAIN_TEXTS.readerModel
        : ledger.models[job] || BUILD_MAIN_TEXTS.noModel;
    return {
      job,
      title: capitalised(JOBS[jobId].name),
      model,
      status: statusOf(job, ledger),
      // Red only while the build is not done (G6), and never for the reader, which no job runs yet.
      offline: job !== 'reader' && offline?.[job] === true && ledger.state !== 'done',
      allowed: effectiveTools(jobId, tightening).map((tool) => TOOL_LABELS[tool]),
      denied: [
        ...BUILD_MAIN_TEXTS.deniedForEveryJob,
        ...(job === 'writer' ? [] : [BUILD_MAIN_TEXTS.deniedForReadOnlyJob]),
      ],
    };
  });
}

/** The AC ids a problem names, in order, each once. */
function criterionIdsOf(problem: string): string[] {
  return [...new Set(problem.match(/AC\d+/g) ?? [])];
}

/** The criterion cell: the AC ids in the problem, else the review's failing criteria, else the dash. */
function criterionOf(row: LedgerFindingRow, section: LedgerReviewSection): string {
  const ids = criterionIdsOf(row.problem ?? '');
  if (ids.length > 0) return ids.join(', ');
  const failing = section.failing ?? [];
  return failing.length > 0 ? `see failing: ${failing.join(', ')}` : BUILD_MAIN_TEXTS.noCriterion;
}

/**
 * The status of a finding from its latest occurrence (AC3): rejected when the writer rejected it; fixed in the next review
 * section when that one does not raise the same id, checking while that next round is live; otherwise open.
 */
function statusOfIssue(
  row: LedgerFindingRow,
  index: number,
  sections: readonly LedgerReviewSection[],
  ledger: LedgerFile,
): { status: string; kind: IssueStatusKind } {
  if (row.decision === 'REJECT') return { status: 'rejected', kind: 'rejected' };
  const section = sections[index];
  const next = sections[index + 1];
  if (row.decision !== 'ACCEPT' || section === undefined) {
    return { status: 'open', kind: 'open' };
  }
  if (next !== undefined) {
    if (next.findings.some((item) => item.finding === row.finding)) {
      return { status: 'open', kind: 'open' };
    }
    return { status: `fixed in ${labelOf(next)}`, kind: 'fixed' };
  }
  if (nextRoundIsLive(section, ledger)) return { status: 'checking', kind: 'checking' };
  return { status: 'open', kind: 'open' };
}

/**
 * The issues table of the current revision (AC3): one row per finding id, from the finding's latest occurrence, in the order
 * the ids first appear. An old ledger (no Problem column) gives "not recorded" as the issue text.
 */
function issuesOf(ledger: LedgerFile): IssueRow[] {
  if (ledger.revision === null) return [];
  const sections = ledger.reviews.filter((section) => section.revision === ledger.revision);
  const latest = new Map<string, { index: number; row: LedgerFindingRow }>();
  sections.forEach((section, index) => {
    for (const row of section.findings) latest.set(row.finding, { index, row });
  });
  return [...latest.values()].map(({ index, row }) => {
    const section = sections[index];
    const problem = (row.problem ?? '').trim();
    const { status, kind } = statusOfIssue(row, index, sections, ledger);
    return {
      id: row.finding,
      issue: problem === '' ? BUILD_MAIN_TEXTS.noIssueText : problem,
      criterion: section === undefined ? BUILD_MAIN_TEXTS.noCriterion : criterionOf(row, section),
      where: row.location,
      status,
      statusKind: kind,
    };
  });
}

/** The changes.md paths: the first cell of each table row, backticks and a leading "./" removed, the header and separators left out. */
export function changedPathsOf(changesText: string | null): string[] {
  if (changesText === null) return [];
  const paths: string[] = [];
  for (const raw of changesText.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (!line.startsWith('|')) continue;
    const cells = line
      .replace(/^\|/, '')
      .replace(/(?<!\\)\|$/, '')
      .split(/(?<!\\)\|/);
    const first = (cells[0] ?? '').replace(/`/g, '').trim();
    if (first === '' || first === 'File' || /^:?-+:?$/.test(first)) continue;
    const path = first.replace(/\\/g, '/').replace(/^\.\//, '');
    if (!paths.includes(path)) paths.push(path);
  }
  return paths;
}

/** The lock state file of the approval lock (D36), a workflow file the files comparison leaves out (revision 1). */
const LOCK_STATE_FILE = 'docs/specs/.sdd-state.json';

/**
 * True for a workflow file the files comparison leaves out: a path inside the feature's own docs/specs folder, and the lock
 * state file (p7-rounds-agents-issues, G5, revision 1).
 */
function isFeatureDoc(path: string, feature: string): boolean {
  return path === LOCK_STATE_FILE || path.startsWith(`docs/specs/${feature}/`);
}

/**
 * The files-changed list (AC5): each changes.md path with its counts; a path git does not show is flagged "not in git"; a
 * path git shows that changes.md does not list is added and flagged "not in changes.md". The feature's own docs are left out.
 * Without git counts, the list shows the changes.md paths and says they are not checked against git.
 */
export function filesOf(
  changesText: string | null,
  feature: string,
  lineCounts: readonly LineCount[] | null,
): FilesView {
  const listed = changedPathsOf(changesText).filter((path) => !isFeatureDoc(path, feature));
  if (lineCounts === null) {
    const rows: FileRow[] = listed.map((path) => ({
      path,
      added: null,
      removed: null,
      binary: false,
      flag: null,
    }));
    return {
      summary: `${plural(rows.length, 'file', 'files')} · ${BUILD_MAIN_TEXTS.notChecked}`,
      matches: null,
      rows,
    };
  }
  const counted = new Map(
    lineCounts
      .filter((count) => !isFeatureDoc(count.path, feature))
      .map((count) => [count.path, count] as const),
  );
  const rows: FileRow[] = listed.map((path) => {
    const count = counted.get(path);
    if (count === undefined) {
      return { path, added: null, removed: null, binary: false, flag: BUILD_MAIN_TEXTS.notInGit };
    }
    return {
      path,
      added: count.binary ? null : count.added,
      removed: count.binary ? null : count.removed,
      binary: count.binary,
      flag: null,
    };
  });
  for (const [path, count] of counted) {
    if (listed.includes(path)) continue;
    rows.push({
      path,
      added: count.binary ? null : count.added,
      removed: count.binary ? null : count.removed,
      binary: count.binary,
      flag: BUILD_MAIN_TEXTS.notInChangesMd,
    });
  }
  const added = rows.reduce((total, row) => total + (row.added ?? 0), 0);
  const removed = rows.reduce((total, row) => total + (row.removed ?? 0), 0);
  const matches = rows.every((row) => row.flag === null);
  return {
    summary: `${plural(rows.length, 'file', 'files')} · +${added} ${MINUS}${removed} · ${
      matches ? BUILD_MAIN_TEXTS.matches : BUILD_MAIN_TEXTS.differs
    }`,
    matches,
    rows,
  };
}

/** The page's main column, derived from the ledger, changes.md and the git line counts (G8). */
export function buildMainOf(input: BuildMainInput): BuildMain {
  const ledger = parseLedger(input.ledgerText);
  const tightening = input.tightening ?? NO_TIGHTENING;
  return {
    rounds: roundsOf(ledger),
    agents: agentsOf(ledger, tightening, input.offline),
    issues: issuesOf(ledger),
    files: filesOf(input.changesText, input.feature, input.lineCounts),
  };
}
