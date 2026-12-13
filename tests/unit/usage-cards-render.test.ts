// Time and cost on the cards (p9-usage-tracking, T8, G7, AC7, AC9), rendered to static markup: the build card, the review result
// card, the shipped card and the Builds page facts, each with priced, partly priced, unpriced and no records. The effects (the
// call, the push and the clock) are not run here; the e2e covers them.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  BuildsView,
  usageFactsOf,
  type BuildsViewProps,
} from '../../src/renderer/builds/BuildsPage';
import { BuildCard } from '../../src/renderer/workspace/BuildCard';
import { ChatView, type ChatBuildView } from '../../src/renderer/workspace/ChatView';
import { ReviewResultCard } from '../../src/renderer/workspace/ReviewResultCard';
import { ShippedCard } from '../../src/renderer/workspace/ShippedCard';
import type { FeatureBuild } from '../../src/shared/bridge';
import type { BuildTasks } from '../../src/shared/build-tasks';
import type { ChatItem } from '../../src/shared/chat-sessions';
import {
  costOfRequest,
  liveTotal,
  sessionSpanOf,
  totalOf,
  type RequestRecord,
  type StepRecord,
  type UsageTotal,
  type UsageView,
} from '../../src/shared/usage';

const PROJECT = '0b8f7a3e-2c4d-4e5f-8a9b-1c2d3e4f5a6b';
const BUILD_ID = '44444444-4444-4444-8444-444444444444';
const MIN = 60_000;

const total = (over: Partial<UsageTotal>): UsageTotal => ({
  tokens: 0,
  cost: 0,
  unpricedTokens: 0,
  workMs: 0,
  ...over,
});

const view = (t: UsageTotal | null, runningSince: number | null = null, now = 0): UsageView => ({
  total: t,
  runningSince,
  now,
});

const PRICED = total({ tokens: 1000, cost: 310_000_000, workMs: 400_000 });
const PARTLY = total({
  tokens: 20_000,
  cost: 310_000_000,
  unpricedTokens: 12_400,
  workMs: 400_000,
});
const UNPRICED = total({ tokens: 12_400, unpricedTokens: 12_400, workMs: 400_000 });

const BUILD = {
  ledger: {
    limit: 3,
    currentRound: 1,
    rounds: [],
    revision: 0,
    pausedBy: '',
    phase: 'writing',
    outcome: null,
  },
  ledgerText: '',
  changesText: null,
  tasks: { checked: 1, open: 2 },
  live: true,
  interrupted: false,
} as unknown as FeatureBuild;

const render = (element: ReturnType<typeof createElement>): string => renderToStaticMarkup(element);
const buildCard = (usage: UsageView | null | undefined): string =>
  render(createElement(BuildCard, { build: BUILD, onSeeEverySteps: () => undefined, usage }));

describe('the build card (G7)', () => {
  it('shows the time and the cost beside the title', () => {
    const markup = buildCard(view(PRICED));
    expect(markup).toContain('<span class="build-card__usage">6 min 40 s · $0.31</span>');
  });

  it('shows the cost plus the unpriced tokens, or the tokens alone', () => {
    expect(buildCard(view(PARTLY))).toContain('6 min 40 s · $0.31 + 12.4k tokens');
    expect(buildCard(view(UNPRICED))).toContain('6 min 40 s · 12.4k tokens');
  });

  it('shows no line with no records, and the old card as before', () => {
    expect(buildCard(null)).not.toContain('build-card__usage');
    expect(buildCard(undefined)).not.toContain('build-card__usage');
    expect(buildCard(view(total({})))).not.toContain('build-card__usage');
    expect(buildCard(view(null))).not.toContain('build-card__usage');
  });

  it('counts the time up while a step runs, in no announced region', () => {
    const markup = buildCard(
      view(total({ tokens: 10, cost: 5_000_000, workMs: 40_000 }), 1_000, 21_000),
    );
    expect(markup).toContain('1 min 00 s');
    expect(markup).not.toContain('aria-live');
    expect(markup).not.toContain('role="status"');
    const idle = liveTotal(view(PRICED, null, 99_999_999));
    expect(idle?.workMs).toBe(400_000);
    expect(liveTotal(view(null, 1_000, 6_000))?.workMs).toBe(5_000);
  });
});

