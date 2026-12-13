import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The stylesheets of the time and cost lines (p9-usage-tracking, T8, AC9): dark theme tokens only. The files are read as text,
// so the check holds for any later edit.

describe('the stylesheets name no colour of their own (AC9)', () => {
  it('use tokens only in the card and page stylesheets this work touched', () => {
    for (const file of [
      'src/renderer/workspace/BuildCard.css',
      'src/renderer/workspace/ReviewResultCard.css',
      'src/renderer/workspace/ShippedCard.css',
      'src/renderer/builds/BuildsPage.css',
    ]) {
      const css = readFileSync(fileURLToPath(new URL(`../../${file}`, import.meta.url)), 'utf8');
      expect(css, file).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
      expect(css, file).not.toMatch(/\b(?:rgb|hsl)a?\(/);
    }
  });
});
