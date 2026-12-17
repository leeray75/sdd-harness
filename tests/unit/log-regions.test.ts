import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ActivityLog, keyedLines } from '../../src/renderer/builds/ActivityLog';
import type { ActivityRecord } from '../../src/shared/build-activity';

// The logs (p9-accessibility, G6, AC6). A live region reads only what is added to it, so: the Activity log is a log region that
// is there before its lines; a new line gets a key from its record, so the lines before it keep theirs; and the region is new when
// the page's first read ends or the filter changes (checked as source in log-regions-source.test.ts, and live in the e2e).

const AT = new Date(2026, 11, 9, 9, 5, 7).toISOString();

function toolRecord(target: string): ActivityRecord {
  return { kind: 'tool', at: AT, job: 'writer', tool: 'read_file', target, allowed: true };
}

describe('the Activity log region (G6, AC6)', () => {
  it('is a log region with no lines before the first record, holding the empty text', () => {
    const html = renderToStaticMarkup(createElement(ActivityLog, { records: [] }));
    expect(html).toMatch(/<div role="log" aria-label="Activity" class="activity-log__region">/);
    expect(html).toMatch(/<div role="log"[^>]*><p class="activity-log__empty">/);
    expect(html).not.toContain('<li');
  });

  it('holds the list inside the log region, with the list still focusable', () => {
    const html = renderToStaticMarkup(
      createElement(ActivityLog, { records: [toolRecord('SPECS.md')] }),
    );
    expect(html).toMatch(/<div role="log"[^>]*>\s*<ol[^>]*tabindex="0"/);
    expect(html).toContain('<li');
  });

  it('gives a new line a key from its record, and the lines before it keep theirs', () => {
    const first = toolRecord('a.md');
    const second = toolRecord('b.md');
    const before = keyedLines([first], 'all');
    const after = keyedLines([first, second], 'all');
    expect(after[0]?.key).toBe(before[0]?.key);
    expect(after).toHaveLength(2);
    expect(after[1]?.key).not.toBe(after[0]?.key);
  });

  it('keeps the keys of the lines that stay when old lines drop off the start', () => {
    const first = toolRecord('a.md');
    const second = toolRecord('b.md');
    const full = keyedLines([first, second], 'all');
    const dropped = keyedLines([second], 'all');
    expect(dropped[0]?.key).toBe(full[1]?.key);
  });

  it('gives two identical records two different keys', () => {
    const same = toolRecord('a.md');
    const keys = keyedLines([same, same], 'all').map((item) => item.key);
    expect(new Set(keys).size).toBe(2);
  });

  it('draws the same markup whether or not the first read has ended (the key is not in the markup)', () => {
    const records = [toolRecord('a.md')];
    const waiting = renderToStaticMarkup(createElement(ActivityLog, { records, read: false }));
    const read = renderToStaticMarkup(createElement(ActivityLog, { records, read: true }));
    expect(waiting).toBe(read);
  });
});
