// The build documents of the build loop (p3-build-loop, D37): the text of build-ledger.md and
// SUMMARY.md, in the formats that parseLedger (spec-docs.ts) and detectFolder (spec-detect.ts)
// read, and that the sdd plugin uses. Pure, shared code: it imports only types from ./build-reports
// and no Node, Electron or DOM API. Main writes the text with writeAtomic (spec-lock.ts).
//
// Free text is flattened to one line, and table cells escape their pipes. So no value can start a
// line that the ledger reads as a label.

import type {
  CriterionResult,
  FindingRow,
  ImplementationReport,
  ReviewFinding,
} from './build-reports';
import type { PausedBy } from './spec-docs';

/** The turn caps the job runner gives each job; the ledger header states them. */
export const TURN_CAPS = { writer: 40, reviewer: 20, planner: 16 } as const;

/** The ledger's `state:` word. */
export type LedgerWord = 'running' | 'paused-for-revision' | 'done';

/** How a finished build ended, as SUMMARY.md's Outcome line names it. */
export type Outcome = 'Clean' | 'Open issues remain' | 'Stopped by the user';

/** One reviewer review, with the writer's decisions on its findings once they are analysed. */
export interface LedgerReview {
  verdict: 'PASS' | 'ISSUES';
  findings: ReviewFinding[];
  /** The writer's decisions on these findings; empty until the writer has analysed them. */
  decisions: FindingRow[];
  /** The reviewer's Acceptance criteria table for this review; empty when it has none. */
  criteria: CriterionResult[];
  runtimeNotes: string[];
}

/** One section of the ledger, in the order the build made them. */
export type LedgerEntry =
  | { kind: 'implementation'; revision: number; mode: 1 | 3; report: ImplementationReport | null }
  | { kind: 'round'; revision: number; round: number; review: LedgerReview }
  | { kind: 'change'; u: number; items: string[]; review: LedgerReview };

/** A spec problem that paused the build, and how the person settled it ('' while open). */
export interface SpecProblem {
  revision: number;
  /** The step that raised it, such as "writer, Mode 1" or "reviewer, round 2". */
  step: string;
  problem: string;
  resolution: string;
  /** The spec's words that conflict ('' when not known). D63. */
  specText: string;
  /** The rule, file or text the spec conflicts with ('' when not known). D63. */
  source: string;
  /** A suggested fix, or the candidate resolutions ('' when not known). D63. */
  suggestion: string;
}

/** The three texts of a spec problem record (D63); each is '' when it is not known. */
export interface SpecProblemFields {
  specText: string;
  source: string;
  suggestion: string;
}

export const NO_SPEC_PROBLEM_FIELDS: SpecProblemFields = {
  specText: '',
  source: '',
  suggestion: '',
};

