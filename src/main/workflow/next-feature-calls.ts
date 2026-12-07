// The Start next feature and Open pull request calls (p6-next-feature-and-walk, D61): harness:carry-summary and
// harness:open-pull-request. Each is a user event, not a human-only action (D3). It checks the sender, then the exact
// request (keys project and feature), then the project (reachable, not read-only), then its own facts, and refuses with a
// fixed text of NEXT_FEATURE_TEXTS. The renderer sends no summary text and no URL: main builds both. The files are read
// through the project's environment (D41); this file imports no node:fs and runs no git (readShipState runs git through
// the environment only). Logs name the outcome only, never a path, a branch or a URL.

import type { HumanActionSender } from '../human/channel';
import type { Environment } from '../env/types';
import type { Approval } from '../../shared/spec-detect';
import { isFeatureSlug } from '../../shared/spec-docs';
import {
  NEXT_FEATURE_TEXTS,
  carrySummaryOf,
  pullRequestUrl,
  type CarrySummaryResult,
  type OpenPullRequestResult,
} from '../../shared/next-feature';
import { readFeatureDocs } from './feature-docs';
import { readShipState } from './ship';

/** A project's connection state, as the registry reports it. */
type Connection = 'connected' | 'unreachable';

export interface NextFeatureCallsDeps {
  /** True only for the app's own window. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** The registry's state of a project, or null when it is not known. */
  stateOf: (projectId: string) => Connection | null;
  /** The project's environment, or null when it is unreachable. */
  environmentOf: (projectId: string) => Environment | null;
  /** The project's root, or null when it is unreachable. */
  rootOf: (projectId: string) => string | null;
  /** The feature's approval (D36). It may throw: the read is then `unchecked`. */
  approvalOf: (env: Environment, root: string, feature: string) => Promise<Approval>;
  /** The project's commit format (D40), for the ship facts. Unset takes the default. */
  commitFormatOf?: (projectId: string) => string | undefined;
  /** The project's GitHub repository (owner/name), or null (D56). */
  repoOf: (projectId: string) => Promise<string | null>;
  /** Opens a URL in the user's browser (the ticket chip's opener). */
  openExternal: (url: string) => Promise<void>;
  logger: { info: (message: string) => void; error: (message: string) => void };
}

export interface NextFeatureCalls {
  /** Start next feature's summary (D61): a closed feature's carried text, or a fixed refusal. */
  carrySummary(sender: HumanActionSender, raw: unknown): Promise<CarrySummaryResult>;
  /**
   * The carried text of a closed feature (D61), with no sender check: main calls it when a start or a new send names a
   * carry, and refuses that start or send with the same fixed reason when it cannot be built.
   */
  carryFor(projectId: string, feature: string): Promise<CarrySummaryResult>;
  /** Open pull request (D61): opens GitHub's new pull request page for the pushed branch. */
  openPullRequest(sender: HumanActionSender, raw: unknown): Promise<OpenPullRequestResult>;
}

/** A project id: a lowercase UUID, or the dev project's id. Anything else is refused. */
const PROJECT_ID_PATTERN = /^[a-z0-9-]{1,64}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The project and the feature of a request with exactly these two keys, or null when its shape is wrong. */
function projectFeatureOf(raw: unknown): { project: string; feature: string } | null {
  if (!isRecord(raw)) return null;
  const keys = Object.keys(raw).sort();
  if (keys.length !== 2 || keys[0] !== 'feature' || keys[1] !== 'project') return null;
  const project = raw['project'];
  const feature = raw['feature'];
  if (typeof project !== 'string' || !PROJECT_ID_PATTERN.test(project)) return null;
  if (!isFeatureSlug(feature)) return null;
  return { project, feature };
}

