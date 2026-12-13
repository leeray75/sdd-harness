// The Build activity log (p7-activity-log, D62): the record types of one build's tool calls, rule events and app events,
// the parser of a stored record, the line derivation (local time, actor, text, tone) and the four filters. Pure: no Node,
// Electron or DOM API. Every text is a fixed template over the record's own fields, so no internal state id or event id
// reaches a line, and a record holds only the fields named here (no argument value, file content or command output).

import { activitySwitchText, isModelName, isSwitchCause, type ModelSwitch } from './model-switch';

/** The build jobs that can act: a record of a tool call or a rule event names one of them. */
export type ActivityJob = 'writer' | 'reviewer';

/** The tools a record can name. `unknown` stands for a name that is not in the registry. */
export const ACTIVITY_TOOLS = [
  'read_file',
  'list_files',
  'search_text',
  'write_file',
  'edit_file',
  'run_command',
  'read_ticket',
  'unknown',
] as const;
export type ActivityTool = (typeof ACTIVITY_TOOLS)[number];

/** What a revert did to one protected path (D31). */
export const REVERT_ACTIONS = ['restored', 're-created', 'deleted'] as const;
export type RevertActivityAction = (typeof REVERT_ACTIONS)[number];

/** The most records one feature's log holds; the store trims to the newest of these (D62). */
export const MAX_ACTIVITY_RECORDS = 2000;

/** The longest target a record may hold, in characters: the sanitized target's cut plus its ellipsis (rule-event.ts). */
export const ACTIVITY_TARGET_MAX_CHARS = 201;

/** The longest reason a record may hold: the policy's fixed texts are all shorter. */
export const ACTIVITY_REASON_MAX_CHARS = 300;

/** The build loop's own steps, recorded as app events (G1). The job of an app record is null. */
export type AppEvent =
  | { kind: 'build-started' }
  | { kind: 'implementation-started'; mode: 1 | 2 | 3 }
  | { kind: 'review-round-started'; round: number }
  | { kind: 'round-verdict'; round: number; passed: boolean; issues: number }
  | { kind: 'paused'; by: 'you' | 'spec-problem' }
  | { kind: 'resumed' }
  | { kind: 'revision-started'; revision: number }
  | { kind: 'round-limit-reached'; round: number }
  | { kind: 'build-done'; clean: boolean }
  | { kind: 'build-stopped' }
  | { kind: 'build-failed' }
  | { kind: 'change-round-started'; u: number }
  | { kind: 'revision-base-missing' }
  /** A job moved to its backup model (p8-backup-switch-over, G5): the job, both model names and the last failure's cause. */
  | ({ kind: 'model-switched'; job: ActivityJob } & ModelSwitch);

/** One tool call: allowed (it ran) or refused (with the fixed reason of the gate or the before-gate). */
export interface ToolActivityRecord {
  kind: 'tool';
  at: string;
  job: ActivityJob;
  tool: ActivityTool;
  target: string;
  allowed: boolean;
  /** The fixed reason of a refusal. Absent for an allowed call. */
  reason?: string;
  /** run_command only: the program and arguments match a detected test form (D31). */
  test?: boolean;
  /** run_command only, after it ran: true only for run_command's status line `exit code 0` (p7-activity-log, revision 1). */
  passed?: boolean;
  /** write_file only, when the tool result says the file was created. */
  created?: boolean;
}

/** A protected file a command changed and the restore put back (D31). */
export interface RevertActivityRecord {
  kind: 'rule';
  rule: 'reverted';
  at: string;
  job: ActivityJob;
  target: string;
  action: RevertActivityAction;
}

/** A writer command that ran with proxy-only network (D31). */
export interface NetworkActivityRecord {
  kind: 'rule';
  rule: 'network';
  at: string;
  job: ActivityJob;
  target: string;
}

/** One app event of the build loop. It has no job. */
export interface AppActivityRecord {
  kind: 'app';
  at: string;
  job: null;
  event: AppEvent;
}

export type ActivityRecord =
  ToolActivityRecord | RevertActivityRecord | NetworkActivityRecord | AppActivityRecord;

/** The actor word of a line. */
export type ActivityActor = 'writer' | 'reviewer' | 'rule' | 'app';

/** The tone of a line: its colour token in the panel. */
export type ActivityTone = 'normal' | 'good' | 'bad' | 'rule' | 'app';

