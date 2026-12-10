import { describe, expect, it } from 'vitest';
import {
  BUILD_REASONS,
  MAX_REVISIONS,
  parseBuildPauseRequest,
  parseBuildResumeRequest,
  parseBuildStartRequest,
  specProblemDetailOf,
  specProblemOf,
} from '../../src/shared/build-run';
import { CHAT_REASONS } from '../../src/shared/chat-sessions';
import { specProblemFieldsOf } from '../../src/shared/build-docs';

// The build requests' parsers (p6-build-start, D59): exactly the keys of each request, a project id, a feature slug,
// and a known choice. Each refusal has the one fixed text of the request.

const PROJECT = '0b8f7a3e-2c4d-4e5f-8a9b-1c2d3e4f5a6b';

describe('the build requests (D59)', () => {
  it('accepts { project, feature } for Start build and Pause, and gives exactly those two', () => {
    const request = { project: PROJECT, feature: 'p6-build-start' };
    expect(parseBuildStartRequest(request)).toEqual({ ok: true, value: request });
    expect(parseBuildPauseRequest(request)).toEqual({ ok: true, value: request });
  });

  it('refuses an extra key, a missing key, a bad project and a bad slug', () => {
    const refused = { ok: false, reason: CHAT_REASONS.request };
    expect(parseBuildStartRequest({ project: PROJECT, feature: 'p6', extra: 1 })).toEqual(refused);
    expect(parseBuildStartRequest({ project: PROJECT })).toEqual(refused);
    expect(parseBuildStartRequest({ project: 'not-an-id', feature: 'p6' })).toEqual(refused);
    expect(parseBuildPauseRequest({ project: PROJECT, feature: 'Bad Slug' })).toEqual(refused);
  });

  it('refuses a value that is not a plain object', () => {
    const refused = { ok: false, reason: CHAT_REASONS.request };
    for (const value of [null, 'x', ['a'], 7, undefined]) {
      expect(parseBuildStartRequest(value)).toEqual(refused);
    }
  });

  it('accepts a known choice on resume, and refuses any other', () => {
    for (const choice of ['continue', 'revise', 'stop']) {
      expect(parseBuildResumeRequest({ project: PROJECT, feature: 'p6', choice })).toEqual({
        ok: true,
        value: { project: PROJECT, feature: 'p6', choice },
      });
    }
    const refused = { ok: false, reason: CHAT_REASONS.request };
    expect(parseBuildResumeRequest({ project: PROJECT, feature: 'p6', choice: 'later' })).toEqual(
      refused,
    );
    expect(parseBuildResumeRequest({ project: PROJECT, feature: 'p6' })).toEqual(refused);
  });
});

describe('the build reasons (D59)', () => {
  it('has the fixed texts of the refusals the calls give', () => {
    expect(BUILD_REASONS.running).toBe('A build is already running for this feature');
    expect(BUILD_REASONS.notRunning).toBe('No build is running for this feature');
    expect(BUILD_REASONS.noProject).toBe(CHAT_REASONS.noProject);
    expect(BUILD_REASONS.request).toBe(CHAT_REASONS.request);
  });

  it('keeps the revision cap at two', () => {
    expect(MAX_REVISIONS).toBe(2);
  });
});

// The spec problem record's reader and the writer's tolerant parse (D63).
describe('the spec problem reader (D63)', () => {
  const WITH_FIELDS = [
    '## Spec problems',
    '',
    '- revision 1, reviewer, round 1: "R1-2: contradictory (spec line: \\"x\\")" (user chose: revise)',
    '  spec text: "the limit is 3 or 4"',
    '  conflicts with: "SPECS.md line 5"',
    '  suggestion: "name one value"',
    '',
    '## Carried findings',
    '',
    'none',
    '',
  ].join('\n');

  it('returns the last problem with its three fields', () => {
    expect(specProblemDetailOf(WITH_FIELDS)).toEqual({
      problem: 'R1-2: contradictory (spec line: \\"x\\")',
      step: 'reviewer, round 1',
      specText: 'the limit is 3 or 4',
      source: 'SPECS.md line 5',
      suggestion: 'name one value',
    });
  });

  it('keeps specProblemOf behaviour: the quoted problem text of the last line', () => {
    expect(specProblemOf(WITH_FIELDS)).toBe('R1-2: contradictory (spec line: \\"x\\")');
    expect(specProblemOf(null)).toBeNull();
    expect(specProblemOf('## Spec problems\n\nnone\n')).toBeNull();
  });

  it('reads an old ledger with no sub-lines, with the fields empty', () => {
    const old =
      '## Spec problems\n\n- revision 2, writer, Mode 1: "the spec is silent"\n\n## Carried findings\n';
    expect(specProblemDetailOf(old)).toEqual({
      problem: 'the spec is silent',
      step: 'writer, Mode 1',
      specText: '',
      source: '',
      suggestion: '',
    });
  });

  it('ignores a sub-line under another line, and a sub-line with no problem line above it', () => {
    const stray = [
      '## Spec problems',
      '',
      '  spec text: "orphan"',
      '- revision 1, writer, Mode 1: "first"',
      '- revision 2, writer, Mode 1: "second"',
      '  suggestion: "for the second"',
      '  spec text: "lost"',
      'stray text',
      '  conflicts with: "not a sub-line of anything here"',
      '',
    ].join('\n');
    expect(specProblemDetailOf(stray)).toEqual({
      problem: 'second',
      step: 'writer, Mode 1',
      specText: 'lost',
      source: 'not a sub-line of anything here',
      suggestion: 'for the second',
    });
  });
});

describe('the writer line parse (D63)', () => {
  it('reads the quoted spec text, the conflicts-with source and the candidates', () => {
    expect(
      specProblemFieldsOf(
        'NEEDS-SPEC-CHANGE in T2: "the gate allows two files" conflicts with src/gate.ts rule: "max one file". Candidates: a; b.',
      ),
    ).toEqual({
      specText: 'the gate allows two files',
      source: 'src/gate.ts rule',
      suggestion: 'a; b.',
    });
  });

  it('gives each field its own reading, and empty strings when none is named', () => {
    expect(specProblemFieldsOf('NEEDS-SPEC-CHANGE in T2: "a spec line"')).toEqual({
      specText: 'a spec line',
      source: '',
      suggestion: '',
    });
    expect(specProblemFieldsOf('NEEDS-SPEC-CHANGE in T2: the gate is unclear')).toEqual({
      specText: '',
      source: '',
      suggestion: '',
    });
  });
});