export function createNextFeatureCalls(deps: NextFeatureCallsDeps): NextFeatureCalls {
  const { reasons } = NEXT_FEATURE_TEXTS;

  /** The project's folder and root, or the fixed reason it cannot be used. An unknown project is a bad request. */
  function reachable(projectId: string): { env: Environment; root: string } | { reason: string } {
    const state = deps.stateOf(projectId);
    if (state === null) return { reason: reasons.request };
    const env = deps.environmentOf(projectId);
    const root = deps.rootOf(projectId);
    if (state !== 'connected' || env === null || root === null) return { reason: reasons.readOnly };
    return { env, root };
  }

  /** The approval of a feature, or `unchecked` when it cannot be read. */
  async function approvalFor(env: Environment, root: string, feature: string): Promise<Approval> {
    try {
      return await deps.approvalOf(env, root, feature);
    } catch {
      return 'unchecked';
    }
  }

  return {
    carryFor,

    async carrySummary(sender, raw) {
      const outcome = await carrySummaryCall(sender, raw);
      deps.logger.info(
        outcome.ok ? 'next feature: summary carried' : 'next feature: summary refused',
      );
      return outcome;
    },

    async openPullRequest(sender, raw) {
      const outcome = await openPullRequestCall(sender, raw);
      deps.logger.info(
        outcome.ok ? 'next feature: pull request opened' : 'next feature: pull request refused',
      );
      return outcome;
    },
  };

  async function carrySummaryCall(
    sender: HumanActionSender,
    raw: unknown,
  ): Promise<CarrySummaryResult> {
    if (!deps.isTrustedSender(sender)) return { ok: false, reason: reasons.request };
    const request = projectFeatureOf(raw);
    if (request === null) return { ok: false, reason: reasons.request };
    return carryFor(request.project, request.feature);
  }

  /** The carried text of a closed feature (D61), built by main from its files. Shared by the call and the start and send. */
  async function carryFor(projectId: string, feature: string): Promise<CarrySummaryResult> {
    const place = reachable(projectId);
    if (!('env' in place)) return { ok: false, reason: place.reason };
    try {
      const commitFormat = deps.commitFormatOf?.(projectId);
      const approval = await approvalFor(place.env, place.root, feature);
      const docs = await readFeatureDocs(
        place.env,
        place.root,
        feature,
        approval,
        false,
        commitFormat,
      );
      if (docs === null || docs.node !== 'closed') {
        return { ok: false, reason: reasons.notClosed };
      }
      const summary = docs.files['SUMMARY.md'];
      if (summary.state !== 'present' || summary.text === null) {
        return { ok: false, reason: reasons.noSummary };
      }
      const text = carrySummaryOf({
        feature,
        summary: summary.text,
        spec: docs.files['SPECS.md'].text,
        commit: docs.ship?.commit ?? null,
        branch: docs.ship?.branch ?? null,
      });
      return { ok: true, value: { feature, summary: text } };
    } catch {
      return { ok: false, reason: reasons.request };
    }
  }

  async function openPullRequestCall(
    sender: HumanActionSender,
    raw: unknown,
  ): Promise<OpenPullRequestResult> {
    if (!deps.isTrustedSender(sender)) return { ok: false, reason: reasons.request };
    const request = projectFeatureOf(raw);
    if (request === null) return { ok: false, reason: reasons.request };
    const place = reachable(request.project);
    if (!('env' in place)) return { ok: false, reason: place.reason };
    try {
      const commitFormat = deps.commitFormatOf?.(request.project);
      const ship = await readShipState(place.env, place.root, request.feature, commitFormat);
      if (ship.pushed !== true || ship.branch === null) {
        return { ok: false, reason: reasons.notPushed };
      }
      const repo = await deps.repoOf(request.project);
      if (repo === null) return { ok: false, reason: reasons.noRepo };
      const url = pullRequestUrl(repo, ship.branch);
      if (url === null) return { ok: false, reason: reasons.request };
      await deps.openExternal(url);
      return { ok: true };
    } catch {
      return { ok: false, reason: reasons.request };
    }
  }
}
