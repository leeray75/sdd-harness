import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// AC1 (p9-accessibility, G1): no rule in src/renderer removes an outline without a replacement. Each rule that removes one is
// listed below with the rule that replaces it, and the test fails for any other removal, or when the replacement is taken out.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const rendererDir = join(root, 'src', 'renderer');

function walk(dir: string, out: string[]): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

const cssFiles = walk(rendererDir, []).filter((path) => path.endsWith('.css'));

/** Each stylesheet without its comments, as [file, selector, body] blocks. */
function blocksOf(): Array<{ file: string; selector: string; body: string }> {
  return cssFiles.flatMap((file) => {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    return [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector = '', body = '']) => ({
      file: relative(root, file).replace(/\\/g, '/'),
      selector: selector.trim(),
      body,
    }));
  });
}

const BLOCKS = blocksOf();

/** The outline removals: a declaration of `outline: none` or `outline: 0`. */
const REMOVALS = BLOCKS.filter((block) => /(^|[;\s{])outline:\s*(none|0)\b/.test(block.body));

/**
 * Each removal that is allowed, with the replacement the test must find: a block of the same file whose selector is the given
 * one, and whose body has an accent outline.
 */
const REPLACED_BY: Readonly<Record<string, { in: string; selector: string }>> = {
  '.ws-switcher__list': {
    in: 'src/renderer/workspace/Workspace.css',
    selector: '.ws-switcher__list:focus .ws-switcher__option--active',
  },
  '.ws-search__input': {
    in: 'src/renderer/workspace/Workspace.css',
    selector: '.ws-search:focus-within',
  },
};

describe('AC1: every outline removal has a replacement (G1)', () => {
  it('finds the removals it checks', () => {
    expect(REMOVALS.length).toBeGreaterThan(0);
  });

  it('has no removal outside the two listed rules', () => {
    const unlisted = REMOVALS.filter((block) => REPLACED_BY[block.selector] === undefined).map(
      (block) => `${block.file}: ${block.selector}`,
    );
    expect(unlisted).toEqual([]);
  });

  it.each(Object.entries(REPLACED_BY))('%s has its replacement ring', (selector, replacement) => {
    const removed = REMOVALS.some((block) => block.selector === selector);
    expect(removed).toBe(true);
    const ring = BLOCKS.find(
      (block) => block.file === replacement.in && block.selector === replacement.selector,
    );
    expect(ring, replacement.selector).toBeDefined();
    expect(ring?.body).toMatch(/outline:\s*2px solid var\(--accent\)/);
  });
});
