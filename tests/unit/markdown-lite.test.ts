// The documents pane's Markdown subset (p6-documents-pane, D57, AC2): src/shared/markdown-lite.ts. Every block kind and
// inline kind, the line ranges, the nesting cut, the odd tables and fences, and the HTML, link and image cases, which
// must come out as text. The four sdd templates parse without a throw.

import { describe, expect, it } from 'vitest';
import {
  type MdBlock,
  type MdInline,
  parseInline,
  parseMarkdown,
} from '../../src/shared/markdown-lite';
import { TEMPLATES } from '../../src/shared/spec-docs';

/** The plain text of inline runs, with the emphasis and code markers dropped. */
function plainOf(runs: MdInline[]): string {
  return runs
    .map((run) => {
      if (run.kind === 'text' || run.kind === 'code') return run.text;
      return plainOf(run.children);
    })
    .join('');
}

describe('block kinds', () => {
  it('reads headings from level 1 to 6 with a space after the hashes', () => {
    const blocks = parseMarkdown('# One\n## Two\n###### Six\n####### seven\n#nospace');
    expect(blocks.map((b) => (b.kind === 'heading' ? b.level : b.kind))).toEqual([
      1,
      2,
      6,
      'paragraph',
    ]);
    const first = blocks[0];
    expect(first?.kind === 'heading' && plainOf(first.content)).toBe('One');
  });

  it('joins consecutive non-blank lines into one paragraph and ends it at a blank line', () => {
    const blocks = parseMarkdown('first line\nsecond line\n\nthird');
    expect(blocks).toHaveLength(2);
    expect(blocks[0]).toMatchObject({ kind: 'paragraph', startLine: 0, endLine: 1 });
    expect(blocks[1]).toMatchObject({ kind: 'paragraph', startLine: 3, endLine: 3 });
  });

  it('reads bullet lists with -, * and +, and an ordered list with 1.', () => {
    const bullets = parseMarkdown('- a\n* b\n+ c');
    expect(bullets).toHaveLength(1);
    const bullet = bullets[0];
    expect(bullet?.kind === 'list' && bullet.ordered).toBe(false);
    expect(bullet?.kind === 'list' && bullet.items).toHaveLength(3);
    const ordered = parseMarkdown('1. one\n2. two');
    expect(ordered[0]?.kind === 'list' && ordered[0].ordered).toBe(true);
  });

  it('ends a list when the kind changes', () => {
    const blocks = parseMarkdown('- a\n1. b');
    expect(blocks.map((b) => b.kind)).toEqual(['list', 'list']);
  });

  it('reads task boxes as open for [ ] and done for [x] and [X], and leaves the box out of the text', () => {
    const blocks = parseMarkdown(
      '- [ ] **T1 — open.** Do it\n- [x] done item\n- [X] also done\n- [y] not a box',
    );
    const list = blocks[0];
    if (list?.kind !== 'list') throw new Error('expected a list');
    expect(list.items.map((item) => item.checkbox)).toEqual(['open', 'done', 'done', null]);
    expect(plainOf(list.items[0]?.content ?? [])).toBe('T1 — open. Do it');
    expect(plainOf(list.items[3]?.content ?? [])).toBe('[y] not a box');
  });

  it('nests by two-space or tab indents, and flattens anything deeper than level 4', () => {
    const blocks = parseMarkdown(
      '- top\n  - two\n    - three\n      - four\n        - five\n\t- tab two\n',
    );
    const list = blocks[0];
    if (list?.kind !== 'list') throw new Error('expected a list');
    expect(list.items.map((item) => item.level)).toEqual([1, 2, 3, 4, 4, 2]);
  });

  it('keeps a fenced code block as text, with its info word ignored', () => {
    const blocks = parseMarkdown('```ts\nconst a = 1;\n# not a heading\n```\nafter');
    expect(blocks[0]).toMatchObject({ kind: 'code', text: 'const a = 1;\n# not a heading' });
    expect(blocks[0]).toMatchObject({ startLine: 0, endLine: 3 });
    expect(blocks[1]).toMatchObject({ kind: 'paragraph', startLine: 4, endLine: 4 });
  });

  it('reads a tilde fence and runs an unclosed fence to the end of the text', () => {
    const blocks = parseMarkdown('~~~\nline one\nline two');
    expect(blocks).toEqual([
      { kind: 'code', text: 'line one\nline two', startLine: 0, endLine: 2 },
    ]);
  });

  it('reads a table: its cells, its delimiter row, and body rows cut or padded to the header', () => {
    const blocks = parseMarkdown(
      '| Q | Decision | Alt |\n| --- | --- | --- |\n| a | b | c | extra |\n| only |',
    );
    const table = blocks[0];
    if (table?.kind !== 'table') throw new Error('expected a table');
    expect(table.header.map((cell) => plainOf(cell))).toEqual(['Q', 'Decision', 'Alt']);
    expect(table.rows).toHaveLength(2);
    expect(table.rows[0]?.map((cell) => plainOf(cell))).toEqual(['a', 'b', 'c']);
    expect(table.rows[1]?.map((cell) => plainOf(cell))).toEqual(['only', '', '']);
    expect(table).toMatchObject({ startLine: 0, endLine: 3 });
  });

  it('splits table cells on unescaped pipes only', () => {
    const blocks = parseMarkdown('| a | b |\n|---|---|\n| x \\| y | z |');
    const table = blocks[0];
    if (table?.kind !== 'table') throw new Error('expected a table');
    expect(table.rows[0]?.map((cell) => plainOf(cell))).toEqual(['x | y', 'z']);
  });

  it('reads a rule for ---, *** and ___, and not for a table delimiter', () => {
    const blocks = parseMarkdown('text\n\n---\n\n***\n\n___');
    expect(blocks.map((b) => b.kind)).toEqual(['paragraph', 'rule', 'rule', 'rule']);
  });

  it('reads quote lines as paragraphs inside a quote block', () => {
    const blocks = parseMarkdown('> one\n> two\n>\n> three');
    const quote = blocks[0];
    if (quote?.kind !== 'quote') throw new Error('expected a quote');
    expect(quote.blocks).toHaveLength(2);
    expect(quote.blocks[0]).toMatchObject({ kind: 'paragraph', startLine: 0, endLine: 1 });
    expect(quote.blocks[1]).toMatchObject({ kind: 'paragraph', startLine: 3, endLine: 3 });
    expect(quote).toMatchObject({ startLine: 0, endLine: 3 });
  });

  it('reads YAML front matter at the very start as a frontmatter block', () => {
    const blocks = parseMarkdown('---\nstatus: draft\nticket:\n---\n\n# Title');
    expect(blocks[0]).toEqual({
      kind: 'frontmatter',
      text: 'status: draft\nticket:',
      startLine: 0,
      endLine: 3,
    });
    expect(blocks[1]).toMatchObject({ kind: 'heading', level: 1, startLine: 5 });
  });

  it('reads a leading --- with no closing line as a rule, not front matter', () => {
    const blocks = parseMarkdown('---\nno close here');
    expect(blocks[0]).toMatchObject({ kind: 'rule' });
  });

  it('keeps CRLF text and a byte order mark out of the lines', () => {
    const blocks = parseMarkdown('﻿# Title\r\n\r\nBody');
    expect(blocks[0]).toMatchObject({ kind: 'heading', startLine: 0 });
    expect(blocks[1]).toMatchObject({ kind: 'paragraph', startLine: 2, endLine: 2 });
  });

  it('gives no blocks for an empty text', () => {
    expect(parseMarkdown('')).toEqual([]);
    expect(parseMarkdown('\n\n   \n')).toEqual([]);
  });
});

