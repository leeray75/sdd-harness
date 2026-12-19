import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { UpdateBar, updateNotesOf } from '../../src/renderer/shell/UpdateBar';
import { WhatsNewDialog } from '../../src/renderer/shell/WhatsNewDialog';
import { UpdatesSection } from '../../src/renderer/models/UpdatesSection';
import {
  barOf,
  lastCheckedTextOf,
  NOT_CHECKED_TEXT,
  type UpdateSnapshot,
} from '../../src/shared/app-update';

// The update bar and What's new (p9-auto-update, G2 to G4, AC6). The bar's two states, its buttons and its sentence; the
// notes are text only, so markup in them is escaped and never rendered.

function snapshot(state: UpdateSnapshot['state']): UpdateSnapshot {
  return {
    state,
    mode: state.kind === 'ready' ? 'in-place' : 'notify',
    currentVersion: '0.1.0',
    unpackaged: false,
    autoCheck: true,
    lastCheckedAt: null,
  };
}

describe('the update bar (AC6)', () => {
  it("offers Restart to update and What's new and Dismiss in the ready state", () => {
    const view = barOf(snapshot({ kind: 'ready', version: '0.2.0', notes: 'Fixes' }), null);
    expect(view).not.toBeNull();
    const markup = renderToStaticMarkup(
      createElement(UpdateBar, { view: view!, notes: 'Fixes', onDismiss: () => undefined }),
    );
    expect(markup).toContain('Version 0.2.0 is ready. Restart to update.');
    expect(markup).toContain('>Restart to update<');
    expect(markup).not.toContain('Open release page');
    expect(markup).toContain('>Dismiss<');
    expect(markup).toContain('update-bar');
  });

  it("offers Open release page and What's new and Dismiss in the available state", () => {
    const view = barOf(snapshot({ kind: 'available', version: '0.3.0', notes: '' }), null);
    const markup = renderToStaticMarkup(
      createElement(UpdateBar, { view: view!, notes: '', onDismiss: () => undefined }),
    );
    expect(markup).toContain('Version 0.3.0 is available.');
    expect(markup).toContain('>Open release page<');
    expect(markup).not.toContain('Restart to update');
  });

  it('shows no bar for a dismissed version', () => {
    expect(barOf(snapshot({ kind: 'ready', version: '0.2.0', notes: '' }), '0.2.0')).toBeNull();
  });
});

describe("What's new (AC6)", () => {
  it('reads the notes as text: markup in them is escaped, never rendered', () => {
    const markup = renderToStaticMarkup(
      createElement(WhatsNewDialog, {
        version: '0.2.0',
        notes: 'Fine <img src=x onerror="alert(1)"> & more',
        onClose: () => undefined,
      }),
    );
    expect(markup).toContain('&lt;img src=x onerror=&quot;alert(1)&quot;&gt;');
    expect(markup).not.toContain('<img');
    expect(markup).toContain('role="region"');
    expect(markup).toContain('Release notes');
  });

  it('names the version in its title', () => {
    const markup = renderToStaticMarkup(
      createElement(WhatsNewDialog, { version: '0.2.0', notes: 'x', onClose: () => undefined }),
    );
    expect(markup).toContain('0.2.0');
  });
});

describe('the notes of a state (AC2)', () => {
  it('gives the notes of an offered version and nothing else', () => {
    expect(updateNotesOf({ kind: 'ready', version: '0.2.0', notes: 'n' })).toBe('n');
    expect(updateNotesOf({ kind: 'available', version: '0.2.0', notes: 'm' })).toBe('m');
    expect(updateNotesOf({ kind: 'none' })).toBeNull();
    expect(updateNotesOf({ kind: 'error' })).toBeNull();
  });
});

describe('the Updates section (AC7)', () => {
  it('draws a real checkbox with its label, the Check now button and the not-checked line', () => {
    const markup = renderToStaticMarkup(createElement(UpdatesSection));
    expect(markup).toContain('>Updates<');
    expect(markup).toMatch(
      /<label class="updates__check"><input type="checkbox"[^>]*\/><span>Check for updates automatically<\/span><\/label>/,
    );
    expect(markup).toContain('>Check now<');
    expect(markup).toContain(NOT_CHECKED_TEXT);
  });

  it('gives the last-check line a time only after a check has finished', () => {
    expect(lastCheckedTextOf(null)).toBe('Not checked yet');
    expect(lastCheckedTextOf(1_700_000_000_000)).toMatch(/^Last checked .+/);
  });
});
