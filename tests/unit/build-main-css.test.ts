// The main column's stylesheet (p7-rounds-agents-issues, AC7): tokens only (no hex colour, no rgb or hsl), the spinner stops
// under prefers-reduced-motion, and the scrollable table has a visible focus ring. The file is read as text, so the check
// holds for any later edit.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  fileURLToPath(new URL('../../src/renderer/builds/BuildMain.css', import.meta.url)),
  'utf8',
);

describe('the main column stylesheet (AC7)', () => {
  it('names no hex colour and no rgb or hsl colour: tokens only', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/\b(?:rgb|hsl)a?\(/);
  });

  it('stops the spinner under prefers-reduced-motion', () => {
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.build-main__ring\s*\{\s*animation:\s*none;?\s*\}\s*\}/,
    );
  });

  it('gives the scrollable issues table a visible focus ring', () => {
    expect(css).toContain('.build-main__table-wrap:focus-visible');
    expect(css).toMatch(/\.build-main__table-wrap:focus-visible\s*\{[^}]*outline:/);
  });
});
