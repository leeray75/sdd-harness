import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The stylesheets of the offline state (p8-backup-switch-over, G6, G7, AC7): the red uses the red tokens, every colour is a
// token (no hex), and nothing hides the global focus ring of styles/base.css. The renderings are in offline-ui.test.ts.

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const cssOf = (...parts: string[]): string =>
  readFileSync(join(ROOT, 'src', 'renderer', ...parts), 'utf8');

describe('the red agent card', () => {
  it('uses the red panel tokens and no hex colour', () => {
    const css = cssOf('builds', 'BuildMain.css');
    expect(css).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    expect(css).toMatch(/\.build-main__agent--offline\s*\{[^}]*var\(--red-panel\)/);
    expect(css).toMatch(/\.build-main__agent--offline\s*\{[^}]*var\(--red-panel-border\)/);
  });
});

describe('the Models button', () => {
  const css = cssOf('workspace', 'Workspace.css');
  const buttonCss = css.slice(css.indexOf('.models-button {'), css.indexOf('.workspace__title {'));

  it('uses the red tokens for offline, and tokens only', () => {
    const block = /\.models-button--offline\s*\{[^}]*\}/.exec(css)?.[0] ?? '';
    expect(block).toContain('var(--red-panel-border)');
    expect(block).toContain('var(--red-text)');
    expect(buttonCss.length).toBeGreaterThan(100);
    expect(buttonCss).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it('leaves the global focus ring in place', () => {
    const base = readFileSync(join(ROOT, 'src', 'renderer', 'styles', 'base.css'), 'utf8');
    expect(base).toMatch(/:focus-visible\s*\{[^}]*outline/);
    expect(buttonCss).not.toMatch(/outline:\s*(none|0)/);
  });
});