/** One line of the log, as the panel draws it. */
export interface ActivityLine {
  /** The record's time in local time, as H:MM:SS. */
  time: string;
  actor: ActivityActor;
  text: string;
  tone: ActivityTone;
}

/** The four filters of the log (G6). */
export type ActivityFilter = 'all' | 'files' | 'tests' | 'rules';

export const ACTIVITY_FILTERS: readonly ActivityFilter[] = ['all', 'files', 'tests', 'rules'];

/** The filter buttons' labels. */
export const ACTIVITY_FILTER_LABELS: Readonly<Record<ActivityFilter, string>> = {
  all: 'All',
  files: 'Files',
  tests: 'Tests',
  rules: 'Rules',
};

/** The panel's fixed texts (G7). */
export const ACTIVITY_TEXTS = {
  heading: 'Activity',
  filterLabel: 'Filter',
  empty: 'No activity yet.',
  emptyFilter: 'Nothing in this filter yet.',
} as const;

/** The reason a refused call with no reason text shows. The router uses the same fallback. */
const FALLBACK_REASON = 'denied by policy';

/** The file tools: the Files filter (G6). */
const FILE_TOOLS: ReadonlySet<ActivityTool> = new Set<ActivityTool>([
  'read_file',
  'list_files',
  'search_text',
  'write_file',
  'edit_file',
]);

/** The verb of a refused call's text: "blocked: writer tried to <verb> <target>". */
const VERB_OF: Readonly<Record<ActivityTool, string>> = {
  read_file: 'read',
  list_files: 'list',
  search_text: 'search',
  write_file: 'write',
  edit_file: 'edit',
  run_command: 'run',
  read_ticket: 'read ticket',
  unknown: 'use an unknown tool',
};

/** The words a revert's action reads as in its text. */
const ACTION_WORDS: Readonly<Record<RevertActivityAction, string>> = {
  restored: 'restored',
  're-created': 're-created',
  deleted: 'deleted',
};

const JOBS: readonly string[] = ['writer', 'reviewer'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** A string of at most `max` characters (code points), with no control character. */
function plainText(value: unknown, max: number): value is string {
  if (typeof value !== 'string' || Array.from(value).length > max) return false;
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (code <= 0x1f || code === 0x7f) return false;
  }
  return true;
}

function isIsoTime(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

function isCount(value: unknown, max: number): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max;
}

/** The app event of a record, checked field by field. Null when it is not one of the kinds of AppEvent. */
export function parseAppEvent(value: unknown): AppEvent | null {
  if (!isRecord(value)) return null;
  switch (value['kind']) {
    case 'build-started':
      return { kind: 'build-started' };
    case 'resumed':
      return { kind: 'resumed' };
    case 'build-stopped':
      return { kind: 'build-stopped' };
    case 'build-failed':
      return { kind: 'build-failed' };
    case 'implementation-started': {
      const mode = value['mode'];
      return mode === 1 || mode === 2 || mode === 3
        ? { kind: 'implementation-started', mode }
        : null;
    }
    case 'review-round-started': {
      const round = value['round'];
      return isCount(round, 1000) ? { kind: 'review-round-started', round } : null;
    }
    case 'round-verdict': {
      const round = value['round'];
      const passed = value['passed'];
      const issues = value['issues'];
      if (!isCount(round, 1000) || typeof passed !== 'boolean' || !isCount(issues, 100000))
        return null;
      return { kind: 'round-verdict', round, passed, issues };
    }
    case 'paused': {
      const by = value['by'];
      if (by === 'you') return { kind: 'paused', by: 'you' };
      if (by === 'spec-problem') return { kind: 'paused', by: 'spec-problem' };
      return null;
    }
    case 'revision-started': {
      const revision = value['revision'];
      return isCount(revision, 1000) ? { kind: 'revision-started', revision } : null;
    }
    case 'round-limit-reached': {
      const round = value['round'];
      return isCount(round, 1000) ? { kind: 'round-limit-reached', round } : null;
    }
    case 'build-done': {
      const clean = value['clean'];
      return typeof clean === 'boolean' ? { kind: 'build-done', clean } : null;
    }
    case 'change-round-started': {
      const u = value['u'];
      return isCount(u, 1000) ? { kind: 'change-round-started', u } : null;
    }
    case 'revision-base-missing':
      return { kind: 'revision-base-missing' };
    case 'model-switched': {
      const job = value['job'];
      const { main, backup, cause } = value;
      if (typeof job !== 'string' || !JOBS.includes(job)) return null;
      if (!isModelName(main) || !isModelName(backup) || !isSwitchCause(cause)) return null;
      // A record holds exactly these fields: nothing else from a stored line reaches a text.
      const keys = Object.keys(value).sort().join(',');
      if (keys !== 'backup,cause,job,kind,main') return null;
      return { kind: 'model-switched', job: job as ActivityJob, main, backup, cause };
    }
    default:
      return null;
  }
}