/** The writer's first quoted text: `"…"` or `'…'`. */
const QUOTED = /"([^"]+)"|'([^']+)'/;
/** The text after `conflicts with`, to a colon before a quote, a full stop or semicolon, or the end. */
const CONFLICTS = /conflicts with\s+(.+?)(?=\s*:\s*["']|\s*[.;](?:\s|$)|\s*$)/i;
/** The candidate resolutions, when the line lists them after a label. */
const CANDIDATES =
  /(?:candidate resolutions?|candidates?|resolutions?|suggested fix|suggestion)\s*[:-]\s*(.+)$/i;

/**
 * Reads a writer's NEEDS-SPEC-CHANGE text tolerantly (D63): the first quoted text is the spec text, the text after
 * `conflicts with` is the source, and the candidate resolutions are the text after a label such as "Candidates:". A
 * text with none of these gives '' for each field.
 */
export function specProblemFieldsOf(text: string): SpecProblemFields {
  const quoted = QUOTED.exec(text);
  const conflicts = CONFLICTS.exec(text);
  const candidates = CANDIDATES.exec(text);
  return {
    specText: quoted ? (quoted[1] ?? quoted[2] ?? '').trim() : '',
    source: conflicts ? (conflicts[1] ?? '').replace(/^["']|["']$/g, '').trim() : '',
    suggestion: candidates ? (candidates[1] ?? '').trim() : '',
  };
}

/** Everything the two documents show about one feature's build. */
export interface BuildState {
  feature: string;
  ticket: string;
  /** The date of the summary, as YYYY-MM-DD. */
  date: string;
  state: LedgerWord;
  /** The outcome of a finished build; null while it runs. Used by SUMMARY.md only. */
  outcome: Outcome | null;
  revision: number;
  resumeOnApprove: boolean;
  round: number;
  limit: number;
  phase: 'implementing' | 'reviewing' | '';
  /** Who paused the build (D59): '' when it is not paused. Written as `paused by: none` when ''. */
  pausedBy: PausedBy;
  models: { writer: string; reviewer: string };
  entries: LedgerEntry[];
  specProblems: SpecProblem[];
  /** Findings the next step still has to address, carried from a paused step. */
  carried: ReviewFinding[];
  /** The open issues the summary lists: the last review's findings, or the reason the build ended. */
  openIssues: string[];
}

/** Flattens free text to one trimmed line. */
function line(text: string): string {
  return text.replace(/\s*[\r\n]+\s*/g, ' ').trim();
}

/** A table cell: one line, with pipes escaped. */
function cell(text: string): string {
  return line(text).replace(/\|/g, '\\|');
}

function taskList(ids: string[]): string {
  return ids.length === 0 ? 'none' : ids.map(line).join(', ');
}

function implementationSection(entry: Extract<LedgerEntry, { kind: 'implementation' }>): string[] {
  const head = `## Implementation, revision ${entry.revision} (Mode ${entry.mode})`;
  const report = entry.report;
  if (report === null) {
    return [head, '', 'The report could not be read.'];
  }
  return [
    head,
    '',
    `- Tasks completed: ${taskList(report.completed)}`,
    `- Tasks not completed: ${taskList(report.notCompleted)}`,
    `- Deviations or concerns: ${line(report.concerns) || 'none'}`,
    ...report.specProblems.map((problem) => `- Spec problem: "${line(problem)}"`),
  ];
}

/**
 * A review section: its heading, the `Failing criteria:` line (p7-rounds-agents-issues), then the findings table with the
 * writer's decisions and the finding's problem text. The Problem column is the table's last column, so a reader of the
 * older six-column table still finds the cells it reads by position.
 */
function reviewSection(head: string, review: LedgerReview, itemLines: string[]): string[] {
  const out = [head, '', ...itemLines];
  if (itemLines.length > 0) {
    out.push('');
  }
  const failing = review.criteria.filter((row) => row.result === 'fail').map((row) => cell(row.id));
  out.push(`Failing criteria: ${failing.length === 0 ? 'none' : failing.join(', ')}`, '');
  if (review.findings.length === 0) {
    out.push('No findings.');
    return out;
  }
  out.push(
    '| Finding | Severity | Location | Implementor decision | Reasoning | Action | Problem |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  );
  for (const finding of review.findings) {
    const decision = review.decisions.find((row) => row.finding === finding.id);
    out.push(
      `| ${cell(finding.id)} | ${cell(finding.severity)} | ${cell(finding.location)} | ` +
        `${decision ? cell(decision.decision) : 'not analysed'} | ` +
        `${decision ? cell(decision.reasoning) : ''} | ${decision ? cell(decision.action) : ''} | ` +
        `${cell(finding.problem)} |`,
    );
  }
  return out;
}

function entrySection(entry: LedgerEntry): string[] {
  if (entry.kind === 'implementation') {
    return implementationSection(entry);
  }
  if (entry.kind === 'round') {
    return reviewSection(
      `## Revision ${entry.revision}, round ${entry.round} (${entry.review.verdict})`,
      entry.review,
      [],
    );
  }
  const items = entry.items.map((item, index) => `- U${entry.u}-${index + 1}: ${line(item)}`);
  return reviewSection(
    `## User-requested change round U${entry.u} (${entry.review.verdict})`,
    entry.review,
    items,
  );
}

/** The problem's line, then one indented sub-line per non-empty field (D63). */
function specProblemLines(problem: SpecProblem): string[] {
  const resolution = problem.resolution === '' ? '' : ` (${line(problem.resolution)})`;
  const head = `- revision ${problem.revision}, ${line(problem.step)}: "${line(problem.problem)}"${resolution}`;
  const subs: string[] = [];
  if (problem.specText !== '') subs.push(`  spec text: "${line(problem.specText)}"`);
  if (problem.source !== '') subs.push(`  conflicts with: "${line(problem.source)}"`);
  if (problem.suggestion !== '') subs.push(`  suggestion: "${line(problem.suggestion)}"`);
  return [head, ...subs];
}

function carriedLine(finding: ReviewFinding): string {
  return `- ${line(finding.id)} (${line(finding.severity)}, ${line(finding.location)}): ${line(finding.problem)}`;
}

/** build-ledger.md: the header lines the detector reads, then one section per step. */
export function renderLedger(state: BuildState): string {
  const out = [
    `# Build ledger: ${line(state.feature)}`,
    '',
    `state: ${state.state}`,
    `revision: ${state.revision}`,
    `resume on approve: ${state.resumeOnApprove ? 'yes' : 'no'}`,
    `current round: ${state.round} of ${state.limit}, in revision ${state.revision}`,
    `phase: ${state.phase}`,
    `paused by: ${state.pausedBy === '' ? 'none' : state.pausedBy}`,
    `Writer: ${line(state.models.writer)}    Reviewer: ${line(state.models.reviewer)}`,
    `Turn caps: writer ${TURN_CAPS.writer}, reviewer ${TURN_CAPS.reviewer}`,
  ];
  for (const entry of state.entries) {
    out.push('', ...entrySection(entry));
  }
  out.push('', '## Spec problems', '');
  out.push(
    ...(state.specProblems.length === 0 ? ['none'] : state.specProblems.flatMap(specProblemLines)),
  );
  out.push('', '## Carried findings', '');
  out.push(...(state.carried.length === 0 ? ['none'] : state.carried.map(carriedLine)));
  return `${out.join('\n')}\n`;
}

/** The changes.md table rows, copied as they are; null when there are none to copy. */
function changeRows(changesText: string | null): string[] | null {
  if (changesText === null) {
    return null;
  }
  const rows = changesText
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .filter((text) => text.trim().startsWith('|'))
    .map((text) => text.trim());
  return rows.length === 0 ? null : rows;
}

/** The short text of each entry, for the review ledger and the rejected findings. */
function reviewName(entry: Extract<LedgerEntry, { kind: 'round' | 'change' }>): string {
  return entry.kind === 'round'
    ? `revision ${entry.revision}, round ${entry.round}`
    : `user-requested change round U${entry.u}`;
}

/** The Acceptance criteria table of SUMMARY.md, or the line `not reported` when there is none. */
function criteriaLines(criteria: CriterionResult[] | null): string[] {
  if (criteria === null) {
    return ['not reported'];
  }
  return [
    '| AC | Result | Evidence |',
    '| --- | --- | --- |',
    ...criteria.map((row) => `| ${cell(row.id)} | ${cell(row.result)} | ${cell(row.evidence)} |`),
  ];
}

/** SUMMARY.md: the header lines, then the sections the plugin's summary has, in order. */
export function renderSummary(state: BuildState, changesText: string | null): string {
  const reviews = state.entries.filter(
    (entry): entry is Extract<LedgerEntry, { kind: 'round' | 'change' }> =>
      entry.kind !== 'implementation',
  );
  const roundCount = reviews.filter((entry) => entry.kind === 'round').length;
  const changeCount = reviews.length - roundCount;
  const outcome = state.outcome ?? 'Open issues remain';
  const built = state.entries.filter(
    (entry): entry is Extract<LedgerEntry, { kind: 'implementation' }> =>
      entry.kind === 'implementation',
  );
  const runtimeNotes = reviews.flatMap((entry) => entry.review.runtimeNotes);
  const rejected = reviews.flatMap((entry) =>
    entry.review.decisions
      .filter((row) => row.decision === 'REJECT')
      .map((row) => `- ${cell(row.finding)} (${reviewName(entry)}): ${line(row.reasoning)}`),
  );
  const rows = changeRows(changesText);
  const next =
    outcome === 'Clean'
      ? 'Approve the result to commit and push the branch, or request changes.'
      : outcome === 'Stopped by the user'
        ? 'Revise the spec, or start a new build.'
        : 'Review the open issues, then request changes or approve the result.';
  const listOrNone = (items: string[]): string[] => (items.length === 0 ? ['none'] : items);
  // The criteria of the last review that has a table, and the finding counts for the Findings line.
  const lastCriteria =
    [...reviews].reverse().find((entry) => entry.review.criteria.length > 0)?.review.criteria ??
    null;
  const found = reviews.reduce((total, entry) => total + entry.review.findings.length, 0);
  const fixed = reviews.reduce(
    (total, entry) =>
      total +
      entry.review.findings.filter((finding) =>
        entry.review.decisions.some(
          (row) => row.finding === finding.id && row.decision === 'ACCEPT',
        ),
      ).length,
    0,
  );

  const out = [
    `# Summary: ${line(state.feature)}`,
    '',
    `Ticket: ${line(state.ticket) || 'none'}`,
    `Date: ${line(state.date)}`,
    `Outcome: ${outcome}`,
    `Review rounds: ${roundCount}, change rounds: ${changeCount}`,
    `Findings: ${fixed} fixed of ${found}`,
    `Models: writer ${line(state.models.writer)}, reviewer ${line(state.models.reviewer)}`,
    '',
    '## What was built',
    '',
    ...listOrNone(
      built.map((entry) =>
        entry.report === null
          ? `- Revision ${entry.revision} (Mode ${entry.mode}): the report could not be read.`
          : `- Revision ${entry.revision} (Mode ${entry.mode}): completed ${taskList(entry.report.completed)}.`,
      ),
    ),
    '',
    '## Files changed',
    '',
    ...(rows ?? ['not recorded']),
    '',
    '## Acceptance criteria',
    '',
    ...criteriaLines(lastCriteria),
    '',
    '## Needs a runtime check',
    '',
    ...listOrNone(runtimeNotes.map((note) => `- ${line(note)}`)),
    '',
    '## Review ledger',
    '',
    ...listOrNone(
      reviews.map(
        (entry) =>
          `- ${reviewName(entry)}: ${entry.review.verdict}, ${entry.review.findings.length} finding(s).`,
      ),
    ),
    '',
    '## Spec revisions',
    '',
    ...listOrNone(state.specProblems.flatMap(specProblemLines)),
    '',
    '## Rejected findings',
    '',
    ...listOrNone(rejected),
    '',
    '## Open issues',
    '',
    ...listOrNone(state.openIssues.map((issue) => `- ${line(issue)}`)),
    '',
    '## Git state',
    '',
    'uncommitted; the app commits after the result is approved',
    '',
    '## Next steps',
    '',
    `- ${next}`,
  ];
  return `${out.join('\n')}\n`;
}
