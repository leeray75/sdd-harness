// The sdd document layer, shared part (p3-spec-docs, D35): the plugin's four document templates
// (v0.18.0) with a fill function, the docs/specs layout and path helpers, and the parsers for
// PLAN.md, SPECS.md, tasks.md and build-ledger.md. Shared code, so it imports only from src/shared/
// and no Node, Electron or DOM API. Every parser takes the file text, or null when the file is
// absent, and returns a result with a list of problems. None of them throws.
// docs/workflow-engine.md ("Document layer") is the reference for this module.

import type { CriterionResult } from './build-reports';
import { FEATURE_SLUG_PATTERN, MAX_FEATURE_LENGTH } from './human-actions';

// ---------------------------------------------------------------------------------------------
// Templates
// ---------------------------------------------------------------------------------------------

// The four templates of the sdd plugin (v0.18.0), verbatim. The copies they are checked against
// are in tests/fixtures/sdd-plugin/templates/ (see its README). Do not edit the text here.
export const TEMPLATES = {
  plan: `# Plan: <Feature name>

Ticket: <STORY-ID> (<story title>)
Status: draft
Date: <YYYY-MM-DD>

## Objective

<What the story asks for and why, in two to four sentences, in your own words.>

## Scope

- **In:** <what this work covers>
- **Out:** <what it deliberately does not cover>

## Decisions

<One row per question the user answered. Record the choice AND the options not taken.>

| Question | Decision | Alternatives considered |
| --- | --- | --- |
| <e.g. Base branch> | <choice> | <others> |

## Approach

<How the work will be done: components touched, order of work, notable constraints.
Name files and modules you verified exist.>

## Verified assumptions

<Each load-bearing assumption with the evidence that checked it (path:line, command
output). Anything you could not verify belongs in Decisions (ask) or Open questions.>

| Assumption | Evidence |
| --- | --- |
| <assumption> | <path:line or command output> |

## Risks

- <risk, and what would reveal it early>

## Open questions

<Only non-blocking questions the user explicitly deferred. Empty if none.>
`,
  specs: `---
status: draft
ticket:
---

# <Feature name>

## Problem

<What is wrong or missing today, and for whom. Two to four sentences.>

## Goals

- **G1:** <A concrete outcome the work must deliver.>

## Non-goals

- <Something a reader might expect but this work will not do.>

## Acceptance criteria

- **AC1:** <An observable, testable statement of done.>

## Open questions

- <Anything undecided. Leave empty if none.>
`,
  tasks: `# Tasks: <feature>

Work in order. After each task, run its check, then tick the box.

- [ ] **T1 — <Short title>.** <What to do.> **Check:** <One-line command or observation that proves it.>
- [ ] **T2 — <Short title>.** <What to do.> **Check:** <One-line check.>
`,
  subtask: `# <Child ticket title: the feature, in one line>

**Parent:** <parent ticket id, or "none: no parent chosen">
**Spec:** docs/specs/<feature>/SPECS.md
**Repo and base branch:** <repo, base branch>, feature branch <feature branch>

## Context

<Two to four sentences: the problem and the goal, taken from the approved spec's Problem and
Goals sections. Do not add scope the spec does not contain.>

## Required work

<The tasks from tasks.md, in order, one line each: "T1 <title>", "T2 <title>", and so on.
Copy the wording; do not reword it.>

## Acceptance criteria

<Copy the spec's acceptance criteria as written, one per line, with their AC ids.>

## Out of scope

<Copy the spec's Non-goals.>

## Links

- Plan: docs/specs/<feature>/PLAN.md
- Spec and tasks: docs/specs/<feature>/SPECS.md, docs/specs/<feature>/tasks.md
`,
} as const;

/** The kinds of template: the names of TEMPLATES. */
export type TemplateKind = keyof typeof TEMPLATES;

/** The fields the fill function takes. `feature` is required; the others are optional. */
export interface FillFields {
  /** The feature slug (required). Fills `<feature>`, and `<Feature name>` when no title is given. */
  feature: string;
  /** Fills `<Feature name>`; defaults to `feature`. */
  title?: string;
  /** Fills `<STORY-ID>`. */
  ticket?: string;
  /** Fills `<story title>`. */
  storyTitle?: string;
  /** Fills `<YYYY-MM-DD>`. */
  date?: string;
}