/**
 * One stored record, checked field by field (the store reads a line through this; a line that fails is skipped and
 * counted). Null for anything that is not one of the four record shapes.
 */
export function parseActivityRecord(value: unknown): ActivityRecord | null {
  if (!isRecord(value)) return null;
  const at = value['at'];
  if (!isIsoTime(at)) return null;
  const job = value['job'];
  const target = value['target'];
  switch (value['kind']) {
    case 'tool': {
      const tool = value['tool'];
      const allowed = value['allowed'];
      if (typeof tool !== 'string' || !(ACTIVITY_TOOLS as readonly string[]).includes(tool))
        return null;
      if (typeof job !== 'string' || !JOBS.includes(job)) return null;
      if (!plainText(target, ACTIVITY_TARGET_MAX_CHARS)) return null;
      if (typeof allowed !== 'boolean') return null;
      const record: ToolActivityRecord = {
        kind: 'tool',
        at,
        job: job as ActivityJob,
        tool: tool as ActivityTool,
        target,
        allowed,
      };
      if (!allowed) {
        const reason = value['reason'];
        if (!plainText(reason, ACTIVITY_REASON_MAX_CHARS)) return null;
        record.reason = reason;
      }
      const test = value['test'];
      const passed = value['passed'];
      const created = value['created'];
      if (test !== undefined) {
        if (typeof test !== 'boolean') return null;
        record.test = test;
      }
      if (passed !== undefined) {
        if (typeof passed !== 'boolean') return null;
        record.passed = passed;
      }
      if (created !== undefined) {
        if (typeof created !== 'boolean') return null;
        record.created = created;
      }
      return record;
    }
    case 'rule': {
      if (typeof job !== 'string' || !JOBS.includes(job)) return null;
      if (!plainText(target, ACTIVITY_TARGET_MAX_CHARS)) return null;
      if (value['rule'] === 'network') {
        return { kind: 'rule', rule: 'network', at, job: job as ActivityJob, target };
      }
      const action = value['action'];
      if (
        value['rule'] === 'reverted' &&
        typeof action === 'string' &&
        (REVERT_ACTIONS as readonly string[]).includes(action)
      ) {
        return {
          kind: 'rule',
          rule: 'reverted',
          at,
          job: job as ActivityJob,
          target,
          action: action as RevertActivityAction,
        };
      }
      return null;
    }
    case 'app': {
      const event = parseAppEvent(value['event']);
      return event === null ? null : { kind: 'app', at, job: null, event };
    }
    default:
      return null;
  }
}

