import { describe, expect, it } from 'vitest';
import {
  ACTIVITY_FILTER_LABELS,
  ACTIVITY_FILTERS,
  activityLinesOf,
  appText,
  clockOf,
  lineOf,
  matchesFilter,
  parseActivityRecord,
  type ActivityRecord,
  type AppEvent,
} from '../../src/shared/build-activity';

// The Build activity derivation (p7-activity-log, G6): the record types, the line derivation and the four filters. The
// times are built from local parts, so the H:MM:SS checks hold in any time zone.

const AT = new Date(2026, 11, 9, 9, 5, 7).toISOString();

function tool(over: Partial<Extract<ActivityRecord, { kind: 'tool' }>> = {}): ActivityRecord {
  return {
    kind: 'tool',
    at: AT,
    job: 'writer',
    tool: 'read_file',
    target: 'src/x.ts',
    allowed: true,
    ...over,
  } as ActivityRecord;
}

const revert: ActivityRecord = {
  kind: 'rule',
  rule: 'reverted',
  at: AT,
  job: 'writer',
  target: 'docs/specs/a/SPECS.md',
  action: 'restored',
};

const network: ActivityRecord = {
  kind: 'rule',
  rule: 'network',
  at: AT,
  job: 'writer',
  target: 'pnpm',
};

function app(event: AppEvent): ActivityRecord {
  return { kind: 'app', at: AT, job: null, event };
}

/** Every internal state id and event id of the workflow: none may appear in a line's text. */
const INTERNAL_IDS = [
  'spec-approved',
  'paused-for-revision',
  'build-done',
  'build-finished',
  'build-interrupted',
  'build-failed',
  'build-started',
  'build-stopped',
  'implementation-started',
  'review-round-started',
  'round-verdict',
  'change-round-started',
  'revision-started',
  'round-limit-reached',
  'spec-problem',
  'START_BUILD',
  'REVIEW_PASSED',
  'END_BUILD',
  'IMPLEMENTED',
  'implementing',
  'reviewing',
];

describe('the time of a line (G6)', () => {
  it('reads the local time as H:MM:SS', () => {
    expect(clockOf(AT)).toBe('9:05:07');
    expect(clockOf(new Date(2026, 0, 1, 23, 59, 0).toISOString())).toBe('23:59:00');
  });

  it('a value that is not a date reads as a dash pattern', () => {
    expect(clockOf('not a date')).toBe('--:--:--');
  });
});

describe('tool call texts (G6)', () => {
  it.each([
    [tool({ tool: 'read_file', target: 'SPECS.md' }), 'read SPECS.md', 'writer', 'normal'],
    [tool({ tool: 'list_files', target: 'src' }), 'listed src', 'writer', 'normal'],
    [tool({ tool: 'search_text', target: 'src' }), 'searched src', 'writer', 'normal'],
    [
      tool({ tool: 'write_file', target: 'tests/y.test.ts', created: true }),
      'created tests/y.test.ts',
      'writer',
      'normal',
    ],
    [tool({ tool: 'write_file', target: 'src/x.ts' }), 'wrote src/x.ts', 'writer', 'normal'],
    [tool({ tool: 'edit_file', target: 'src/x.ts' }), 'edited src/x.ts', 'writer', 'normal'],
    [tool({ tool: 'read_ticket', target: 'PROJ-482' }), 'read ticket PROJ-482', 'writer', 'normal'],
  ])('an allowed call reads its verb', (record, text, actor, tone) => {
    const line = lineOf(record);
    expect(line.text).toBe(text);
    expect(line.actor).toBe(actor);
    expect(line.tone).toBe(tone);
  });

  it('a command with no result yet reads "ran <program>" in the normal tone', () => {
    const line = lineOf(tool({ tool: 'run_command', target: 'pnpm', test: true }));
    expect(line).toEqual({ time: '9:05:07', actor: 'writer', text: 'ran pnpm', tone: 'normal' });
  });

  it('a passed command reads "· passed" in the good tone', () => {
    const line = lineOf(tool({ tool: 'run_command', target: 'pnpm', test: true, passed: true }));
    expect(line.text).toBe('ran pnpm · passed');
    expect(line.tone).toBe('good');
  });

  it('a failed command reads "· failed" in the bad tone', () => {
    const line = lineOf(tool({ tool: 'run_command', target: 'pnpm', passed: false }));
    expect(line.text).toBe('ran pnpm · failed');
    expect(line.tone).toBe('bad');
  });

  it('a reviewer call carries the reviewer as its actor', () => {
    expect(lineOf(tool({ job: 'reviewer', tool: 'read_file', target: 'SPECS.md' })).actor).toBe(
      'reviewer',
    );
  });
});

