import { describe, expect, it } from 'vitest';
import {
  MAX_CARRY_CHARS,
  NEXT_FEATURE_TEXTS,
  PULL_REQUEST_URL_PATTERN,
  carrySummaryOf,
  goalOf,
  pullRequestUrl,
} from '../../src/shared/next-feature';

// The carried summary of a closed feature (p6-next-feature-and-walk, D61, AC1): the builder's lines in order, each only
// when its value is known, one line per value, the 1,500-character cap with its ellipsis line, and no throw on any input.

const FEATURE = 'p6-demo';
const SHA = '0123456789abcdef0123456789abcdef01234567';
const SPEC = [
  '---',
  'status: approved',
  '---',
  '',
  '# Spec',
  '',
  '## Goals',
  '',
  '- **G1:** Carry a short summary of the shipped feature.',
  '- **G2:** Keep the rest out.',
  '',
  '## Acceptance criteria',
  '',
  '- **AC1:** y',
].join('\n');

function summaryWith(options: {
  criteria?: Array<[string, string]>;
  runtime?: string[];
  open?: string[];
}): string {
  const rows = (options.criteria ?? [['AC1', 'pass']])
    .map(([id, result]) => `| ${id} | ${result} | evidence for ${id} |`)
    .join('\n');
  const bullets = (items: string[] | undefined) =>
    items === undefined || items.length === 0
      ? '- none'
      : items.map((item) => `- ${item}`).join('\n');
  return [
    `# Summary Report: ${FEATURE}`,
    'Outcome: Clean',
    '',
    '## Acceptance criteria',
    '| AC | Result | Evidence |',
    '| --- | --- | --- |',
    rows,
    '',
    '## Needs a runtime check',
    bullets(options.runtime),
    '',
    '## Open issues',
    bullets(options.open),
    '',
  ].join('\n');
}

describe('goalOf', () => {
  it('gives the first Goals bullet without its bold label', () => {
    expect(goalOf(SPEC)).toBe('Carry a short summary of the shipped feature.');
  });

  it('gives null for a missing spec, a missing Goals section or an empty first bullet', () => {
    expect(goalOf(null)).toBeNull();
    expect(goalOf('# Spec\n\nno goals here\n')).toBeNull();
    expect(goalOf('## Goals\n\n## Other\n- x\n')).toBeNull();
  });
});