export type FillResult = { ok: true; text: string } | { ok: false; reason: string };

// The five placeholders the harness knows. Every other `<...>` is guidance for the writer.
const PLACEHOLDER = /<Feature name>|<feature>|<STORY-ID>|<story title>|<YYYY-MM-DD>/g;

/**
 * Fills a template. Each of the five known placeholders is replaced everywhere it appears, in one
 * pass, so a value that itself contains a placeholder is not replaced again. An optional field
 * that is missing, or an empty string, leaves its placeholder in the text (`<Feature name>` falls
 * back to the feature). A feature slug that fails validation gives an error result; nothing is
 * thrown.
 */
export function fillTemplate(kind: unknown, fields: FillFields): FillResult {
  if (typeof kind !== 'string' || !Object.hasOwn(TEMPLATES, kind)) {
    return { ok: false, reason: 'unknown template kind' };
  }
  if (typeof fields !== 'object' || fields === null) {
    return { ok: false, reason: 'the fields must be an object' };
  }
  if (!isFeatureSlug(fields.feature)) {
    return { ok: false, reason: 'the feature is not a valid slug' };
  }
  const optional = [fields.title, fields.ticket, fields.storyTitle, fields.date];
  if (optional.some((value) => value !== undefined && typeof value !== 'string')) {
    return { ok: false, reason: 'the optional fields must be strings' };
  }
  const values = new Map<string, string>([
    ['<feature>', fields.feature],
    ['<Feature name>', fields.title || fields.feature],
  ]);
  if (fields.ticket) values.set('<STORY-ID>', fields.ticket);
  if (fields.storyTitle) values.set('<story title>', fields.storyTitle);
  if (fields.date) values.set('<YYYY-MM-DD>', fields.date);
  const text = TEMPLATES[kind as TemplateKind].replace(
    PLACEHOLDER,
    (match) => values.get(match) ?? match,
  );
  return { ok: true, text };
}

// ---------------------------------------------------------------------------------------------
// Layout and paths
// ---------------------------------------------------------------------------------------------

/** The folder of feature folders, relative to the project root. */
export const SPECS_DIR = 'docs/specs';

/** The file names a feature folder can hold, as the plugin and the harness write them. */
export const SPEC_FILES = [
  'PLAN.md',
  'SPECS.md',
  'tasks.md',
  'SUBTASK.md',
  'build-ledger.md',
  'changes.md',
  'SUMMARY.md',
] as const;

export type SpecFileName = (typeof SPEC_FILES)[number];

/** True when `value` is a feature slug: a string of at most MAX_FEATURE_LENGTH matching the pattern. */
export function isFeatureSlug(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length <= MAX_FEATURE_LENGTH &&
    FEATURE_SLUG_PATTERN.test(value)
  );
}

/**
 * The path of one known file of one feature, as `docs/specs/<feature>/<file>` (POSIX form, relative
 * to the project root). Null for a feature that is not a valid slug, a file name that is not in
 * SPEC_FILES (so no traversal, separators or absolute paths), or a value that is not a string.
 */
export function specFilePath(feature: unknown, file: unknown): string | null {
  if (!isFeatureSlug(feature)) return null;
  if (typeof file !== 'string' || !(SPEC_FILES as readonly string[]).includes(file)) return null;
  return `${SPECS_DIR}/${feature}/${file}`;
}

// ---------------------------------------------------------------------------------------------
// Parsers
// ---------------------------------------------------------------------------------------------

/** The build's step as the ledger's `phase:` line names it; '' when absent or empty. */
export type Phase = 'implementing' | 'reviewing' | '';

export interface PlanFile {
  present: boolean;
  /** The first `Status:` value, '' when absent. */
  status: string;
  problems: string[];
}

export interface SpecsFile {
  present: boolean;
  /** The frontmatter `status`, '' when absent. */
  status: string;
  /** The frontmatter `ticket`, '' when empty or absent. */
  ticket: string;
  problems: string[];
}

