import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The Builds side panel at full height (p9-accessibility, G10, AC10). The page cancels the main area's padding the way Projects
// does, so the side panel reaches the top, bottom and right edges of the main area; a bar above the page sits in the main area's
// 28 px, and the page starts below it. The style rules are read as text.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (...parts: string[]) => readFileSync(join(root, ...parts), 'utf8');

/** The body of the first rule whose selector starts `selector {`, or null. */
function ruleBody(css: string, selector: string): string | null {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) return null;
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

describe('the Builds side panel is full height (G10, AC10)', () => {
  const builds = read('src', 'renderer', 'builds', 'BuildsPage.css');
  const shell = read('src', 'renderer', 'shell', 'Shell.css');
  const app = read('src', 'renderer', 'App.tsx');

  it('cancels the main area padding on the page root: 22 px top and bottom, 28 px at the sides', () => {
    expect(ruleBody(builds, '.builds-page')).toMatch(
      /margin:\s*calc\(var\(--space-22\) \* -1\) calc\(var\(--space-28\) \* -1\);/,
    );
  });

  it('keeps the root row stretched, so the side panel is as tall as the page', () => {
    expect(ruleBody(builds, '.builds-page')).toMatch(/align-items:\s*stretch;/);
    expect(ruleBody(builds, '.builds-page__side')).not.toMatch(/margin|height:/);
  });

  it('starts the page below a bar above it, instead of pulling over the bar', () => {
    expect(builds).toMatch(
      /\.no-providers ~ \.builds-page,\s*\.usage-bar ~ \.builds-page \{\s*margin-top:\s*0;/,
    );
  });

  it('takes the bars at the main area 28 px: the Builds rule and the app-main--builds class are gone', () => {
    expect(shell).not.toMatch(/app-main--builds/);
    expect(app).not.toMatch(/app-main--builds/);
    expect(app).toMatch(
      /export function mainClassOf\(page: Page\): string \{\s*if \(page === 'workspace'\) return 'app-main app-main--flush';\s*return 'app-main';\s*\}/,
    );
  });

  it('lets a long build scroll in the main area, and never shrinks the page below its content', () => {
    expect(ruleBody(builds, '.builds-page')).toMatch(/flex:\s*1 0 auto;/);
    expect(ruleBody(shell, '.app-main')).toMatch(/overflow:\s*auto;/);
  });
});
