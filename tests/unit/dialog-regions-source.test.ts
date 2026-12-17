import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The dialogs' own status regions (p9-accessibility, G5, AC5). ServerDialog reads the document while it renders, so it is checked
// as source here (node config, no DOM); the Add provider dialog is checked by render in add-server-wizard.test.ts.

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('the SSH server dialog has its status region from the opening (G5)', () => {
  it('the region is the first child of the dialog, before the panels', () => {
    const source = read('src/renderer/projects/add/ServerDialog.tsx');
    const dialogStart = source.indexOf('<dialog');
    const region = source.indexOf('<p role="status" className="sr-only">', dialogStart);
    const firstPanel = source.indexOf("{panel === 'details'", dialogStart);
    expect(dialogStart).toBeGreaterThan(-1);
    expect(region).toBeGreaterThan(dialogStart);
    expect(region).toBeLessThan(firstPanel);
  });

  it('the visible lines are hidden from screen readers, so each text is read once', () => {
    const source = read('src/renderer/projects/add/ServerDialog.tsx');
    expect(source).toMatch(/className="server-dialog__text" aria-hidden="true"/);
    expect(source).toMatch(/<p aria-hidden="true">\{signIn\}<\/p>/);
  });
});
