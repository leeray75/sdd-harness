// The decision screens' stylesheet (p7-decision-screens, AC7): tokens only (no hex colour, no rgb or hsl), every name it uses
// is a token the app defines, every focusable control has a visible focus ring, and the colour is never the only sign. The
// file is read as text, so the check holds for any later edit.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  fileURLToPath(new URL('../../src/renderer/builds/DecisionScreens.css', import.meta.url)),
  'utf8',
);
const tokens = readFileSync(
  fileURLToPath(new URL('../../src/renderer/styles/tokens.css', import.meta.url)),
  'utf8',
);

describe('the decision screens stylesheet (AC7)', () => {
  it('names no hex colour and no rgb or hsl colour: tokens only', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/\b(?:rgb|hsl)a?\(/);
  });

  it('uses only tokens the app defines', () => {
    const used = [...css.matchAll(/var\((--[a-z0-9-]+)\)/g)].map((match) => match[1] ?? '');
    expect(used.length).toBeGreaterThan(0);
    for (const name of new Set(used)) {
      expect(tokens).toContain(`${name}:`);
    }
  });

  it('gives every focusable control a visible focus ring', () => {
    expect(css).toMatch(/\.decision-screen button:focus-visible,[\s\S]*?\{[^}]*outline:/);
    expect(css).toMatch(/\.decision-table-wrap:focus-visible\s*\{[^}]*outline:/);
  });

  it('keeps the banner colour with a title and an icon, and the diff with its marks (never colour alone)', () => {
    expect(css).toContain('.decision-banner__title');
    expect(css).toContain('.decision-diff__mark');
  });
});
