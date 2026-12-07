// The carried summary of a closed feature and the pull request link (p6-next-feature-and-walk, D61). The builder is pure and
// never throws: main calls it with the closed feature's SUMMARY.md and SPECS.md text and its ship facts, and the New
// feature screen shows the text it gives back. Nothing else of the old feature is carried (the session, its steps and
// answers, the spec body, the tasks, the review ledger and the build's changes).

import { parseSummary } from './spec-docs';
import { CHAT_REASONS, MAX_CARRY_CHARS } from './chat-sessions';
import { READ_ONLY_TEXT } from './workspace-sidebar';

/** The most characters the carried text may hold, follow-up lines included (AC1; defined in chat-sessions.ts). */
export { MAX_CARRY_CHARS };

/** The most characters one value of the summary may hold, on one line (the ellipsis included). */
const MAX_VALUE_CHARS = 200;

/** The most follow-up lines the summary lists. */
const MAX_FOLLOW_UPS = 5;

/** The line that marks a cut text: a line of its own at the end of the summary. */
const ELLIPSIS = '…';

/** The fixed refusals of the two calls (no path, branch or URL is named). */
export const NEXT_FEATURE_TEXTS = {
  reasons: {
    /** Start next feature with a feature that is not closed (D61 carry). */
    notClosed: 'This feature is not closed yet',
    /** Start next feature with no SUMMARY.md to carry. */
    noSummary: 'This feature has no summary to carry',
    /** Open pull request with a branch that has not been pushed. */
    notPushed: 'The branch has not been pushed yet',
    /** Open pull request with no GitHub repository for the project. */
    noRepo: 'This project has no GitHub repository',
    /** A read-only or unreachable project (the shared text). */
    readOnly: READ_ONLY_TEXT,
    /** The shared refusal of a request that is not valid. */
    request: CHAT_REASONS.request,
  },
  /** The text the Start next feature button's receipt names; the card's own title (AC5). */
  carriedFrom: (feature: string) => `Carried from ${feature}`,
} as const;

export interface CarryInput {
  /** The feature slug. */
  feature: string;
  /** The text of SUMMARY.md, or null when it is missing. */
  summary: string | null;
  /** The text of SPECS.md, or null when it is missing. */
  spec: string | null;
  /** The head commit of the feature's branch, or null when it is not known. */
  commit: string | null;
  /** The feature's branch, or null when it is not known. */
  branch: string | null;
}

/** A value cut to one line of at most MAX_VALUE_CHARS characters; null when nothing is left. */
function oneLine(value: string | null | undefined): string | null {
  if (typeof value !== 'string') return null;
  const flat = value.replace(/\s+/g, ' ').trim();
  if (flat === '') return null;
  return flat.length > MAX_VALUE_CHARS ? `${flat.slice(0, MAX_VALUE_CHARS - 1)}${ELLIPSIS}` : flat;
}

/** The first bullet of the spec's Goals section, without its bold label (**G1:**), or null. */
export function goalOf(spec: string | null): string | null {
  if (spec === null) return null;
  const lines = spec.split(/\r?\n/);
  const start = lines.findIndex((line) => /^##\s+Goals\s*$/.test(line));
  if (start === -1) return null;
  for (let index = start + 1; index < lines.length; index += 1) {
    const line = lines[index] ?? '';
    if (/^##\s/.test(line)) return null;
    const bullet = /^\s*[-*]\s+(.*)$/.exec(line);
    if (bullet === null) continue;
    const text = (bullet[1] ?? '').replace(/^\*\*[^*]+\*\*\s*/, '');
    return oneLine(text);
  }
  return null;
}

/** The short commit id of a full hexadecimal commit id, or null when the value is not one. */
function shortCommit(commit: string | null): string | null {
  if (commit === null || !/^[0-9a-f]{7,40}$/i.test(commit)) return null;
  return commit.slice(0, 7);
}

/**
 * The carried summary (D61, AC1): `<feature> shipped.`, then the goal, the commit on the branch, the criteria count and
 * the follow-ups (the runtime checks, then the open issues, at most five). Each line appears only when its value is
 * known. Past MAX_CARRY_CHARS the follow-up lines are dropped from the end and an ellipsis line is added. It never throws.
 */
export function carrySummaryOf(input: CarryInput): string {
  try {
    const feature = oneLine(input.feature) ?? 'The feature';
    const head: string[] = [`${feature} shipped.`];
    const goal = goalOf(input.spec);
    if (goal !== null) head.push(oneLine(`Goal: ${goal}`) ?? '');

    const short = shortCommit(input.commit);
    if (short !== null) {
      const branch = oneLine(input.branch);
      head.push(oneLine(`Commit ${short}${branch === null ? '' : ` on ${branch}`}.`) ?? '');
    }

    const summary = parseSummary(input.summary);
    if (summary.criteria !== null && summary.criteria.length > 0) {
      const passed = summary.criteria.filter((row) => row.result === 'pass').length;
      head.push(`Acceptance criteria: ${passed} of ${summary.criteria.length} pass.`);
    }

    const followUps = [...summary.runtimeChecks, ...summary.openIssues]
      .slice(0, MAX_FOLLOW_UPS)
      .map((item) => oneLine(`- ${item}`))
      .filter((item): item is string => item !== null);

    const build = (items: string[], ellipsis: boolean): string =>
      [
        ...head,
        ...(items.length > 0 ? ['Follow-ups:', ...items] : []),
        ...(ellipsis ? [ELLIPSIS] : []),
      ].join('\n');

    const full = build(followUps, false);
    if (full.length <= MAX_CARRY_CHARS) return full;
    for (let kept = followUps.length; kept >= 0; kept -= 1) {
      const candidate = build(followUps.slice(0, kept), true);
      if (candidate.length <= MAX_CARRY_CHARS) return candidate;
    }
    return build([], true).slice(0, MAX_CARRY_CHARS);
  } catch {
    return `${typeof input?.feature === 'string' ? input.feature : 'The feature'} shipped.`;
  }
}

/** The ok value of the carry-summary call (AC1). */
export type CarrySummaryResult =
  { ok: true; value: { feature: string; summary: string } } | { ok: false; reason: string };

/** The ok value of the open-pull-request call (AC3). */
export type OpenPullRequestResult = { ok: true } | { ok: false; reason: string };

/** The pattern the pull request URL must match (D61). */
export const PULL_REQUEST_URL_PATTERN =
  /^https:\/\/github\.com\/[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+\/pull\/new\/[A-Za-z0-9_.~%-]+(\/[A-Za-z0-9_.~%-]+)*$/;

/**
 * The pull request page of a pushed branch (D61): each `/`-separated segment of the branch is encoded, and the URL must
 * match PULL_REQUEST_URL_PATTERN. Returns null when it does not.
 */
export function pullRequestUrl(repo: string, branch: string): string | null {
  const encoded = branch
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  const url = `https://github.com/${repo}/pull/new/${encoded}`;
  return PULL_REQUEST_URL_PATTERN.test(url) ? url : null;
}