describe('a refused call (G6)', () => {
  it('reads "blocked: <job> tried to <verb> <target> (<reason>)" with the rule actor and tone', () => {
    const line = lineOf(
      tool({
        job: 'writer',
        tool: 'write_file',
        target: 'docs/specs/a/SPECS.md',
        allowed: false,
        reason: 'spec is locked',
      }),
    );
    expect(line).toEqual({
      time: '9:05:07',
      actor: 'rule',
      text: 'blocked: writer tried to write docs/specs/a/SPECS.md (spec is locked)',
      tone: 'rule',
    });
  });

  it('a refused command names its program', () => {
    const line = lineOf(
      tool({ tool: 'run_command', target: 'curl', allowed: false, reason: 'not on the allowlist' }),
    );
    expect(line.text).toBe('blocked: writer tried to run curl (not on the allowlist)');
  });

  it('a refused call of a name that is not a tool reads with the unknown-tool text', () => {
    const line = lineOf(
      tool({ tool: 'unknown', target: '-', allowed: false, reason: 'no such tool' }),
    );
    expect(line.text).toBe('blocked: writer tried to use an unknown tool (no such tool)');
  });

  it('a refused call with no reason uses the fallback reason', () => {
    const line = lineOf(tool({ tool: 'read_file', target: 'x', allowed: false }));
    expect(line.text).toBe('blocked: writer tried to read x (denied by policy)');
  });
});

describe('rule event texts (G6)', () => {
  it('a revert reads "reverted: <target> was <action> after a command" in the rule tone', () => {
    expect(lineOf(revert)).toEqual({
      time: '9:05:07',
      actor: 'rule',
      text: 'reverted: docs/specs/a/SPECS.md was restored after a command',
      tone: 'rule',
    });
  });

  it.each([
    ['restored', 'was restored'],
    ['re-created', 'was re-created'],
    ['deleted', 'was deleted'],
  ] as const)('a revert of %s reads "%s"', (action, words) => {
    const line = lineOf({ ...revert, action } as ActivityRecord);
    expect(line.text).toBe(`reverted: docs/specs/a/SPECS.md ${words} after a command`);
  });

  it('a proxy-only network event reads "network: <program> ran with proxy-only network"', () => {
    expect(lineOf(network)).toEqual({
      time: '9:05:07',
      actor: 'rule',
      text: 'network: pnpm ran with proxy-only network',
      tone: 'rule',
    });
  });
});

describe('app event texts (G6)', () => {
  it.each([
    [{ kind: 'build-started' } as AppEvent, 'build started'],
    [{ kind: 'implementation-started', mode: 1 } as AppEvent, 'implementation started'],
    [{ kind: 'implementation-started', mode: 2 } as AppEvent, 'fixes started'],
    [
      { kind: 'implementation-started', mode: 3 } as AppEvent,
      'implementation started after a spec revision',
    ],
    [{ kind: 'review-round-started', round: 2 } as AppEvent, 'round 2 review started'],
    [
      { kind: 'round-verdict', round: 2, passed: true, issues: 0 } as AppEvent,
      'round 2 review passed',
    ],
    [
      { kind: 'round-verdict', round: 2, passed: false, issues: 1 } as AppEvent,
      'round 2 found 1 issue',
    ],
    [
      { kind: 'round-verdict', round: 1, passed: false, issues: 3 } as AppEvent,
      'round 1 found 3 issues',
    ],
    [{ kind: 'paused', by: 'you' } as AppEvent, 'paused by you'],
    [{ kind: 'paused', by: 'spec-problem' } as AppEvent, 'paused for a spec problem'],
    [{ kind: 'resumed' } as AppEvent, 'resumed'],
    [{ kind: 'revision-started', revision: 2 } as AppEvent, 'spec revision 2 started'],
    [{ kind: 'round-limit-reached', round: 3 } as AppEvent, 'round limit reached'],
    [{ kind: 'build-done', clean: true } as AppEvent, 'build done · clean'],
    [{ kind: 'build-done', clean: false } as AppEvent, 'build done · open issues remain'],
    [{ kind: 'build-stopped' } as AppEvent, 'build stopped'],
    [{ kind: 'build-failed' } as AppEvent, 'build failed'],
    [{ kind: 'change-round-started', u: 1 } as AppEvent, 'change round 1 started'],
  ])('%j reads as a plain sentence', (event, text) => {
    expect(appText(event).text).toBe(text);
    expect(appText(event).tone).toBe('app');
    const line = lineOf(app(event));
    expect(line.actor).toBe('app');
    expect(line.tone).toBe('app');
    expect(line.text).toBe(text);
  });

  it('no line text holds an internal state id or event id', () => {
    const records: ActivityRecord[] = [
      tool(),
      tool({ tool: 'run_command', target: 'pnpm', passed: false, test: true }),
      tool({ allowed: false, reason: 'spec is locked', target: 'SPECS.md', tool: 'edit_file' }),
      revert,
      network,
      app({ kind: 'paused', by: 'spec-problem' }),
      app({ kind: 'build-done', clean: false }),
      app({ kind: 'round-verdict', round: 2, passed: false, issues: 1 }),
      app({ kind: 'build-started' }),
      app({ kind: 'build-failed' }),
    ];
    for (const record of records) {
      const text = lineOf(record).text;
      for (const id of INTERNAL_IDS) {
        expect(text, id).not.toContain(id);
      }
    }
  });
});

