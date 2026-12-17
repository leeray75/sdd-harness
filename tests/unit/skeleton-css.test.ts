import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The skeleton's style (p9-states, T2, AC5): the 200 ms wait with no movement, and tokens only. Node-only, since it reads the file.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const css = readFileSync(join(root, 'src', 'renderer', 'components', 'Skeleton.css'), 'utf8');

describe('the skeleton style (AC5)', () => {
  it('shows the bars after 200 ms through a delayed animation, with no movement', () => {
    expect(css).toMatch(/animation:\s*skeleton-show\s+0s\s+linear\s+200ms\s+forwards;/);
    expect(css).not.toMatch(/transform|translate/);
  });

  it('does not turn the wait off under prefers-reduced-motion', () => {
    expect(css).not.toMatch(/prefers-reduced-motion/);
  });

  it('uses tokens for every colour, and no hex', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).toMatch(/background:\s*var\(--bg-chip\)/);
  });
});
