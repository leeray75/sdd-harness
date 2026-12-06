import { describe, expect, it } from 'vitest';
import {
  BUILD_REASONS,
  MAX_REVISIONS,
  parseBuildPauseRequest,
  parseBuildResumeRequest,
  parseBuildStartRequest,
} from '../../src/shared/build-run';
import { CHAT_REASONS } from '../../src/shared/chat-sessions';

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