export interface TasksFile {
  present: boolean;
  /** Checked boxes (`- [x]`), counted the way the plugin counts them. */
  checked: number;
  /** Open boxes (`- [ ]`). */
  open: number;
  problems: string[];
}

/** Who paused a build: the person (`you`) or a spec problem; '' when the build is not paused (D59). */
export type PausedBy = 'you' | 'spec problem' | '';

/** A review round heading of the ledger: `## Revision <r>, round <n> (<verdict>)`. */
export interface LedgerRoundRef {
  revision: number;
  round: number;
  verdict: 'PASS' | 'ISSUES';
}

/**
 * One row of a review's findings table. The Problem column is the table's last column; a ledger
 * written before it has no such column, so `problem` is null there (p7-rounds-agents-issues).
 */
export interface LedgerFindingRow {
  finding: string;
  severity: string;
  location: string;
  /** The writer's decision word, or '' while the row says not analysed. */
  decision: string;
  reasoning: string;
  action: string;
  /** The finding's problem text; null in a ledger without the Problem column. */
  problem: string | null;
}

/** One review section of the ledger: a round, or a user-requested change round. */
export interface LedgerReviewSection {
  kind: 'round' | 'change';
  /** The revision the section belongs to; a change round takes the revision of the heading above it. */
  revision: number;
  /** The round number of a round; null for a change round. */
  round: number | null;
  /** The U number of a change round; null for a round. */
  change: number | null;
  verdict: 'PASS' | 'ISSUES';
  /** The ids on the `Failing criteria:` line; null when the ledger has no such line (an old ledger). */
  failing: string[] | null;
  findings: LedgerFindingRow[];
}

export interface LedgerFile {
  present: boolean;
  /** The `state:` word, '' when absent. */
  state: string;
  /** The `revision:` number, null when absent or not a number. */
  revision: number | null;
  /** True only for `resume on approve: yes`. */
  resumeOnApprove: boolean;
  /** The `current round:` number, null when absent or not a number. */
  currentRound: number | null;
  /** The `of <m>` after the current round, the round limit; null when absent or not a number. */
  limit: number | null;
  phase: Phase;
  /** The `paused by:` value; '' when absent, `none`, or malformed (a malformed one is a problem). */
  pausedBy: PausedBy;
  /** One item per `## Revision <r>, round <n> (<verdict>)` heading, in the ledger's order. */
  rounds: LedgerRoundRef[];
  /** The `Outcome:` line, when the ledger has one; null otherwise. */
  outcome: 'Clean' | 'Open issues remain' | 'Stopped by the user' | null;
  /** The models of the header's `Writer:` (or the plugin's `Implementor:`) and `Reviewer:` values; '' when absent. */
  models: { writer: string; reviewer: string };
  /** Every review section (round and change round), in the ledger's order, with its findings (p7-rounds-agents-issues). */
  reviews: LedgerReviewSection[];
  problems: string[];
}

// The byte order mark some editors write at the start of a file, as a character code.
const BOM = String.fromCharCode(0xfeff);

// Each parser reads the text with the byte order mark dropped and CRLF turned into LF, so the same
// rules hold for a Windows checkout.
function plain(text: string): string {
  const withoutBom = text.startsWith(BOM) ? text.slice(BOM.length) : text;
  return withoutBom.replace(/\r\n/g, '\n');
}

function firstValue(text: string, pattern: RegExp): string | null {
  const match = pattern.exec(text);
  return match ? (match[1] ?? '') : null;
}

/** The leading number of a value (`1`, or `1 of 3` gives 1), or null when it does not start with one. */
function leadingNumber(value: string): number | null {
  const match = /^\d+/.exec(value.trim());
  return match ? Number(match[0]) : null;
}

// numberLine: the number on a `label:` line of the ledger, or null. A line that does not start
// with a number is a problem.
function numberLine(body: string, label: string, problems: string[]): number | null {
  const value = firstValue(body, new RegExp(`^${label}:[ \\t]*(.*)$`, 'm'));
  if (value === null) return null;
  const number = leadingNumber(value);
  if (number === null) problems.push(`the ${label} is not a number`);
  return number;
}

