// The Activity log's stylesheet (p7-activity-log, AC7): tokens only (no hex colour, no rgb or hsl), the pressed filter is
// drawn from its aria-pressed state, and every control has a visible focus ring. The file is read as text, so the check
// holds for any later edit.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const css = readFileSync(
  fileURLToPath(new URL('../../src/renderer/builds/ActivityLog.css', import.meta.url)),
  'utf8',
);

describe('the Activity log stylesheet (AC7)', () => {
  it('names no hex colour and no rgb or hsl colour: tokens only', () => {
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).not.toMatch(/\b(?:rgb|hsl)a?\(/);
  });

  it('draws the pressed filter from aria-pressed, with the selected tokens', () => {
    expect(css).toMatch(
      /\.activity-log__filter\[aria-pressed='true'\]\s*\{[^}]*background:\s*var\(--accent-selected\)[^}]*color:\s*var\(--accent-selected-text\)/,
    );
  });

  it('gives every filter button and the list a visible focus ring', () => {
    expect(css).toMatch(
      /\.activity-log__filter:focus-visible,\s*\.activity-log__list:focus-visible\s*\{[^}]*outline:\s*2px solid var\(--accent\)/,
    );
  });

  it('draws the rule and failed lines in the rule colour token', () => {
    expect(css).toMatch(
      /\.activity-log__line--bad \.activity-log__text,\s*\.activity-log__line--rule \.activity-log__text\s*\{\s*color:\s*var\(--red-text\)/,
    );
  });

  it('sets the time in the mono font', () => {
    expect(css).toMatch(/\.activity-log__time\s*\{[^}]*font-family:\s*var\(--font-mono\)/);
  });
});
