import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ActivityLog, keyedLines } from '../../src/renderer/builds/ActivityLog';
import { PILOT_MARK_TEXTS, type PilotMarks } from '../../src/renderer/builds/pilot-marks';
import type { ActivityRecord } from '../../src/shared/build-activity';

// The Activity panel's mark (p9-pilot-metrics, AC7, T6): each refused line gets "Mark as wrongly blocked"; a marked line
// reads "Marked as wrongly blocked" with an Undo button; an allowed line gets no mark. Rendered to static markup; the click
// and the reload are the e2e's.

const REFUSED_AT = new Date(2026, 11, 9, 9, 5, 7).toISOString();
const ALLOWED_AT = new Date(2026, 11, 9, 9, 6, 7).toISOString();

const records: ActivityRecord[] = [
  {
    kind: 'tool',
    at: REFUSED_AT,
    job: 'writer',
    tool: 'run_command',
    target: 'rm',
    allowed: false,
    reason: 'denied by policy',
  },
  {
    kind: 'tool',
    at: ALLOWED_AT,
    job: 'writer',
    tool: 'read_file',
    target: 'SPECS.md',
    allowed: true,
  },
];

function marksOf(marked: readonly string[]): PilotMarks {
  return {
    marked: new Set(marked),
    setMark: () => undefined,
  };
}

describe('the Activity panel marks (AC7)', () => {
  it('offers the mark on a refused line only', () => {
    const html = renderToStaticMarkup(
      createElement(ActivityLog, { records, read: true, marks: marksOf([]) }),
    );
    expect(html).toContain(PILOT_MARK_TEXTS.mark);
    expect(html.split(PILOT_MARK_TEXTS.mark).length - 1).toBe(1);
    expect(html).not.toContain(PILOT_MARK_TEXTS.marked);
  });

  it('shows the marked state with Undo once the call is marked', () => {
    const html = renderToStaticMarkup(
      createElement(ActivityLog, { records, read: true, marks: marksOf([REFUSED_AT]) }),
    );
    expect(html).toContain(PILOT_MARK_TEXTS.marked);
    expect(html).toContain('>Undo<');
    expect(html).not.toContain(`>${PILOT_MARK_TEXTS.mark}<`);
  });

  it('draws no mark when the panel gets no marks', () => {
    const html = renderToStaticMarkup(createElement(ActivityLog, { records, read: true }));
    expect(html).not.toContain(PILOT_MARK_TEXTS.mark);
  });

  it('keys each refused line by its time, and gives an allowed line no time', () => {
    const lines = keyedLines(records, 'all');
    expect(lines.map((item) => item.refusedAt)).toEqual([REFUSED_AT, null]);
  });
});