/** Parses PLAN.md: the first `Status:` line. */
export function parsePlan(text: string | null): PlanFile {
  if (typeof text !== 'string') return { present: false, status: '', problems: [] };
  const status = firstValue(plain(text), /^Status:[ \t]*(.*?)[ \t]*$/m);
  if (status === null) return { present: true, status: '', problems: ['no Status line'] };
  return {
    present: true,
    status,
    problems: status === '' ? ['the Status line is empty'] : [],
  };
}

/**
 * PLAN.md's text with its first `Status:` line set to `status` (D58, Approve plan). Only that line's value changes: the
 * rest of the text, its line ending and a byte order mark are kept as they were. The line is found as parsePlan finds
 * it. Returns null when there is no Status line.
 */
export function setPlanStatus(text: string, status: string): string | null {
  const start = text.startsWith(BOM) ? BOM.length : 0;
  const body = text.slice(start);
  const match = /^(Status:[ \t]*)(.*?)([ \t]*)$/m.exec(body);
  if (match === null) return null;
  const at = match.index;
  // The label's own spacing is kept; a bare `Status:` gets one space before the value.
  const gap = (match[1] ?? '').slice('Status:'.length) || ' ';
  const line = `Status:${gap}${status}${match[3] ?? ''}`;
  return `${text.slice(0, start)}${body.slice(0, at)}${line}${body.slice(at + match[0].length)}`;
}

/** Parses SPECS.md: the `status` and `ticket` lines of the frontmatter, between two `---` lines. */
export function parseSpecs(text: string | null): SpecsFile {
  if (typeof text !== 'string') return { present: false, status: '', ticket: '', problems: [] };
  const body = plain(text);
  if (!/^---[ \t]*(\n|$)/.test(body)) {
    return { present: true, status: '', ticket: '', problems: ['no frontmatter'] };
  }
  const rest = body.replace(/^---[ \t]*(\n|$)/, '');
  const end = rest.search(/^---[ \t]*$/m);
  if (end < 0) {
    return { present: true, status: '', ticket: '', problems: ['unterminated frontmatter'] };
  }
  const front = rest.slice(0, end);
  const status = firstValue(front, /^status:[ \t]*(.*?)[ \t]*$/m);
  const ticket = firstValue(front, /^ticket:[ \t]*(.*?)[ \t]*$/m) ?? '';
  if (status === null) {
    return { present: true, status: '', ticket, problems: ['no status in the frontmatter'] };
  }
  return {
    present: true,
    status,
    ticket,
    problems: status === '' ? ['the frontmatter status is empty'] : [],
  };
}

/** Parses tasks.md: checked and open checkbox lines, counted as the plugin counts them. */
export function parseTasks(text: string | null): TasksFile {
  if (typeof text !== 'string') return { present: false, checked: 0, open: 0, problems: [] };
  const body = plain(text);
  const checked = (body.match(/^[ \t]*- \[[xX]\]/gm) ?? []).length;
  const open = (body.match(/^[ \t]*- \[ \]/gm) ?? []).length;
  return {
    present: true,
    checked,
    open,
    problems: checked + open === 0 ? ['no checkbox lines'] : [],
  };
}

/** The cells of a table row, with `\|` read as a pipe, or null when the line is not a row. */
function ledgerCellsOf(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return null;
  return trimmed
    .replace(/^\|/, '')
    .replace(/(?<!\\)\|$/, '')
    .split(/(?<!\\)\|/)
    .map((cell) => cell.trim().replace(/\\\|/g, '|'));
}

/** The ids on a review section's `Failing criteria:` line; null when the section has no such line. */
function failingOf(lines: string[]): string[] | null {
  const line = lines
    .map((text) => text.trim())
    .find((text) => text.startsWith('Failing criteria:'));
  if (line === undefined) return null;
  const value = line.replace(/^Failing criteria:[ \t]*/, '');
  if (value === '' || value === 'none') return [];
  return value
    .split(',')
    .map((id) => id.trim())
    .filter((id) => id !== '');
}

