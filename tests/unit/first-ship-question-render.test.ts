import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import {
  FIRST_SHIP_TEXTS,
  FirstShipQuestion,
} from '../../src/renderer/workspace/FirstShipQuestion';
import { ShippedCard } from '../../src/renderer/workspace/ShippedCard';

// The first-ship question on the shipped card (p9-pilot-metrics, AC4, T7). The question is drawn only after main says it is
// open, which happens in an effect, so the static markup holds no question; the answers and the once-only rule are the
// main side's (tests/unit/pilot-calls.test.ts) and the e2e's.

const noop = async () => ({ ok: true as const });

describe('the first-ship question (AC4)', () => {
  it('draws nothing until main says the question is open', () => {
    const html = renderToStaticMarkup(
      createElement(FirstShipQuestion, { project: 'p', feature: 'f' }),
    );
    expect(html).toBe('');
  });

  it('leaves the question off a shipped card that has no project', () => {
    const html = renderToStaticMarkup(
      createElement(ShippedCard, {
        feature: 'p9-pilot-metrics',
        followUps: [],
        branch: null,
        onCopyTicket: noop,
        onStartNextFeature: noop,
        onOpenPullRequest: noop,
      }),
    );
    expect(html).not.toContain(FIRST_SHIP_TEXTS.question);
    expect(html).toContain('p9-pilot-metrics shipped');
  });

  it('has the question and its three answers as the PRD words them', () => {
    expect(FIRST_SHIP_TEXTS.question).toBe('Did you need help or the docs to ship this?');
    expect([FIRST_SHIP_TEXTS.yes, FIRST_SHIP_TEXTS.no, FIRST_SHIP_TEXTS.skip]).toEqual([
      'Yes',
      'No',
      'Skip',
    ]);
  });
});