describe('the filters (G6)', () => {
  const records: ActivityRecord[] = [
    tool({ tool: 'read_file', target: 'SPECS.md' }),
    tool({ tool: 'write_file', target: 'src/x.ts', created: true }),
    tool({ tool: 'search_text', target: 'src' }),
    tool({ tool: 'run_command', target: 'pnpm', test: true, passed: true }),
    tool({ tool: 'run_command', target: 'pnpm', test: false }),
    tool({
      tool: 'edit_file',
      target: 'docs/specs/a/SPECS.md',
      allowed: false,
      reason: 'spec is locked',
    }),
    tool({ tool: 'run_command', target: 'curl', allowed: false, reason: 'not on the allowlist' }),
    revert,
    network,
    app({ kind: 'build-started' }),
  ];

  it('All shows every record', () => {
    expect(activityLinesOf(records, 'all')).toHaveLength(records.length);
  });

  it('Files shows the file tool calls, allowed or refused, and no command', () => {
    const lines = activityLinesOf(records, 'files');
    expect(lines.map((line) => line.text)).toEqual([
      'read SPECS.md',
      'created src/x.ts',
      'searched src',
      'blocked: writer tried to edit docs/specs/a/SPECS.md (spec is locked)',
    ]);
  });

  it('Tests shows the test commands only', () => {
    expect(activityLinesOf(records, 'tests').map((line) => line.text)).toEqual([
      'ran pnpm · passed',
    ]);
  });

  it('Rules shows the refused calls, the reverts and the proxy-only network events', () => {
    expect(activityLinesOf(records, 'rules').map((line) => line.tone)).toEqual([
      'rule',
      'rule',
      'rule',
      'rule',
    ]);
    expect(activityLinesOf(records, 'rules')).toHaveLength(4);
  });

  it('app events show under All only', () => {
    const app1 = app({ kind: 'resumed' });
    for (const filter of ['files', 'tests', 'rules'] as const) {
      expect(matchesFilter(app1, filter)).toBe(false);
    }
    expect(matchesFilter(app1, 'all')).toBe(true);
  });

  it('has four filters with their labels, in order', () => {
    expect(ACTIVITY_FILTERS).toEqual(['all', 'files', 'tests', 'rules']);
    expect(ACTIVITY_FILTER_LABELS).toEqual({
      all: 'All',
      files: 'Files',
      tests: 'Tests',
      rules: 'Rules',
    });
  });
});

describe('parseActivityRecord (the store reads a line through it)', () => {
  it('accepts each of the four record shapes', () => {
    expect(
      parseActivityRecord(tool({ tool: 'run_command', target: 'pnpm', test: true, passed: true })),
    ).not.toBeNull();
    expect(parseActivityRecord(tool({ allowed: false, reason: 'x' }))).not.toBeNull();
    expect(parseActivityRecord(revert)).not.toBeNull();
    expect(parseActivityRecord(network)).not.toBeNull();
    expect(
      parseActivityRecord(app({ kind: 'round-verdict', round: 1, passed: false, issues: 2 })),
    ).not.toBeNull();
  });

  it('refuses a record with an unknown tool, job, revert action, or app kind', () => {
    expect(parseActivityRecord({ ...tool(), tool: 'shell' })).toBeNull();
    expect(parseActivityRecord({ ...tool(), job: 'planner' })).toBeNull();
    expect(parseActivityRecord({ ...revert, action: 'moved' })).toBeNull();
    expect(
      parseActivityRecord({ kind: 'app', at: AT, job: null, event: { kind: 'state-x' } }),
    ).toBeNull();
  });

  it('refuses a refused call with no reason, a bad time and a flag that is not a boolean', () => {
    expect(parseActivityRecord({ ...tool(), allowed: false })).toBeNull();
    expect(parseActivityRecord({ ...tool(), at: 'yesterday' })).toBeNull();
    expect(parseActivityRecord({ ...tool(), test: 'yes' })).toBeNull();
  });

  it('refuses a target with a control character or over its cut', () => {
    expect(parseActivityRecord({ ...tool(), target: 'a\u0001b' })).toBeNull();
    expect(parseActivityRecord({ ...tool(), target: 'x'.repeat(202) })).toBeNull();
  });

  it('refuses a value that is not an object', () => {
    expect(parseActivityRecord('line')).toBeNull();
    expect(parseActivityRecord(null)).toBeNull();
  });
});
