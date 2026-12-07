import { describe, expect, it } from 'vitest';
import { hasApprovalSinceBuild, type ChatItem } from '../../src/shared/chat-sessions';

// The approved-result receipt is saved once per build (p6-next-feature-and-walk, D60, AC6): hasApprovalSinceBuild reads
// the session's items and tells whether an approved-result receipt follows its last build-finished event.

const FEATURE = 'p6-demo';

const finished: ChatItem = { kind: 'event', event: 'build-finished', feature: FEATURE, at: 1 };
const failed: ChatItem = { kind: 'event', event: 'build-failed', feature: FEATURE, at: 2 };
const approved: ChatItem = { kind: 'receipt', receipt: 'approved-result', feature: FEATURE, at: 3 };
const started: ChatItem = { kind: 'receipt', receipt: 'started-build', feature: FEATURE, at: 0 };

describe('hasApprovalSinceBuild', () => {
  it('is false when no approval has been saved after the build', () => {
    expect(hasApprovalSinceBuild([])).toBe(false);
    expect(hasApprovalSinceBuild([started, finished])).toBe(false);
  });

  it('is true once an approved-result receipt follows the last build-finished line', () => {
    expect(hasApprovalSinceBuild([started, finished, approved])).toBe(true);
  });

  it('is true for Push again after a kept push failure, so the wrapper saves no second receipt', () => {
    // The first approval (a kept push failure) is saved; a second approve-result with no new build finds it and saves none.
    const afterKeptFailure = [started, finished, approved];
    expect(hasApprovalSinceBuild(afterKeptFailure)).toBe(true);
  });

  it('is false after Ask for changes and a new build, since the approval precedes the new build-finished line', () => {
    expect(hasApprovalSinceBuild([started, finished, approved, finished])).toBe(false);
  });

  it('is true again when an approval follows that new build', () => {
    expect(hasApprovalSinceBuild([started, finished, approved, finished, approved])).toBe(true);
  });

  it('ignores a failed build line, which is not a finished build', () => {
    expect(hasApprovalSinceBuild([started, failed, approved])).toBe(true);
    expect(hasApprovalSinceBuild([started, finished, approved, failed])).toBe(true);
  });

  it('is false when an approval exists only before the last build-finished line', () => {
    expect(hasApprovalSinceBuild([approved, finished])).toBe(false);
  });
});
