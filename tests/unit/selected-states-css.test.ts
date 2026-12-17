import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The selected states keep their fill on hover (p9-states, T7, G1, AC2 style part). Node-only: reads the stylesheets as text.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const controls = readFileSync(join(root, 'src', 'renderer', 'styles', 'controls.css'), 'utf8');
const workspace = readFileSync(join(root, 'src', 'renderer', 'workspace', 'Workspace.css'), 'utf8');

describe('a selected control keeps its fill on hover and press (G1, AC2)', () => {
  it('gives the selected Workspace row its own hover, 6% lighter, in accent/soft', () => {
    expect(controls).toMatch(
      /\.ws-item--active:hover:not\(:disabled\):not\(\[aria-disabled='true'\]\),\s*\.ws-history__item--active:hover[^{]*\{\s*background: color-mix\(in srgb, var\(--accent-soft\) 94%, white\);/,
    );
    expect(controls).toMatch(
      /\.ws-item--active:active:not\(:disabled\):not\(\[aria-disabled='true'\]\),\s*\.ws-history__item--active:active[^{]*\{\s*background: color-mix\(in srgb, var\(--accent-soft\) 94%, black\);/,
    );
  });

  it('keeps the plain row hover off the selected row, and gives plain rows bg/raised', () => {
    // The sidebar's rows are in controls.css only, so Workspace.css keeps no hover rule for them.
    expect(workspace).not.toMatch(/\.ws-item:hover/);
    expect(controls).toMatch(
      /\.ws-item:hover:not\(:disabled\):not\(\[aria-disabled='true'\]\):not\(\.ws-item--active\)/,
    );
  });

  it('gives the selected document tab its own hover', () => {
    expect(controls).toMatch(/\.docs-tab--selected:hover:not\(:disabled\)/);
  });

  it('gives a pressed filter its own hover and press', () => {
    expect(controls).toMatch(/\.projects__filter\[aria-pressed='true'\]:hover:not\(:disabled\)/);
    expect(controls).toMatch(
      /\.activity-log__filter\[aria-pressed='true'\]:active:not\(:disabled\)/,
    );
  });
});