describe('the review result card (G7)', () => {
  const props = {
    headlines: [],
    message: 'feat: x',
    committed: false,
    readOnly: false,
    notesOpen: false,
    onNotesOpenChange: () => undefined,
    onReport: () => undefined,
    onSaveMessage: () => undefined,
    onSendChanges: async () => ({ ok: true as const }),
  };

  it('shows the build total, and none without records', () => {
    expect(
      render(
        createElement(ReviewResultCard, { ...props, usageText: 'Build total 11 min 52 s · $0.46' }),
      ),
    ).toContain('<p class="review-card__total">Build total 11 min 52 s · $0.46</p>');
    expect(render(createElement(ReviewResultCard, { ...props, usageText: null }))).not.toContain(
      'review-card__total',
    );
    expect(render(createElement(ReviewResultCard, props))).not.toContain('review-card__total');
  });
});

describe('the shipped card (G7)', () => {
  const props = {
    feature: 'demo',
    followUps: [],
    branch: null,
    onCopyTicket: async () => ({ ok: true as const }),
    onStartNextFeature: async () => ({ ok: true as const }),
    onOpenPullRequest: async () => ({ ok: true as const }),
  };

  it('shows the time from ticket to push and the feature cost, and none without records', () => {
    expect(
      render(
        createElement(ShippedCard, {
          ...props,
          usageText: '32 minutes from ticket to push · $0.58',
        }),
      ),
    ).toContain('<p class="shipped-card__sub">32 minutes from ticket to push · $0.58</p>');
    expect(render(createElement(ShippedCard, props))).not.toContain('shipped-card__sub');
  });
});

describe('the cards in the chat (G7)', () => {
  const APPROVED_AT = 1_000_000 + 32 * MIN;
  const items = (ticket: boolean): ChatItem[] => [
    ticket
      ? {
          kind: 'start',
          line: { kind: 'start', way: 'ticket', ticket: 7, title: 'Logout', at: 1_000_000 },
        }
      : { kind: 'start', line: { kind: 'start', way: 'paste', text: 'Add logout', at: 1_000_000 } },
    { kind: 'receipt', receipt: 'started-build', feature: 'demo', at: 1_100_000 },
    { kind: 'event', event: 'build-finished', feature: 'demo', at: 1_200_000 },
    { kind: 'receipt', receipt: 'approved-result', feature: 'demo', at: APPROVED_AT },
    { kind: 'receipt', receipt: 'marked-done', feature: 'demo', at: APPROVED_AT + 1000 },
  ];
  const review = {
    headlines: [],
    message: 'feat: x',
    committed: true,
    notesOpen: false,
    onNotesOpenChange: () => undefined,
    onReport: () => undefined,
    onSaveMessage: () => undefined,
    onSendChanges: async () => ({ ok: true as const }),
    followUps: [],
    onCopyTicket: async () => ({ ok: true as const }),
    branch: null,
    onStartNextFeature: async () => ({ ok: true as const }),
    onOpenPullRequest: async () => ({ ok: true as const }),
  };
  const build = (over: Partial<ChatBuildView>): ChatBuildView => ({
    feature: 'demo',
    node: 'build-done',
    interrupted: false,
    docs: BUILD,
    pausedBy: null,
    revisionsLeft: 2,
    models: null,
    onSeeEverySteps: () => undefined,
    onChoice: async () => ({ ok: true as const }),
    ship: null,
    review,
    ...over,
  });
  const chat = (ticket: boolean, b: ChatBuildView): string =>
    render(
      createElement(ChatView, {
        items: items(ticket),
        build: b,
        skipped: 0,
        readOnly: false,
        sessionKey: 's',
        live: null,
        openCard: null,
        onAnswer: () => undefined,
      }),
    );

  it('draws the time and cost on the three cards', () => {
    const markup = chat(
      true,
      build({ usage: view(PRICED), featureTotal: total({ tokens: 5, cost: 580_000_000 }) }),
    );
    expect(markup).toContain('6 min 40 s · $0.31');
    expect(markup).toContain('Build total 6 min 40 s · $0.31');
    expect(markup).toContain('32 minutes from ticket to push · $0.58');
  });

  it('says "from start to push" when the session did not start from a ticket', () => {
    const markup = chat(false, build({ usage: view(PRICED), featureTotal: PRICED }));
    expect(markup).toContain('32 minutes from start to push · $0.31');
  });

  it('draws no time and cost line for a build with no records', () => {
    for (const none of [
      {},
      { usage: null, featureTotal: null },
      { usage: view(null), featureTotal: total({}) },
    ]) {
      const markup = chat(true, build(none));
      expect(markup).not.toContain('build-card__usage');
      expect(markup).not.toContain('Build total');
      expect(markup).not.toContain('shipped-card__sub');
    }
  });

  it('reads the span of the session from its first item to the last approval', () => {
    expect(sessionSpanOf(items(true))).toEqual({ ms: 32 * MIN, fromTicket: true });
    expect(sessionSpanOf(items(false))).toEqual({ ms: 32 * MIN, fromTicket: false });
    expect(sessionSpanOf(items(true).slice(0, 3))).toBeNull();
    expect(sessionSpanOf([])).toBeNull();
  });
});

