import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// The log regions as source (p9-accessibility, G6, AC6, O4). A React key is not in the rendered markup, so the keys are checked
// in the source here (node config, no DOM). The live behaviour, a line added to the same region element and a new region on
// opening, a filter change and the end of the first read, is checked in tests/e2e/accessibility.spec.ts.

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (path: string) => readFileSync(join(root, path), 'utf8');

describe('the Activity log region (G6, O4)', () => {
  const source = read('src/renderer/builds/ActivityLog.tsx');

  it('is keyed by the filter and by the end of the first read, so a new region replaces the old', () => {
    expect(source).toMatch(/key=\{`\$\{filter\}\|\$\{read \? 'read' : 'waiting'\}`\}/);
  });

  it('takes the end of the first read from the page, not from the records (O4)', () => {
    expect(source).toMatch(/read = true,/);
    expect(source).not.toMatch(/records\.length > 0 \? 'read'/);
    expect(source).not.toMatch(/setReadState/);
    const page = read('src/renderer/builds/BuildsPage.tsx');
    expect(page).toMatch(/const activityRead = activity !== null && activity\.key === key;/);
    expect(page).toMatch(
      /<ActivityLog records=\{activityRecords\} read=\{activityRead\} marks=\{pilotMarks\} \/>/,
    );
  });

  it('keys each line by its record, not by its place', () => {
    expect(source).toMatch(/key=\{key\}/);
  });
});

describe("the chat's list (G6)", () => {
  it('is keyed by the chat and by the end of its first load, so its history is drawn new', () => {
    const source = read('src/renderer/workspace/ChatView.tsx');
    expect(source).toMatch(
      /key=\{`\$\{sessionKey \?\? ''\}\|\$\{loading \? 'loading' : 'loaded'\}`\}/,
    );
    expect(source).toMatch(/className="chat__list"\s+aria-live="polite"/);
  });

  it('keeps the live card outside the list, so the reply being written is not read as it streams', () => {
    const source = read('src/renderer/workspace/ChatView.tsx');
    const list = source.indexOf('className="chat__list"');
    const live = source.indexOf('{live === null ? null : <LiveCard live={live} />}');
    expect(list).toBeGreaterThan(-1);
    expect(live).toBeGreaterThan(list);
  });
});
