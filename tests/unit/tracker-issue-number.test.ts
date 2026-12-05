// The issue number a SPECS.md ticket names (p6-stepper-and-header, AC7): issueNumberFor in src/shared/tracker.ts.
// It accepts exactly `<n>`, `#<n>` and `<owner>/<name>#<n>` for the project's repository, and null for anything else.

import { describe, expect, it } from 'vitest';
import { issueNumberFor } from '../../src/shared/tracker';

const REPO = 'acme/widgets';

describe('issueNumberFor (AC7)', () => {
  it('accepts the three forms for the project repository', () => {
    expect(issueNumberFor('7', REPO)).toBe(7);
    expect(issueNumberFor('#7', REPO)).toBe(7);
    expect(issueNumberFor('acme/widgets#7', REPO)).toBe(7);
  });

  it('ignores the case of the owner and the name', () => {
    expect(issueNumberFor('ACME/Widgets#7', REPO)).toBe(7);
    expect(issueNumberFor('acme/WIDGETS#7', 'Acme/widgets')).toBe(7);
  });

  it('returns null for another repository', () => {
    expect(issueNumberFor('other/widgets#7', REPO)).toBeNull();
    expect(issueNumberFor('acme/gadgets#7', REPO)).toBeNull();
  });

  it('returns null for a leading zero, and for too many digits', () => {
    expect(issueNumberFor('07', REPO)).toBeNull();
    expect(issueNumberFor('#07', REPO)).toBeNull();
    expect(issueNumberFor('acme/widgets#07', REPO)).toBeNull();
    expect(issueNumberFor('12345678901', REPO)).toBeNull();
    expect(issueNumberFor('1234567890', REPO)).toBe(1234567890);
  });

  it('returns null for a zero, a sign, a decimal and a word', () => {
    expect(issueNumberFor('0', REPO)).toBeNull();
    expect(issueNumberFor('-7', REPO)).toBeNull();
    expect(issueNumberFor('7.5', REPO)).toBeNull();
    expect(issueNumberFor('PROJ-482', REPO)).toBeNull();
    expect(issueNumberFor('', REPO)).toBeNull();
  });

  it('returns null when there is no repository', () => {
    expect(issueNumberFor('acme/widgets#7', null)).toBeNull();
    expect(issueNumberFor('7', null)).toBeNull();
  });

  it('trims the ticket, and gives null for whitespace inside it', () => {
    expect(issueNumberFor('  7  ', REPO)).toBe(7);
    expect(issueNumberFor('# 7', REPO)).toBeNull();
    expect(issueNumberFor('acme/widgets # 7', REPO)).toBeNull();
  });

  it('returns null for text after the number', () => {
    expect(issueNumberFor('7 is done', REPO)).toBeNull();
    expect(issueNumberFor('acme/widgets#7 extra', REPO)).toBeNull();
    expect(issueNumberFor('7#8', REPO)).toBeNull();
    expect(issueNumberFor('acme/widgets##7', REPO)).toBeNull();
  });
});