/** Local H:MM:SS of an ISO time, or a dash pattern when the time is not a date. */
export function clockOf(at: string): string {
  const date = new Date(at);
  if (Number.isNaN(date.getTime())) return '--:--:--';
  const pad = (n: number): string => String(n).padStart(2, '0');
  return `${date.getHours()}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** The text of a tool call that ran. */
function allowedToolText(record: ToolActivityRecord): { text: string; tone: ActivityTone } {
  const target = record.target;
  switch (record.tool) {
    case 'read_file':
      return { text: `read ${target}`, tone: 'normal' };
    case 'list_files':
      return { text: `listed ${target}`, tone: 'normal' };
    case 'search_text':
      return { text: `searched ${target}`, tone: 'normal' };
    case 'write_file':
      return { text: `${record.created === true ? 'created' : 'wrote'} ${target}`, tone: 'normal' };
    case 'edit_file':
      return { text: `edited ${target}`, tone: 'normal' };
    case 'run_command':
      if (record.passed === undefined) return { text: `ran ${target}`, tone: 'normal' };
      return record.passed
        ? { text: `ran ${target} · passed`, tone: 'good' }
        : { text: `ran ${target} · failed`, tone: 'bad' };
    case 'read_ticket':
      return { text: `read ticket ${target}`, tone: 'normal' };
    case 'unknown':
      return { text: 'used a tool that does not exist', tone: 'normal' };
  }
}

/** The text of a refused call: "blocked: <job> tried to <verb> <target> (<reason>)". */
function refusedToolText(record: ToolActivityRecord): string {
  const reason = record.reason ?? FALLBACK_REASON;
  if (record.tool === 'unknown') {
    return `blocked: ${record.job} tried to use an unknown tool (${reason})`;
  }
  return `blocked: ${record.job} tried to ${VERB_OF[record.tool]} ${record.target} (${reason})`;
}

/** The text of an app event: a plain sentence (G6). */
export function appText(event: AppEvent): { text: string; tone: ActivityTone } {
  switch (event.kind) {
    case 'build-started':
      return { text: 'build started', tone: 'app' };
    case 'implementation-started':
      if (event.mode === 2) return { text: 'fixes started', tone: 'app' };
      if (event.mode === 3)
        return { text: 'implementation started after a spec revision', tone: 'app' };
      return { text: 'implementation started', tone: 'app' };
    case 'review-round-started':
      return { text: `round ${event.round} review started`, tone: 'app' };
    case 'round-verdict':
      if (event.passed) return { text: `round ${event.round} review passed`, tone: 'app' };
      return {
        text: `round ${event.round} found ${event.issues} ${event.issues === 1 ? 'issue' : 'issues'}`,
        tone: 'app',
      };
    case 'paused':
      return {
        text: event.by === 'you' ? 'paused by you' : 'paused for a spec problem',
        tone: 'app',
      };
    case 'resumed':
      return { text: 'resumed', tone: 'app' };
    case 'revision-started':
      return { text: `spec revision ${event.revision} started`, tone: 'app' };
    case 'round-limit-reached':
      return { text: 'round limit reached', tone: 'app' };
    case 'build-done':
      return {
        text: event.clean ? 'build done · clean' : 'build done · open issues remain',
        tone: 'app',
      };
    case 'build-stopped':
      return { text: 'build stopped', tone: 'app' };
    case 'build-failed':
      return { text: 'build failed', tone: 'app' };
    case 'change-round-started':
      return { text: `change round ${event.u} started`, tone: 'app' };
    case 'revision-base-missing':
      return { text: "the approved spec wasn't copied, so the change can't be shown", tone: 'app' };
    case 'model-switched':
      return { text: activitySwitchText(event.job, event), tone: 'app' };
  }
}

/** One record as a line: its time, its actor, its text and its tone (G6). */
export function lineOf(record: ActivityRecord): ActivityLine {
  const time = clockOf(record.at);
  switch (record.kind) {
    case 'tool': {
      if (!record.allowed) {
        return { time, actor: 'rule', text: refusedToolText(record), tone: 'rule' };
      }
      const { text, tone } = allowedToolText(record);
      return { time, actor: record.job, text, tone };
    }
    case 'rule':
      return record.rule === 'reverted'
        ? {
            time,
            actor: 'rule',
            text: `reverted: ${record.target} was ${ACTION_WORDS[record.action]} after a command`,
            tone: 'rule',
          }
        : {
            time,
            actor: 'rule',
            text: `network: ${record.target} ran with proxy-only network`,
            tone: 'rule',
          };
    case 'app': {
      const { text, tone } = appText(record.event);
      return { time, actor: 'app', text, tone };
    }
  }
}

/** True when a record shows under a filter (G6). App events show under All only. */
export function matchesFilter(record: ActivityRecord, filter: ActivityFilter): boolean {
  switch (filter) {
    case 'all':
      return true;
    case 'files':
      return record.kind === 'tool' && FILE_TOOLS.has(record.tool);
    case 'tests':
      return record.kind === 'tool' && record.tool === 'run_command' && record.test === true;
    case 'rules':
      return (record.kind === 'tool' && !record.allowed) || record.kind === 'rule';
  }
}

/** The lines the filter shows, oldest first, in the order of the records. */
export function activityLinesOf(
  records: readonly ActivityRecord[],
  filter: ActivityFilter,
): ActivityLine[] {
  return records.filter((record) => matchesFilter(record, filter)).map(lineOf);
}
