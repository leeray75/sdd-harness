import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The document tab's pulse (p9-states, T8, G8, AC9): it runs once, its timer matches the run, and the tab row leaves room for the
// 6 px ring inside its scroll box without moving the row. Node-only: it reads the stylesheet and the component as text.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const css = readFileSync(join(root, 'src', 'renderer', 'workspace', 'DocumentsPane.css'), 'utf8');
const tsx = readFileSync(join(root, 'src', 'renderer', 'workspace', 'DocumentsPane.tsx'), 'utf8');

describe('the document tab pulse (G8, AC9)', () => {
  it('runs once for 0.6 s', () => {
    expect(css).toMatch(/\.docs-tab--pulse \{\s*animation: docs-pulse 0.6s ease-out 1;/);
    expect(css).not.toMatch(/docs-pulse 0\.6s ease-out 2/);
  });

  it('clears the pulse after the same 600 ms', () => {
    expect(tsx).toMatch(/const PULSE_MS = 600;/);
  });

  it('gives the tab row 6 px of room inside its scroll box, with an equal negative margin', () => {
    const rule = css.match(/\.docs-tabs \{[^}]*\}/)?.[0] ?? '';
    expect(rule).toMatch(/padding: var\(--space-6\);/);
    expect(rule).toMatch(/margin: calc\(var\(--space-6\) \* -1\)/);
  });
});
