import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The action menu's wiring as source (p9-accessibility, G3, G4, O2, O7). The shortcut and the dialog's events need the window, so
// these are checked as text here (node config, no DOM); the live behaviour is checked in tests/e2e/accessibility.spec.ts.

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('the shortcut and the open-dialog rule (G4, O2)', () => {
  const app = read('src/renderer/App.tsx');

  it('listens for K beside P and N', () => {
    expect(app).toMatch(/key !== 'p' && key !== 'n' && key !== 'k'/);
  });

  it('toggles the menu from the state: K closes an open menu, and opens one when no dialog is open', () => {
    expect(app).toMatch(
      /if \(modalIsOpen\(\) && !menuOpenRef\.current\) return;\s*event\.preventDefault\(\);\s*setMenuOpen\(!\(menuOpenRef\.current && modalIsOpen\(\)\)\);/,
    );
  });

  it('asks the modal rule before P and N act, and before the menu opens', () => {
    const guard = app.indexOf('if (modalIsOpen()) return;');
    const page = app.indexOf("setPage('workspace');\n      setCommand(key === 'p'");
    expect(guard).toBeGreaterThan(-1);
    expect(guard).toBeLessThan(page);
  });
});

describe('the menu dialog (O2, O7)', () => {
  const menu = read('src/renderer/shell/ActionMenu.tsx');

  it('handles cancel (Esc) by the state: stopped, and the parent is told', () => {
    expect(menu).toMatch(/onCancel=\{onDialogCancel\}/);
    expect(menu).toMatch(/event\.preventDefault\(\);\s*onClose\(\);/);
  });

  it('does not listen to the native close event, which would undo a reopen', () => {
    expect(menu).not.toMatch(/onClose=\{onClose\}/);
  });

  it('closes on a backdrop click only when the press started on the backdrop too (O15)', () => {
    expect(menu).toMatch(/onPointerDown=\{onDialogPress\}/);
    expect(menu).toMatch(/if \(started && event\.target === dialogRef\.current\) onClose\(\);/);
  });

  it('takes the active option by the pointer moving, not by its mere presence (O7)', () => {
    expect(menu).toMatch(/onMouseMove=\{\(\) => \{/);
    expect(menu).not.toMatch(/onMouseEnter/);
  });
});