/**
 * The rows of a review section's findings table. The header names the columns, so the Problem
 * column is read where it is and a ledger without it gives null problems. A row with no finding id is skipped.
 */
function findingRowsOf(lines: string[]): LedgerFindingRow[] {
  const rows: LedgerFindingRow[] = [];
  let columns: string[] | null = null;
  for (const text of lines) {
    const cells = ledgerCellsOf(text);
    if (cells === null) continue;
    if (columns === null) {
      if (cells[0] === 'Finding') columns = cells;
      continue;
    }
    if (cells.every((cell) => /^:?-+:?$/.test(cell))) continue;
    const at = (name: string): string => cells[columns?.indexOf(name) ?? -1] ?? '';
    const finding = at('Finding');
    if (finding === '') continue;
    const decision = at('Implementor decision');
    rows.push({
      finding,
      severity: at('Severity'),
      location: at('Location'),
      decision: decision === 'not analysed' ? '' : decision,
      reasoning: at('Reasoning'),
      action: at('Action'),
      problem: columns.includes('Problem') ? at('Problem') : null,
    });
  }
  return rows;
}

/** The models on the ledger header's `Writer:` (or `Implementor:`) line, with its `Reviewer:` value after it. */
function modelsOf(body: string): { writer: string; reviewer: string } {
  const value = firstValue(body, /^(?:Writer|Implementor):[ \t]*(.*)$/m) ?? '';
  // The writer's value may be empty, so the Reviewer label may come first on the line.
  const split = /^(.*?)\s*Reviewer:\s*(.*)$/.exec(value);
  if (split === null) return { writer: value.trim(), reviewer: '' };
  return { writer: (split[1] ?? '').trim(), reviewer: (split[2] ?? '').trim() };
}

/** Every review section of the ledger (a round or a change round), with the revision it belongs to. */
function reviewsOf(body: string): LedgerReviewSection[] {
  const reviews: LedgerReviewSection[] = [];
  let revision = 0;
  let head = '';
  let lines: string[] = [];
  const flush = (): void => {
    const round = /^## Revision (\d+), round (\d+) \((PASS|ISSUES)\)\s*$/.exec(head);
    const change = /^## User-requested change round U(\d+) \((PASS|ISSUES)\)\s*$/.exec(head);
    if (round) {
      revision = Number(round[1]);
      reviews.push({
        kind: 'round',
        revision,
        round: Number(round[2]),
        change: null,
        verdict: round[3] === 'PASS' ? 'PASS' : 'ISSUES',
        failing: failingOf(lines),
        findings: findingRowsOf(lines),
      });
    } else if (change) {
      reviews.push({
        kind: 'change',
        revision,
        round: null,
        change: Number(change[1]),
        verdict: change[2] === 'PASS' ? 'PASS' : 'ISSUES',
        failing: failingOf(lines),
        findings: findingRowsOf(lines),
      });
    } else {
      const implementation = /^## Implementation, revision (\d+) \(Mode \d+\)\s*$/.exec(head);
      if (implementation) revision = Number(implementation[1]);
    }
  };
  for (const text of body.split('\n')) {
    if (text.startsWith('## ')) {
      flush();
      head = text.trim();
      lines = [];
    } else {
      lines.push(text);
    }
  }
  flush();
  return reviews;
}

/**
 * Parses build-ledger.md: `state:`, `revision:`, `resume on approve:` (yes or no), `current round:`
 * (with its `of <m>` limit), `phase:` (implementing, reviewing or empty), `paused by:` (you, spec
 * problem or none), the `## Revision <r>, round <n> (<verdict>)` headings and an `Outcome:` line
 * when there is one. A value that is present but malformed is reported in `problems` and read as
 * absent.
 */
