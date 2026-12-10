// The Workspace build's requests and fixed reasons (p6-build-start, D59). Start build, Pause and the paused choices are
// `user` events, each with its own main call (src/main/workflow/build-calls.ts). This file holds only the parsers of
// the three requests and the texts the calls refuse with. Pure, shared code: it imports only from src/shared/, with no
// Node, Electron or DOM API.

import { NO_SPEC_PROBLEM_FIELDS, type SpecProblemFields } from './build-docs';
import { CHAT_RUN_REASONS } from './chat-run';
import { CHAT_REASONS, type ChatParse } from './chat-sessions';
import { isProjectId } from './human-actions';
import { isFeatureSlug } from './spec-docs';
import { READ_ONLY_TEXT } from './workspace-sidebar';

/** The fixed refusal texts of the build calls (D59). None echoes a value from the request. */
export const BUILD_REASONS = {
  request: CHAT_REASONS.request,
  noProject: CHAT_REASONS.noProject,
  unreachable: READ_ONLY_TEXT,
  noModel: CHAT_RUN_REASONS.noModel,
  running: 'A build is already running for this feature',
  notRunning: 'No build is running for this feature',
  notPaused: 'The build is not paused',
  noLive: 'Ask for changes needs the build from this session; it ended when the app closed',
  notDone: 'The build is not done',
  notApproved: 'the spec is not approved',
  unexpected: "Couldn't start the build. Try again.",
} as const;

/** The spec revisions one build may make at a spec-problem pause (D59). */
export const MAX_REVISIONS = 2;

/** The choices a paused build takes (D59): Continue, Revise the spec, or Stop the build. */
export const BUILD_CHOICES = ['continue', 'revise', 'stop'] as const;

export type BuildChoice = (typeof BUILD_CHOICES)[number];

/** `{ project, feature }`: the request of Start build and Pause, with exactly those keys. */
export type BuildTarget = { project: string; feature: string };

/** `{ project, feature, choice }`: the request of a paused choice, with exactly those keys. */
export type BuildResumeTarget = BuildTarget & { choice: BuildChoice };

/** True when the record has exactly these keys, no more and no fewer. */
function hasExactKeys(record: Record<string, unknown>, keys: readonly string[]): boolean {
  const own = Object.keys(record).sort();
  const wanted = [...keys].sort();
  return own.length === wanted.length && own.every((key, at) => key === wanted[at]);
}

/** The record when `value` is a plain object; otherwise null. */
function plainRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null;
  const prototype: unknown = Object.getPrototypeOf(value);
  if (prototype !== Object.prototype && prototype !== null) return null;
  return value as Record<string, unknown>;
}

/** The shared check of `{ project, feature }` plus any extra exact keys. */
function parseTarget(
  value: unknown,
  extra: readonly string[],
): ChatParse<{ project: string; feature: string; record: Record<string, unknown> }> {
  const record = plainRecord(value);
  if (record === null || !hasExactKeys(record, ['project', 'feature', ...extra])) {
    return { ok: false, reason: BUILD_REASONS.request };
  }
  if (!isProjectId(record['project']) || !isFeatureSlug(record['feature'])) {
    return { ok: false, reason: BUILD_REASONS.request };
  }
  return {
    ok: true,
    value: { project: record['project'], feature: record['feature'], record },
  };
}

/** `harness:build-start`: `{ project, feature }` with exactly those keys, a project id and a feature slug. */
export function parseBuildStartRequest(value: unknown): ChatParse<BuildTarget> {
  const parsed = parseTarget(value, []);
  if (!parsed.ok) return parsed;
  return { ok: true, value: { project: parsed.value.project, feature: parsed.value.feature } };
}

/** `harness:build-pause`: the same shape as Start build. */
export function parseBuildPauseRequest(value: unknown): ChatParse<BuildTarget> {
  return parseBuildStartRequest(value);
}

/**
 * The text of the last spec problem in a ledger's `## Spec problems` section, or null when there is none. The problem is
 * the quoted text of the last `- revision n, step: "..."` line; the resolution in brackets, if any, is not part of it.
 */
export function specProblemOf(ledgerText: string | null): string | null {
  return specProblemDetailOf(ledgerText)?.problem ?? null;
}

/** The approved SPECS.md and tasks.md texts a revision is diffed against (D63). */
export interface RevisionBase {
  spec: string;
  tasks: string;
}

