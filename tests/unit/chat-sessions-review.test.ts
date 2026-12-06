// The review result's session lines (p6-review-and-ship, D60): the build-finished event and the approved-result and
// marked-done receipts, with their fixed texts and tones, and the parsers that read them.

import { describe, expect, it } from 'vitest';
import {
  BUILD_EVENT_NAMES,
  BUILD_EVENT_TEXTS,
  RECEIPT_TEXTS,
  parseEventLine,
  parseReceiptLine,
} from '../../src/shared/chat-sessions';

describe('the build-finished event (D60)', () => {
  it('has the fixed text and is one of the build event names', () => {
    expect(BUILD_EVENT_NAMES).toContain('build-finished');
    expect(BUILD_EVENT_TEXTS['build-finished']).toBe('Build finished');
  });

  it('reads an event line of build-finished, and drops an unknown event name', () => {
    expect(
      parseEventLine({ kind: 'event', event: 'build-finished', feature: 'p6-x', at: 5 }),
    ).toEqual({ ok: true, value: { event: 'build-finished', feature: 'p6-x', at: 5 } });
    expect(
      parseEventLine({ kind: 'event', event: 'build-shipped', feature: 'p6-x', at: 5 }).ok,
    ).toBe(false);
  });
});

describe('the ship receipts (D60)', () => {
  it('has the approved-result text in amber and the marked-done text in green', () => {
    expect(RECEIPT_TEXTS['approved-result']).toEqual({
      text: 'Approved the result',
      tone: 'amber',
    });
    expect(RECEIPT_TEXTS['marked-done']).toEqual({ text: 'Marked as done', tone: 'green' });
  });

  it('reads a receipt line of each, and drops an unknown receipt', () => {
    for (const receipt of ['approved-result', 'marked-done'] as const) {
      expect(parseReceiptLine({ kind: 'receipt', receipt, feature: 'p6-x', at: 5 })).toEqual({
        ok: true,
        value: { receipt, feature: 'p6-x', at: 5 },
      });
    }
    expect(
      parseReceiptLine({ kind: 'receipt', receipt: 'shipped', feature: 'p6-x', at: 5 }).ok,
    ).toBe(false);
  });
});
