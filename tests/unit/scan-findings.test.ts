import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The scan's other findings (p9-accessibility, G9, AC9): the chat's scroll area takes the focus and has a name; the documents
// pane's preview and the reader's body have a role that allows their name; the "writing" pill has no aria-label; and
// aria-describedby and aria-controls name only elements that are on the page. The markup is read from the source, since the
// components need the document to render; the e2e scan (tests/e2e/accessibility.spec.ts) checks them live.

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('G9: the names and roles of the scan findings', () => {
  it("the chat's scroll area takes the focus and has a region name", () => {
    const source = read('src/renderer/workspace/ChatView.tsx');
    const at = source.indexOf('className="chat__scroll"');
    expect(at).toBeGreaterThan(-1);
    const tag = source.slice(at, source.indexOf('>', at));
    expect(tag).toContain('role="region"');
    // Named apart from the section "Chat" that holds it, so the name is unique (O6).
    expect(tag).toContain('aria-label="Chat messages"');
    expect(tag).toContain('tabIndex={0}');
  });

  it('the "writing" pill has no aria-label, its text is enough', () => {
    const source = read('src/renderer/workspace/ChatView.tsx');
    expect(source).toContain('<span className="chat-msg__pill">');
    expect(source).not.toMatch(/aria-label="writing"/);
  });

  it("the documents pane's preview and the reader's body have a role that allows their name", () => {
    const pane = read('src/renderer/workspace/DocumentsPane.tsx');
    const preview = pane.slice(
      pane.indexOf('className="docs-preview__body"') - 200,
      pane.indexOf('className="docs-preview__body"') + 200,
    );
    expect(preview).toContain('role="region"');
    expect(preview).toContain('aria-label={`${tab.name} preview`}');

    const reader = read('src/renderer/workspace/DocReader.tsx');
    const body = reader.slice(
      reader.indexOf('className="docs-reader__body"'),
      reader.indexOf('className="docs-reader__body"') + 200,
    );
    expect(body).toContain('role="region"');
    expect(body).toContain('aria-label={`${title} full text`}');
  });

  it('the repository field of the Connect GitHub Issues dialog names only a hint that is drawn', () => {
    const source = read('src/renderer/projects/TrackerDialog.tsx');
    expect(source).toMatch(/repoSourceText\(\) === null\s*\?\s*undefined\s*:\s*repoHintId/);
    expect(source).not.toMatch(
      /aria-describedby=\{repoError === null \? repoHintId : repoAlertId\}/,
    );
  });

  it('the project menu button names its panel only while the panel is open', () => {
    const source = read('src/renderer/projects/ProjectMenu.tsx');
    expect(source).toMatch(/aria-controls=\{open \? panelId : undefined\}/);
    expect(source).not.toMatch(/aria-controls=\{panelId\}/);
  });
});