/** The last spec problem of a ledger with its three fields (D63); each field is '' in a ledger that lacks it. */
export interface SpecProblemDetail extends SpecProblemFields {
  problem: string;
  /** The step that raised it, as the line writes it, such as "reviewer, round 1". */
  step: string;
}

/**
 * The last spec problem in a ledger's `## Spec problems` section, with the sub-lines under its line (spec text,
 * conflicts with, suggestion). A sub-line under any other line is ignored; a ledger without sub-lines reads with ''.
 */
export function specProblemDetailOf(ledgerText: string | null): SpecProblemDetail | null {
  if (ledgerText === null) return null;
  const section = /## Spec problems\n\n([\s\S]*?)(\n## |$)/.exec(ledgerText.replace(/\r\n/g, '\n'));
  let last: SpecProblemDetail | null = null;
  let head: string | null = null;
  let fields: SpecProblemFields = { ...NO_SPEC_PROBLEM_FIELDS };
  const close = (): void => {
    if (head !== null) {
      const quoted = /: "(.*)"(?: \(.*\))?$/.exec(head);
      const step = /^- revision \d+, (.*?): "/.exec(head);
      if (quoted?.[1] !== undefined) {
        last = { problem: quoted[1], step: step?.[1] ?? '', ...fields };
      }
    }
  };
  for (const raw of (section?.[1] ?? '').split('\n')) {
    if (raw.startsWith('- revision ')) {
      close();
      head = raw;
      fields = { ...NO_SPEC_PROBLEM_FIELDS };
      continue;
    }
    if (head === null || !raw.startsWith('  ')) continue;
    const sub = /^ {2}(spec text|conflicts with|suggestion): "(.*)"$/.exec(raw);
    if (sub === null) continue;
    const text = sub[2] ?? '';
    if (sub[1] === 'spec text') fields.specText = text;
    else if (sub[1] === 'conflicts with') fields.source = text;
    else fields.suggestion = text;
  }
  close();
  return last;
}

/** `harness:build-state`: the same shape as Start build. */
export function parseBuildStateRequest(value: unknown): ChatParse<BuildTarget> {
  return parseBuildStartRequest(value);
}

/** The most change notes one Ask for changes sends, and the longest one, in characters (D60). */
export const CHANGE_ITEMS_MAX = 20;
export const CHANGE_ITEM_MAX_CHARS = 500;

/** `{ project, feature, items }`: the request of Ask for changes (D60). */
export type BuildChangesTarget = BuildTarget & { items: string[] };

/**
 * `harness:build-changes`: `{ project, feature, items }` with exactly those keys. Items are 1 to 20 strings, each 1 to 500
 * characters after trimming; the trimmed text is what the call sends.
 */
export function parseBuildChangesRequest(value: unknown): ChatParse<BuildChangesTarget> {
  const parsed = parseTarget(value, ['items']);
  if (!parsed.ok) return parsed;
  const raw: unknown = parsed.value.record['items'];
  if (!Array.isArray(raw) || raw.length === 0 || raw.length > CHANGE_ITEMS_MAX) {
    return { ok: false, reason: BUILD_REASONS.request };
  }
  const items: string[] = [];
  for (const item of raw as unknown[]) {
    if (typeof item !== 'string') return { ok: false, reason: BUILD_REASONS.request };
    const text = item.trim();
    const length = Array.from(text).length;
    if (length === 0 || length > CHANGE_ITEM_MAX_CHARS) {
      return { ok: false, reason: BUILD_REASONS.request };
    }
    items.push(text);
  }
  return {
    ok: true,
    value: { project: parsed.value.project, feature: parsed.value.feature, items },
  };
}

/** `harness:build-resume`: `{ project, feature, choice }` with exactly those keys, and a known choice. */
export function parseBuildResumeRequest(value: unknown): ChatParse<BuildResumeTarget> {
  const parsed = parseTarget(value, ['choice']);
  if (!parsed.ok) return parsed;
  const choice = parsed.value.record['choice'];
  if (typeof choice !== 'string' || !(BUILD_CHOICES as readonly string[]).includes(choice)) {
    return { ok: false, reason: BUILD_REASONS.request };
  }
  return {
    ok: true,
    value: {
      project: parsed.value.project,
      feature: parsed.value.feature,
      choice: choice as BuildChoice,
    },
  };
}