describe('the Builds page facts (G7)', () => {
  const TASKS: BuildTasks = {
    rows: [],
    done: 0,
    total: 0,
    rounds: { current: 2, limit: 3 },
    specVersion: 2,
    issuesLeft: 0,
  };
  const page = (usage: UsageView | null | undefined): string => {
    const props: BuildsViewProps = {
      feature: 'demo',
      node: 'implementing',
      ticket: '',
      opensIssue: false,
      branch: null,
      tasks: TASKS,
      ledgerText: '# Build ledger\n',
      unreachable: false,
      loaded: true,
      refusal: null,
      ledgerOpen: false,
      onBackToChat: () => undefined,
      onOpenTicket: () => undefined,
      onOpenLedger: () => undefined,
      onCloseLedger: () => undefined,
      ...(usage === undefined ? {} : { usage }),
    };
    return render(createElement(BuildsView, props));
  };

  it('shows Elapsed and Cost above Rounds', () => {
    const markup = page(view(PRICED));
    expect(markup).toContain(
      '<dt>Elapsed</dt><dd>6 min 40 s</dd><dt>Cost</dt><dd>$0.31</dd><dt>Rounds</dt>',
    );
  });

  it('shows the cost with the unpriced tokens, or the tokens alone', () => {
    expect(page(view(PARTLY))).toContain('<dd>$0.31 + 12.4k tokens</dd>');
    expect(page(view(UNPRICED))).toContain('<dt>Cost</dt><dd>12.4k tokens</dd>');
  });

  it('shows a dash for each when there is nothing to show', () => {
    for (const usage of [undefined, null, view(null), view(total({}))]) {
      expect(page(usage)).toContain('<dt>Elapsed</dt><dd>—</dd><dt>Cost</dt><dd>—</dd>');
    }
    expect(usageFactsOf(null)).toEqual({ elapsed: '—', cost: '—' });
  });

  it('counts the elapsed time up while a step runs', () => {
    expect(usageFactsOf(view(total({ tokens: 1, cost: 1, workMs: 60_000 }), 0, 30_000))).toEqual({
      elapsed: '1 min 30 s',
      cost: '<$0.01',
    });
  });
});

describe('a private server shows tokens only (AC7)', () => {
  const record = (kind: 'private-server' | 'server' | 'hosted', model: string): RequestRecord => {
    const counts = {
      inputTokens: 1000,
      outputTokens: 200,
      cacheReadTokens: 0,
      cacheWriteTokens: 0,
    };
    return {
      kind: 'request',
      at: 1,
      project: PROJECT,
      feature: 'demo',
      session: null,
      build: BUILD_ID,
      job: 'writer',
      providerId: 'p',
      providerKind: kind,
      model,
      ...counts,
      cost: costOfRequest(kind, model, counts),
    };
  };
  const step: StepRecord = {
    kind: 'step',
    at: 2,
    project: PROJECT,
    feature: 'demo',
    build: BUILD_ID,
    job: 'writer',
    ms: 90_000,
  };

  it('even when its model name is in the table', () => {
    const t = totalOf([record('private-server', 'gpt-4o'), step]);
    expect(buildCard(view(t))).toContain('1 min 30 s · 1.2k tokens');
    expect(buildCard(view(t))).not.toContain('$');
    expect(page2(t)).toContain('<dt>Cost</dt><dd>1.2k tokens</dd>');
  });

  it('and a model with no known price shows no cost either', () => {
    const t = totalOf([record('server', 'qwen3.8-flash-next-nothink'), step]);
    expect(buildCard(view(t))).not.toContain('$');
    expect(buildCard(view(t))).toContain('1.2k tokens');
  });

  it('while a server that is not private shows the cost when the name matches', () => {
    expect(buildCard(view(totalOf([record('server', 'gpt-4o'), step])))).toContain('$0.01');
  });

  function page2(t: UsageTotal): string {
    return usageFactsOf(view(t)).cost === ''
      ? ''
      : `<dt>Cost</dt><dd>${usageFactsOf(view(t)).cost}</dd>`;
  }
});
