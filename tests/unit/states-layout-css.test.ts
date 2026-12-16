import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The base styles and the layout of the bars and the Workspace (p9-states, T1; G9, G10, AC10). The stylesheets are read as text:
// the dark scheme and scroll bars come from tokens, and a rule that must win is placed after the rule it overrides.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

function read(...parts: string[]): string {
  return readFileSync(join(root, ...parts), 'utf8');
}

/** The body of the first rule whose selector line starts with `selector`, or null. */
function ruleBody(css: string, selector: string): string | null {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) return null;
  const open = css.indexOf('{', start);
  const close = css.indexOf('}', open);
  return css.slice(open + 1, close);
}

describe('the dark scheme and the scroll bars (G9, AC10)', () => {
  const base = read('src', 'renderer', 'styles', 'base.css');

  it('sets color-scheme dark on the root', () => {
    expect(ruleBody(base, ':root')).toMatch(/color-scheme:\s*dark;/);
  });

  it('sets the scroll bar colours from tokens, and no hex colour', () => {
    const root = ruleBody(base, ':root') ?? '';
    expect(root).toMatch(/scrollbar-color:\s*var\(--border-strong\)\s+var\(--bg-rail\);/);
    expect(base).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});

describe('the Workspace has no padding and its rule wins (G10)', () => {
  const shell = read('src', 'renderer', 'shell', 'Shell.css');

  it('puts the flush rule after the main column rule, so its padding of 0 applies', () => {
    const general = shell.indexOf('.app-main {');
    const flush = shell.indexOf('.app-main--flush {');
    expect(general).toBeGreaterThan(-1);
    expect(flush).toBeGreaterThan(general);
    expect(ruleBody(shell, '.app-main--flush')).toMatch(/padding:\s*0;/);
  });
});

describe('the bars line up with the page (G10)', () => {
  const shell = read('src', 'renderer', 'shell', 'Shell.css');
  const usage = read('src', 'renderer', 'shell', 'UsageWarningBar.css');
  const projects = read('src', 'renderer', 'projects', 'ProjectsScreen.css');

  it('gives the No providers bar 12 px above and below and no side margin on the padded pages', () => {
    // 12 px below the title bar (the page's 22 px padding less 10 px) and 12 px above the next element (O2).
    expect(shell).toMatch(
      /\.app-main > \.no-providers,\s*\.app-main > \.usage-bar \{\s*margin:\s*calc\(var\(--space-12\) - var\(--space-22\)\) 0 var\(--space-12\);/,
    );
  });

  it('gives the budget bar the same margins on the padded pages', () => {
    // The budget bar's own margin is overridden by the page rule in Shell.css, which must win by specificity.
    expect(ruleBody(usage, '.usage-bar')).toMatch(/margin:\s*var\(--space-12\)\s+0;/);
    expect(shell).toMatch(/\.app-main > \.no-providers \+ \.usage-bar \{\s*margin-top:\s*0;/);
  });

  it('keeps 16 px from the edges on the Workspace and takes the header inset on Builds', () => {
    expect(shell).toMatch(
      /\.app-main--flush > \.no-providers,\s*\.app-main--flush > \.usage-bar \{\s*margin:\s*var\(--space-12\) var\(--space-16\);/,
    );
    expect(shell).toMatch(
      /\.app-main--builds > \.no-providers,\s*\.app-main--builds > \.usage-bar \{\s*margin:\s*calc\(var\(--space-12\) - var\(--space-22\)\) var\(--space-28\) var\(--space-12\);/,
    );
  });

  it('does not pull the Projects page over a bar above it', () => {
    expect(projects).toMatch(
      /\.no-providers ~ \.projects,\s*\.usage-bar ~ \.projects \{\s*margin-top:\s*0;/,
    );
  });
});

describe('the Workspace stretches under a bar instead of asking for 100%', () => {
  const workspace = read('src', 'renderer', 'workspace', 'Workspace.css');

  it('has no height: 100% on the page root', () => {
    expect(ruleBody(workspace, '.workspace') ?? '').not.toMatch(/height:\s*100%/);
  });
});
