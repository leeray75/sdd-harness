import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { ActionMenu, NO_MATCH_TEXT } from '../../src/renderer/shell/ActionMenu';
import { MODAL_SELECTOR, modalIsOpen } from '../../src/renderer/shell/modal-open';

// The action menu's render (p9-accessibility, G3, G4, AC3): the dialog's name, the search field as a combobox over the listbox,
// the active option named by aria-activedescendant, the status region in the dialog from its opening, and the shortcut that
// opens the menu and the rule for open dialogs. The filter, the keys and the focus are the e2e's (live behaviour).

function markup(): string {
  return renderToStaticMarkup(
    createElement(ActionMenu, {
      projectId: null,
      mac: false,
      onClose: () => undefined,
      onRun: () => undefined,
    }),
  );
}

describe('the action menu markup (G3, AC3)', () => {
  const html = markup();

  it('is a native dialog named Actions', () => {
    expect(html).toMatch(/<dialog[^>]*class="action-menu"[^>]*aria-label="Actions"/);
  });

  it('has a labelled search field that is a combobox controlling the list', () => {
    expect(html).toContain('>Search actions</label>');
    expect(html).toMatch(/<input[^>]*role="combobox"/);
    expect(html).toMatch(/<input[^>]*aria-autocomplete="list"/);
    expect(html).toMatch(/<input[^>]*aria-expanded="true"/);
    expect(html).toMatch(/<input[^>]*aria-controls="([^"]+)"/);
  });

  it('names the first option as active, and the list is a listbox with the options', () => {
    const controls = /aria-controls="([^"]+)"/.exec(html)?.[1];
    const active = /aria-activedescendant="([^"]+)"/.exec(html)?.[1];
    expect(controls).toBeDefined();
    expect(html).toMatch(new RegExp(`<ul id="${controls}" role="listbox" aria-label="Actions"`));
    expect(active).toMatch(/-option-0$/);
    expect(html).toMatch(new RegExp(`<li id="${active}" role="option" aria-selected="true"`));
    // Ten entries with no project and no read yet: the five pages, New feature, Switch project, Add project, Export pilot report and Check for updates.
    expect(html.match(/role="option"/g)).toHaveLength(10);
  });

  it('draws the status region in the dialog, empty while there is a match', () => {
    expect(html).toContain('<p role="status" class="action-menu__status"></p>');
    expect(html).not.toContain(NO_MATCH_TEXT);
  });

  it('draws the shortcut text on New feature and Switch project only', () => {
    expect(html).toContain('>Ctrl+N</kbd>');
    expect(html).toContain('>Ctrl+P</kbd>');
    expect(html.match(/<kbd/g)).toHaveLength(2);
  });

  it('draws the entries in the menu order', () => {
    const labels = [...html.matchAll(/<span class="action-menu__text">([^<]+)<\/span>/g)].map(
      (m) => m[1],
    );
    expect(labels).toEqual([
      'Go to Workspace',
      'Go to Builds',
      'Go to Projects',
      'Go to Models and agents',
      'Go to Usage and budgets',
      'New feature',
      'Switch project',
      'Add project',
      'Export pilot report',
      'Check for updates',
    ]);
  });

  it('gives the no-match text its own name, for the status region to hold', () => {
    expect(NO_MATCH_TEXT).toBe('No actions match');
  });
});

describe('the shortcut and the open-dialog rule (G4, AC4)', () => {
  it('finds a native open dialog and an aria-modal element, and nothing else', () => {
    const found = (selector: string) =>
      selector === MODAL_SELECTOR ? { tagName: 'DIALOG' } : null;
    expect(
      modalIsOpen({ querySelector: found } as unknown as Pick<ParentNode, 'querySelector'>),
    ).toBe(true);
    expect(
      modalIsOpen({ querySelector: () => null } as unknown as Pick<ParentNode, 'querySelector'>),
    ).toBe(false);
    expect(MODAL_SELECTOR).toBe('dialog[open], [aria-modal="true"]');
  });
});
// The App's wiring of the shortcut is checked as source in action-menu-source.test.ts (node config: it reads files).
