import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The busy Button's style, and the places that use it (p9-states, T3, G1, G5, AC6). These read files, so this file is node-only.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

describe('the busy style (G1, G5)', () => {
  const css = readFileSync(join(root, 'src', 'renderer', 'components', 'Button.css'), 'utf8');

  it('keeps the hover and pressed rules off an aria-disabled button', () => {
    const hovers = css.match(/:hover[^{]*\{/g) ?? [];
    const presses = css.match(/:active[^{]*\{/g) ?? [];
    expect(hovers.length).toBeGreaterThan(0);
    for (const rule of [...hovers, ...presses]) {
      expect(rule).toMatch(/\[aria-disabled='true'\]/);
    }
  });

  it('stops the spinner turning under prefers-reduced-motion', () => {
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\)\s*\{\s*\.button__spinner\s*\{\s*animation:\s*none;/,
    );
  });
});

describe('each place G5 names uses busy', () => {
  const sites: readonly [string, string][] = [
    ['the project card Reconnect', 'projects/ProjectCard.tsx'],
    ['the switcher Reconnect', 'workspace/ProjectSwitcher.tsx'],
    ['the Workspace banner Reconnect', 'workspace/WorkspaceScreen.tsx'],
    ['Test connection on the server form', 'models/AddServerWizard.tsx'],
    ['Test connection on Add provider', 'models/AddProviderDialog.tsx'],
    ['Test in step 3', 'models/TestAssign.tsx'],
    ['Refresh in the ticket list', 'workspace/StartScreen.tsx'],
    ['Check again in the wizard', 'projects/add/FolderStep.tsx'],
  ];
  for (const [name, source] of sites) {
    it(`uses busy for ${name}`, () => {
      const text = readFileSync(join(root, 'src', 'renderer', source), 'utf8');
      expect(text).toMatch(/busy=\{/);
    });
  }
});
