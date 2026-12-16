import { describe, expect, it } from 'vitest';
import { DOC_TEXTS } from '../../src/shared/documents-pane';
import { reconnectOutcomeOf, unreachableBannerOf } from '../../src/shared/builds-reconnect';

// Builds' unreachable banner and its Reconnect (p9-states, G7, AC8): which read shows the banner, and what a Reconnect answer does.
// The page reads its documents again after a Reconnect that worked, so the banner goes once the read is good (O3).

describe('which read shows the banner (G7)', () => {
  it('shows it for an unreachable project, with the read failing for that reason', () => {
    expect(unreachableBannerOf(true, DOC_TEXTS.unreachable)).toBe(true);
  });

  it('does not show it for another failure, or for a read that worked', () => {
    expect(unreachableBannerOf(true, DOC_TEXTS.request)).toBe(false);
    expect(unreachableBannerOf(true, 'The build could not be read.')).toBe(false);
    expect(unreachableBannerOf(false, null)).toBe(false);
  });
});

describe('what a Reconnect answer does (AC8)', () => {
  it('a Reconnect that worked reads the documents again and clears any refusal', () => {
    expect(reconnectOutcomeOf({ ok: true })).toEqual({ reload: true, refusal: null });
  });

  it('a refused Reconnect keeps its reason for the banner, and reads nothing', () => {
    expect(reconnectOutcomeOf({ ok: false, reason: 'The folder is still missing.' })).toEqual({
      reload: false,
      refusal: 'The folder is still missing.',
    });
  });

  it('after a good Reconnect the banner goes once the read comes back reachable', () => {
    const outcome = reconnectOutcomeOf({ ok: true });
    // The read that follows reports a reachable project: no unreachable failure, so no banner.
    expect(outcome.reload).toBe(true);
    expect(unreachableBannerOf(false, null)).toBe(false);
  });
});