export function parseLedger(text: string | null): LedgerFile {
  if (typeof text !== 'string') {
    return {
      present: false,
      state: '',
      revision: null,
      resumeOnApprove: false,
      currentRound: null,
      limit: null,
      phase: '',
      pausedBy: '',
      rounds: [],
      outcome: null,
      models: { writer: '', reviewer: '' },
      reviews: [],
      problems: [],
    };
  }
  const body = plain(text);
  const problems: string[] = [];

  const stateMatch = /^state:[ \t]*([a-z-]*)/m.exec(body);
  if (!stateMatch) problems.push('no state line');
  else if ((stateMatch[1] ?? '') === '') problems.push('the state line is empty');
  const state = stateMatch?.[1] ?? '';

  const revision = numberLine(body, 'revision', problems);
  const currentRound = numberLine(body, 'current round', problems);

  let resumeOnApprove = false;
  const resume = firstValue(body, /^resume on approve:[ \t]*(.*)$/m);
  if (resume !== null) {
    const word = (resume.trim().split(/\s/)[0] ?? '').toLowerCase();
    if (word === 'yes') resumeOnApprove = true;
    else if (word !== 'no') problems.push('resume on approve is not yes or no');
  }

  let phase: Phase = '';
  const phaseWord = firstValue(body, /^phase:[ \t]*([a-z]*)/m) ?? '';
  if (phaseWord === 'implementing' || phaseWord === 'reviewing') phase = phaseWord;
  else if (phaseWord !== '') problems.push('the phase is not implementing or reviewing');

  // The limit is the number after `of` on the current round line ("2 of 3, in revision 1").
  let limit: number | null = null;
  const roundValue = firstValue(body, /^current round:[ \t]*(.*)$/m);
  const ofValue = roundValue === null ? null : /\bof[ \t]+([^\s,]+)/.exec(roundValue);
  if (ofValue) {
    const number = /^\d+$/.test(ofValue[1] ?? '') ? Number(ofValue[1]) : null;
    if (number === null) problems.push('the round limit is not a number');
    limit = number;
  }

  let pausedBy: PausedBy = '';
  const pausedValue = firstValue(body, /^paused by:[ \t]*(.*?)[ \t]*$/m);
  if (pausedValue === 'you' || pausedValue === 'spec problem') pausedBy = pausedValue;
  else if (pausedValue !== null && pausedValue !== '' && pausedValue !== 'none') {
    problems.push('paused by is not you, spec problem or none');
  }

  const rounds: LedgerRoundRef[] = [];
  for (const match of body.matchAll(/^## Revision (\d+), round (\d+) \((PASS|ISSUES)\)[ \t]*$/gm)) {
    rounds.push({
      revision: Number(match[1]),
      round: Number(match[2]),
      verdict: match[3] === 'PASS' ? 'PASS' : 'ISSUES',
    });
  }

  let outcome: LedgerFile['outcome'] = null;
  const outcomeValue = firstValue(body, /^Outcome:[ \t]*(.*?)[ \t]*$/m);
  if (outcomeValue === 'Clean' || outcomeValue === 'Open issues remain') outcome = outcomeValue;
  else if (outcomeValue === 'Stopped by the user') outcome = outcomeValue;
  else if (outcomeValue !== null) problems.push('the outcome is not one of the three outcomes');

  return {
    present: true,
    state,
    revision,
    resumeOnApprove,
    currentRound,
    limit,
    phase,
    pausedBy,
    rounds,
    outcome,
    models: modelsOf(body),
    reviews: reviewsOf(body),
    problems,
  };
}

/** What SUMMARY.md says about a finished build (p6-review-and-ship, Design §3). Null or '' where the text has none. */
export interface SummaryFile {
  /** The `Outcome:` value as written, '' when absent. */
  outcome: string;
  /** The number in `Review rounds:`, null when absent. */
  reviewRounds: number | null;
  /** The `Findings: <a> fixed of <b>` line, null when absent. */
  findings: { fixed: number; total: number } | null;
  /** The rows of the Acceptance criteria table; null when the section says not reported or is missing. */
  criteria: CriterionResult[] | null;
  /** The rows of the Files changed table as written; null when the section says not recorded or is missing. */
  files: string[] | null;
  /** The first line under `## Git state`, '' when absent. */
  gitState: string;
  /** True when the Git state line holds `approved; committed and pushed` (the ship step's mark). */
  approved: boolean;
  /** The bullets of `## Needs a runtime check`, without `none`. */
  runtimeChecks: string[];
  /** The bullets of `## Open issues`, without `none`. */
  openIssues: string[];
}

/** The text under a `## <heading>` line, up to the next `## ` line; null when there is no such heading. */
function summarySection(body: string, heading: string): string[] | null {
  const lines = body.split('\n');
  const at = lines.findIndex((line) => line.trim() === `## ${heading}`);
  if (at === -1) return null;
  const rest = lines.slice(at + 1);
  const end = rest.findIndex((line) => /^## /.test(line));
  return end === -1 ? rest : rest.slice(0, end);
}

/** The non-blank lines of a section, trimmed. */
function contentLines(section: string[] | null): string[] {
  return (section ?? []).map((line) => line.trim()).filter((line) => line !== '');
}

/** The bullets of a section, without the bullet marks, leaving out `none`. */
function bulletsOf(section: string[] | null): string[] {
  return (section ?? [])
    .map((line) => /^\s*-\s+(.*)$/.exec(line)?.[1]?.trim() ?? '')
    .filter((text) => text !== '' && text.toLowerCase() !== 'none');
}

/** The cells of a table row, or null when the line is not a row. */
function summaryCells(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|')) return null;
  const inner = trimmed.replace(/^\|/, '').replace(/(?<!\\)\|$/, '');
  return inner.split(/(?<!\\)\|/).map((cell) => cell.trim().replace(/\\\|/g, '|'));
}

/**
 * Parses SUMMARY.md (p6-review-and-ship, Design §3): the outcome, the review rounds, the findings
 * line, the criteria and files tables, the Git state line, and the runtime checks and open issues.
 * A null or empty text gives every field empty or null. It never throws.
 */
export function parseSummary(text: string | null): SummaryFile {
  const empty: SummaryFile = {
    outcome: '',
    reviewRounds: null,
    findings: null,
    criteria: null,
    files: null,
    gitState: '',
    approved: false,
    runtimeChecks: [],
    openIssues: [],
  };
  try {
    if (typeof text !== 'string') return empty;
    const body = plain(text);
    const outcome = firstValue(body, /^Outcome:[ \t]*(.*?)[ \t]*$/m) ?? '';
    const roundsValue = firstValue(body, /^Review rounds:[ \t]*(\d+)/m);
    const findingsMatch = /^Findings:[ \t]*(\d+) fixed of (\d+)[ \t]*$/m.exec(body);

    const criteriaSection = summarySection(body, 'Acceptance criteria');
    const criteriaText = contentLines(criteriaSection);
    let criteria: CriterionResult[] | null = null;
    if (criteriaSection !== null && criteriaText[0] !== 'not reported') {
      criteria = [];
      for (const line of criteriaSection) {
        const cells = summaryCells(line);
        if (cells === null || cells.length < 3) continue;
        const id = cells[0] ?? '';
        const result = (cells[1] ?? '').toLowerCase();
        if (!/^AC\d+$/.test(id) || (result !== 'pass' && result !== 'fail')) continue;
        criteria.push({ id, result, evidence: cells[2] ?? '' });
      }
    }

    const filesSection = summarySection(body, 'Files changed');
    let files: string[] | null = null;
    if (filesSection !== null && contentLines(filesSection)[0] !== 'not recorded') {
      files = [];
      for (const line of filesSection) {
        const cells = summaryCells(line);
        if (cells === null || cells[0] === 'File' || cells.every((cell) => /^:?-+:?$/.test(cell))) {
          continue;
        }
        files.push(line.trim());
      }
    }

    const gitState = contentLines(summarySection(body, 'Git state'))[0] ?? '';
    return {
      outcome,
      reviewRounds: roundsValue === null ? null : Number(roundsValue),
      findings: findingsMatch
        ? { fixed: Number(findingsMatch[1]), total: Number(findingsMatch[2]) }
        : null,
      criteria,
      files,
      gitState,
      approved: gitState.includes('approved; committed and pushed'),
      runtimeChecks: bulletsOf(summarySection(body, 'Needs a runtime check')),
      openIssues: bulletsOf(summarySection(body, 'Open issues')),
    };
  } catch {
    return empty;
  }
}
