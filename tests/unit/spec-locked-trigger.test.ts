import { describe, expect, it } from 'vitest';
import { specLockedTrigger } from '../../src/main/sessions/spec-locked';

// The spec-locked trigger (p5-chat-blocks, D53, Design §6): once per approval, and never on the first value seen.

function run(values: Array<{ feature: string | null; approval: string }>): string[] {
  const appended: string[] = [];
  const trigger = specLockedTrigger((feature) => appended.push(feature));
  for (const value of values) trigger(value);
  return appended;
}

describe('specLockedTrigger (D53)', () => {
  it('appends once when an approval appears after a draft', () => {
    expect(
      run([
        { feature: 'p5-a', approval: 'draft' },
        { feature: 'p5-a', approval: 'approved' },
      ]),
    ).toEqual(['p5-a']);
  });

  it('does not append on the first value, even when it is already approved', () => {
    expect(run([{ feature: 'p5-a', approval: 'approved' }])).toEqual([]);
  });

  it('does not append again while the approval stays approved', () => {
    expect(
      run([
        { feature: 'p5-a', approval: 'draft' },
        { feature: 'p5-a', approval: 'approved' },
        { feature: 'p5-a', approval: 'approved' },
      ]),
    ).toEqual(['p5-a']);
  });

  it('appends again when an approval goes away and comes back', () => {
    expect(
      run([
        { feature: 'p5-a', approval: 'draft' },
        { feature: 'p5-a', approval: 'approved' },
        { feature: 'p5-a', approval: 'changed' },
        { feature: 'p5-a', approval: 'approved' },
      ]),
    ).toEqual(['p5-a', 'p5-a']);
  });

  it('appends for a new feature that is approved while another is current', () => {
    expect(
      run([
        { feature: 'p5-a', approval: 'draft' },
        { feature: 'p5-b', approval: 'approved' },
      ]),
    ).toEqual(['p5-b']);
  });

  it('never appends for no feature, and an approval that goes away adds nothing', () => {
    expect(
      run([
        { feature: null, approval: 'none' },
        { feature: 'p5-a', approval: 'draft' },
        { feature: 'p5-a', approval: 'none' },
      ]),
    ).toEqual([]);
  });
});