describe('inline kinds', () => {
  it('reads strong with ** and __, and em with * and _', () => {
    expect(parseInline('a **b** c')).toEqual([
      { kind: 'text', text: 'a ' },
      { kind: 'strong', children: [{ kind: 'text', text: 'b' }] },
      { kind: 'text', text: ' c' },
    ]);
    expect(parseInline('__b__')[0]).toEqual({
      kind: 'strong',
      children: [{ kind: 'text', text: 'b' }],
    });
    expect(parseInline('an *em* word')[1]).toEqual({
      kind: 'em',
      children: [{ kind: 'text', text: 'em' }],
    });
  });

  it('keeps an underscore inside a word as text', () => {
    expect(parseInline('snake_case_name')).toEqual([{ kind: 'text', text: 'snake_case_name' }]);
  });

  it('reads code spans matched by their backtick count', () => {
    expect(parseInline('use `a` and ``b`c``')).toEqual([
      { kind: 'text', text: 'use ' },
      { kind: 'code', text: 'a' },
      { kind: 'text', text: ' and ' },
      { kind: 'code', text: 'b`c' },
    ]);
  });

  it('keeps an unmatched backtick run as text', () => {
    expect(parseInline('a ` b')).toEqual([{ kind: 'text', text: 'a ` b' }]);
  });

  it('turns a link into its label and target as text', () => {
    expect(parseInline('see [the docs](https://example.com/x)')).toEqual([
      { kind: 'text', text: 'see the docs (https://example.com/x)' },
    ]);
  });

  it('turns an image into its alt text only', () => {
    expect(parseInline('![logo](https://example.com/a.png) after')).toEqual([
      { kind: 'text', text: 'logo after' },
    ]);
  });

  it('keeps a javascript link, an autolink and a bare URL as text', () => {
    expect(plainOf(parseInline('[x](javascript:alert(1))'))).toBe('x (javascript:alert(1))');
    expect(plainOf(parseInline('<https://example.com>'))).toBe('<https://example.com>');
    expect(plainOf(parseInline('go to https://example.com now'))).toBe(
      'go to https://example.com now',
    );
  });

  it('keeps raw HTML, scripts, tags and entities as the literal characters', () => {
    const source = '<script>alert(1)</script> <img src=x onerror=y> <!-- c --> &amp; &#60;';
    expect(plainOf(parseInline(source))).toBe(source);
  });

  it('gives the escaped character for a backslash before punctuation', () => {
    expect(plainOf(parseInline('\\*not em\\* and \\\\ and \\n'))).toBe('*not em* and \\ and \\n');
  });

  it('keeps an unclosed emphasis opener as text', () => {
    expect(plainOf(parseInline('a *b c'))).toBe('a *b c');
    expect(parseInline('a *b c')).toEqual([{ kind: 'text', text: 'a *b c' }]);
  });

  it('bounds the nesting so a long run of openers stays linear', () => {
    const source = '*a '.repeat(5000);
    expect(plainOf(parseInline(source))).toBe(source);
  });
});

describe('robustness', () => {
  it('never throws on odd input and keeps every line index inside the text', () => {
    const samples = [
      '|',
      '| |',
      '```',
      '>',
      '- ',
      '1.',
      '#',
      '[](',
      '![',
      '`` ` `',
      '***',
      '\\',
      '|\n|\n|',
      '- a\n\t\t\t\t\t\t- deep\n  continuation',
    ];
    for (const sample of samples) {
      const lines = sample.split('\n').length;
      const blocks = parseMarkdown(sample);
      for (const block of blocks) {
        expect(block.startLine).toBeGreaterThanOrEqual(0);
        expect(block.endLine).toBeLessThan(lines);
        expect(block.endLine).toBeGreaterThanOrEqual(block.startLine);
      }
    }
  });

  it('parses the four sdd templates without a throw', () => {
    for (const [kind, text] of Object.entries(TEMPLATES)) {
      const blocks: MdBlock[] = parseMarkdown(text);
      expect(blocks.length, kind).toBeGreaterThan(0);
    }
  });
});
