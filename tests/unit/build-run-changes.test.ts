// parseBuildChangesRequest (p6-review-and-ship, D60): the exact shape of Ask for changes and its item limits.

import { describe, expect, it } from 'vitest';
import {
  BUILD_REASONS,
  CHANGE_ITEMS_MAX,
  CHANGE_ITEM_MAX_CHARS,
  parseBuildChangesRequest,
} from '../../src/shared/build-run';

const PROJECT = '0b8f7a3e-2c4d-4e5f-8a9b-1c2d3e4f5a6b';
const base = { project: PROJECT, feature: 'p6-demo', items: ['Fix the label'] };

describe('parseBuildChangesRequest (D60)', () => {
  it('accepts exactly project, feature and items, and trims each item', () => {
    expect(parseBuildChangesRequest({ ...base, items: [' a ', 'b'] })).toEqual({
      ok: true,
      value: { project: PROJECT, feature: 'p6-demo', items: ['a', 'b'] },
    });
  });

  it('accepts 20 items and 500 characters, and refuses 21 items or 501 characters', () => {
    expect(CHANGE_ITEMS_MAX).toBe(20);
    expect(CHANGE_ITEM_MAX_CHARS).toBe(500);
    const twenty = Array.from({ length: 20 }, (_, index) => `change ${index}`);
    expect(parseBuildChangesRequest({ ...base, items: twenty }).ok).toBe(true);
    expect(parseBuildChangesRequest({ ...base, items: [...twenty, 'one more'] })).toEqual({
      ok: false,
      reason: BUILD_REASONS.request,
    });
    expect(parseBuildChangesRequest({ ...base, items: ['x'.repeat(500)] }).ok).toBe(true);
    expect(parseBuildChangesRequest({ ...base, items: ['x'.repeat(501)] })).toEqual({
      ok: false,
      reason: BUILD_REASONS.request,
    });
  });

  it('refuses an empty list, a blank item, a non-string item, and a value that is not a list', () => {
    for (const items of [[], ['   '], [42], 'one', null]) {
      expect(parseBuildChangesRequest({ ...base, items })).toEqual({
        ok: false,
        reason: BUILD_REASONS.request,
      });
    }
  });

  it('refuses an extra key, a missing key, and a bad project or feature', () => {
    expect(parseBuildChangesRequest({ ...base, extra: 1 }).ok).toBe(false);
    expect(parseBuildChangesRequest({ project: PROJECT, feature: 'p6-demo' }).ok).toBe(false);
    expect(parseBuildChangesRequest({ ...base, project: 'nope' }).ok).toBe(false);
    expect(parseBuildChangesRequest({ ...base, feature: 'Not A Slug' }).ok).toBe(false);
  });

  it('never echoes an item in its reason', () => {
    const secret = 'secret note text';
    const result = parseBuildChangesRequest({ ...base, items: [secret + 'x'.repeat(600)] });
    expect(result.ok).toBe(false);
    expect(JSON.stringify(result)).not.toContain(secret);
  });
});
