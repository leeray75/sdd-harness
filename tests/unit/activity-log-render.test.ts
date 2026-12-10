// The Activity log of the Builds page (p7-activity-log, AC5, AC7), rendered to static markup: the heading, the Filter group
// of four buttons with aria-pressed, the lines with their tones, the rule lines with the actor word "rule" and a
// "blocked:" or "reverted:" text, and both empty states. The filter buttons' clicks and the scroll are the e2e's.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ActivityLog, activityEmptyText } from '../../src/renderer/builds/ActivityLog';
import type { ActivityRecord } from '../../src/shared/build-activity';

const AT = new Date(2026, 11, 9, 9, 5, 7).toISOString();

const records: ActivityRecord[] = [
  { kind: 'app', at: AT, job: null, event: { kind: 'build-started' } },
  { kind: 'tool', at: AT, job: 'writer', tool: 'read_file', target: 'SPECS.md', allowed: true },
  {
    kind: 'tool',
    at: AT,
    job: 'writer',
    tool: 'run_command',
    target: 'pnpm',
    allowed: true,
    test: true,
    passed: true,
  },
  {
    kind: 'tool',
    at: AT,
    job: 'writer',
    tool: 'run_command',
    target: 'pnpm',
    allowed: true,
    test: true,
    passed: false,
  },
  {
    kind: 'tool',
    at: AT,
    job: 'writer',
    tool: 'edit_file',
    target: 'docs/specs/f/SPECS.md',
    allowed: false,
    reason: 'spec is locked',
  },
  { kind: 'rule', rule: 'reverted', at: AT, job: 'writer', target: 'SPECS.md', action: 'restored' },
];

function markupOf(props: {
  records: ActivityRecord[];
  initialFilter?: 'all' | 'files' | 'tests' | 'rules';
}) {
  return renderToStaticMarkup(createElement(ActivityLog, props));
}

describe('the Activity log markup (G7, AC7)', () => {
  it('draws the heading and a labelled Filter group of four real buttons, All pressed', () => {
    const html = markupOf({ records });
    expect(html).toContain('>Activity</h2>');
    expect(html).toMatch(/<div role="group" aria-label="Filter"/);
    const buttons = html.match(/<button[^>]*>[^<]*<\/button>/g) ?? [];
    expect(buttons).toHaveLength(4);
    expect(buttons[0]).toContain('aria-pressed="true"');
    expect(buttons[0]).toContain('>All</button>');
    expect(buttons[1]).toContain('aria-pressed="false"');
    expect(buttons[1]).toContain('>Files</button>');
    expect(buttons[2]).toContain('>Tests</button>');
    expect(buttons[3]).toContain('>Rules</button>');
    for (const button of buttons) expect(button).toContain('type="button"');
  });

  it('draws the lines as an ordered list with the time, the actor word and the text', () => {
    const html = markupOf({ records });
    expect(html).toMatch(/<ol [^>]*class="activity-log__list"/);
    expect(html).toContain('<span class="activity-log__time">9:05:07</span>');
    expect(html).toContain('<span class="activity-log__actor">writer</span>');
    expect(html).toContain('<span class="activity-log__text">read SPECS.md</span>');
  });

  it('draws each tone with its own class: normal, good, bad, rule and app', () => {
    const html = markupOf({ records });
    for (const tone of ['normal', 'good', 'bad', 'rule', 'app']) {
      expect(html, tone).toContain(`activity-log__line--${tone}`);
    }
    expect(html).toContain('ran pnpm · passed');
    expect(html).toContain('ran pnpm · failed');
    expect(html).toContain('build started');
  });

  it('draws a refused call and a revert as rule lines, with the actor word and the blocked or reverted text', () => {
    const html = markupOf({ records });
    expect(html).toContain(
      '<span class="activity-log__actor">rule</span> <span class="activity-log__text">blocked: writer tried to edit docs/specs/f/SPECS.md (spec is locked)</span>',
    );
    expect(html).toContain(
      '<span class="activity-log__actor">rule</span> <span class="activity-log__text">reverted: SPECS.md was restored after a command</span>',
    );
  });
});

describe('the filters (G6, AC5)', () => {
  it('the Files filter is pressed and shows the file lines only', () => {
    const html = markupOf({ records, initialFilter: 'files' });
    const pressed = html.match(/<button[^>]*aria-pressed="true"[^>]*>[^<]*<\/button>/g) ?? [];
    expect(pressed).toHaveLength(1);
    expect(pressed[0]).toContain('>Files</button>');
    expect(html).toContain('read SPECS.md');
    expect(html).toContain('blocked: writer tried to edit');
    expect(html).not.toContain('ran pnpm');
    expect(html).not.toContain('build started');
  });

  it('the Tests filter is pressed and shows the test commands only', () => {
    const html = markupOf({ records, initialFilter: 'tests' });
    expect(html).toContain('>Tests</button>');
    expect(html).toContain('ran pnpm · passed');
    expect(html).toContain('ran pnpm · failed');
    expect(html).not.toContain('read SPECS.md');
    expect(html).not.toContain('build started');
  });

  it('the Rules filter is pressed and shows the refused calls and the reverts', () => {
    const html = markupOf({ records, initialFilter: 'rules' });
    expect(html).toContain('blocked: writer tried to edit');
    expect(html).toContain('reverted: SPECS.md was restored after a command');
    expect(html).not.toContain('ran pnpm');
    expect(html).not.toContain('read SPECS.md');
  });
});

describe('the empty states (G7)', () => {
  it('says "No activity yet." with no records', () => {
    const html = markupOf({ records: [] });
    expect(html).toContain('<p class="activity-log__empty">No activity yet.</p>');
    expect(html).not.toContain('<ol ');
  });

  it('says "Nothing in this filter yet." when the filter in view matches none', () => {
    const html = markupOf({
      records: [{ kind: 'app', at: AT, job: null, event: { kind: 'resumed' } }],
      initialFilter: 'tests',
    });
    expect(html).toContain('<p class="activity-log__empty">Nothing in this filter yet.</p>');
  });

  it('chooses the empty text from the record count alone', () => {
    expect(activityEmptyText(0)).toBe('No activity yet.');
    expect(activityEmptyText(3)).toBe('Nothing in this filter yet.');
  });
});