describe('carrySummaryOf', () => {
  it('writes the lines in order: shipped, goal, commit on branch, criteria, follow-ups', () => {
    const text = carrySummaryOf({
      feature: FEATURE,
      summary: summaryWith({
        criteria: [
          ['AC1', 'pass'],
          ['AC2', 'fail'],
          ['AC3', 'pass'],
        ],
        runtime: ['Open the pane on WSL'],
        open: ['Follow the pull request link'],
      }),
      spec: SPEC,
      commit: SHA,
      branch: 'feature/p6-demo',
    });
    expect(text.split('\n')).toEqual([
      'p6-demo shipped.',
      'Goal: Carry a short summary of the shipped feature.',
      'Commit 0123456 on feature/p6-demo.',
      'Acceptance criteria: 2 of 3 pass.',
      'Follow-ups:',
      '- Open the pane on WSL',
      '- Follow the pull request link',
    ]);
  });

  it('writes only the lines whose values are known', () => {
    const text = carrySummaryOf({
      feature: FEATURE,
      summary: null,
      spec: null,
      commit: null,
      branch: null,
    });
    expect(text).toBe('p6-demo shipped.');
  });

  it('leaves the criteria line out when the summary reports none, and the commit when it is not a commit id', () => {
    const text = carrySummaryOf({
      feature: FEATURE,
      summary: '# Summary\n## Acceptance criteria\nnot reported\n',
      spec: null,
      commit: 'not-a-commit',
      branch: 'feature/x',
    });
    expect(text).toBe('p6-demo shipped.');
  });

  it('lists at most five follow-ups, the runtime checks first', () => {
    const text = carrySummaryOf({
      feature: FEATURE,
      summary: summaryWith({
        runtime: ['r1', 'r2', 'r3'],
        open: ['o1', 'o2', 'o3', 'o4'],
      }),
      spec: null,
      commit: null,
      branch: null,
    });
    const items = text.split('\n').filter((line) => line.startsWith('- '));
    expect(items).toEqual(['- r1', '- r2', '- r3', '- o1', '- o2']);
  });

  it('cuts every value to one line of at most 200 characters', () => {
    const long = 'word '.repeat(120);
    const text = carrySummaryOf({
      feature: FEATURE,
      summary: summaryWith({ runtime: [`line one\n${long}`] }),
      spec: `## Goals\n\n- **G1:** ${long}\n`,
      commit: SHA,
      branch: `feature/${'b'.repeat(300)}`,
    });
    for (const line of text.split('\n')) {
      expect(line.length).toBeLessThanOrEqual(200);
    }
    expect(text.split('\n').some((line) => line.includes('\n'))).toBe(false);
    expect(text.length).toBeLessThanOrEqual(MAX_CARRY_CHARS);
  });

  it('caps the text at MAX_CARRY_CHARS, drops follow-ups from the end, and adds an ellipsis line', () => {
    // Long head lines (the feature, the goal and the branch at 200 characters each) and five long follow-ups go past the cap.
    const followUps = Array.from({ length: 5 }, (_, index) => `${'x'.repeat(190)} ${index}`);
    const longFeature = 'f'.repeat(190);
    const text = carrySummaryOf({
      feature: longFeature,
      summary: summaryWith({ runtime: followUps.slice(0, 3), open: followUps.slice(3) }),
      spec: `## Goals\n\n- **G1:** ${'g'.repeat(190)}\n`,
      commit: SHA,
      branch: `feature/${'b'.repeat(190)}`,
    });
    expect(text.length).toBeLessThanOrEqual(MAX_CARRY_CHARS);
    const lines = text.split('\n');
    expect(lines.at(-1)).toBe('…');
    const kept = lines.filter((line) => line.startsWith('- ')).length;
    expect(kept).toBeGreaterThan(0);
    expect(kept).toBeLessThan(5);
  });

  it('keeps every follow-up when the text fits the cap', () => {
    const text = carrySummaryOf({
      feature: FEATURE,
      summary: summaryWith({ runtime: ['a', 'b', 'c', 'd', 'e'] }),
      spec: null,
      commit: null,
      branch: null,
    });
    expect(text.split('\n').at(-1)).toBe('- e');
    expect(text.includes('…')).toBe(false);
  });

  it('never throws, even on values of the wrong type', () => {
    const odd = [
      { feature: 1, summary: 42, spec: {}, commit: null, branch: null },
      { feature: FEATURE, summary: '\u0000', spec: '##', commit: '', branch: '' },
      { feature: FEATURE, summary: null, spec: null, commit: SHA, branch: '   ' },
    ] as unknown as Parameters<typeof carrySummaryOf>[0][];
    for (const input of odd) {
      expect(() => carrySummaryOf(input)).not.toThrow();
      expect(typeof carrySummaryOf(input)).toBe('string');
    }
    expect(() => carrySummaryOf(null as never)).not.toThrow();
  });
});

describe('pullRequestUrl and the refusal texts (D61)', () => {
  it('builds the page of a pushed branch, encoding each segment of the branch', () => {
    expect(pullRequestUrl('owner/repo', 'feature/p6-demo')).toBe(
      'https://github.com/owner/repo/pull/new/feature/p6-demo',
    );
    expect(pullRequestUrl('owner/repo', 'feature/a b')).toBe(
      'https://github.com/owner/repo/pull/new/feature/a%20b',
    );
  });

  it('gives null for a branch the pattern does not accept', () => {
    expect(pullRequestUrl('owner/repo', "feature/it's")).toBeNull();
  });

  it('matches the fixed pattern for the accepted URL', () => {
    expect(PULL_REQUEST_URL_PATTERN.test('https://github.com/a/b/pull/new/x/y.z')).toBe(true);
    expect(PULL_REQUEST_URL_PATTERN.test('https://evil.example/a/b/pull/new/x')).toBe(false);
  });

  it('names no path, branch or URL in its fixed texts', () => {
    expect(NEXT_FEATURE_TEXTS.reasons.notPushed).toBe('The branch has not been pushed yet');
    expect(NEXT_FEATURE_TEXTS.reasons.noRepo).toBe('This project has no GitHub repository');
    expect(NEXT_FEATURE_TEXTS.reasons.notClosed).toBe('This feature is not closed yet');
    expect(NEXT_FEATURE_TEXTS.reasons.noSummary).toBe('This feature has no summary to carry');
  });
});
