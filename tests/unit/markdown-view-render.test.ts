// The documents pane's preview (p6-documents-pane, D57, AC2, AC4): src/renderer/workspace/MarkdownView.tsx, rendered to
// static markup (the renderer has no DOM test environment, as the stage-stepper render test). A document with raw HTML,
// a script, a link, an autolink and an image gives no a, img, script or iframe element, and the literal text is present.
// A block that holds a changed line gets the highlight and the "new" label.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MarkdownView } from '../../src/renderer/workspace/MarkdownView';

const HOSTILE = [
  '# Title <b>bold</b>',
  '',
  '<script>alert("x")</script>',
  '',
  '<img src="https://example.com/pixel.png" onerror="alert(1)"> and <a href="https://example.com/">a link</a>',
  '',
  'A [link](https://example.com/page) and [js](javascript:alert(1)).',
  '',
  'An autolink <https://example.com/auto> and a bare https://example.com/bare.',
  '',
  '![alt text](https://example.com/image.png)',
  '',
  '<iframe src="https://example.com/frame"></iframe>',
  '',
  '| Col <i>a</i> | Col b |',
  '| --- | --- |',
  '| <a href="https://example.com/cell">cell</a> | x |',
  '',
  '- [x] **T1: done** with <em>html</em>',
  '- [ ] open &amp; an entity',
].join('\n');

function markupOf(text: string, changed?: ReadonlySet<number>): string {
  return renderToStaticMarkup(
    createElement(MarkdownView, changed === undefined ? { text } : { text, changed }),
  );
}

describe('MarkdownView: no HTML, no link, no remote load (AC2)', () => {
  it('renders no a, img, script or iframe element for a hostile document', () => {
    const markup = markupOf(HOSTILE);
    expect(markup).not.toMatch(/<a[\s>]/);
    expect(markup).not.toMatch(/<img[\s>]/);
    expect(markup).not.toMatch(/<script[\s>]/);
    expect(markup).not.toMatch(/<iframe[\s>]/);
    expect(markup).not.toMatch(/<b>/);
    expect(markup).not.toMatch(/<em>/);
    // An attribute is written as ` href="` or ` src="`; the same words in the literal text are escaped as `&quot;`.
    expect(markup).not.toMatch(/ href="/);
    expect(markup).not.toMatch(/ src="/);
  });

  it('shows raw HTML, scripts, links, autolinks and images as their literal text', () => {
    const markup = markupOf(HOSTILE);
    expect(markup).toContain('&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt;');
    expect(markup).toContain('&lt;img src=&quot;https://example.com/pixel.png&quot;');
    expect(markup).toContain('link (https://example.com/page)');
    expect(markup).toContain('js (javascript:alert(1))');
    expect(markup).toContain('&lt;https://example.com/auto&gt;');
    expect(markup).toContain('https://example.com/bare');
    expect(markup).toContain('alt text');
  });

  it('keeps the emphasis of a task row and shows the table cells as text', () => {
    const markup = markupOf(HOSTILE);
    expect(markup).toContain('<strong>T1: done</strong>');
    expect(markup).toContain('aria-label="done"');
    expect(markup).toContain('aria-label="to do"');
    expect(markup).toContain('&lt;a href=&quot;https://example.com/cell&quot;&gt;cell&lt;/a&gt;');
    expect(markup).toContain('&amp;amp;');
  });
});

describe('MarkdownView: the highlight (AC4)', () => {
  it('marks the block that holds a changed line, with the new label', () => {
    const text = '# Title\n\nFirst paragraph.\n\nSecond paragraph.';
    const markup = markupOf(text, new Set([4]));
    expect(markup.match(/md-block--changed/g)).toHaveLength(1);
    expect(markup).toContain('aria-label="new or changed"');
    expect(markup).toContain('Second paragraph.');
  });

  it('marks nothing when no line changed', () => {
    const markup = markupOf('# Title\n\nBody.', new Set());
    expect(markup).not.toContain('md-block--changed');
    expect(markup).not.toContain('new or changed');
  });
});
