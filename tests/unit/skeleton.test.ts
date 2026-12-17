import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Skeleton } from '../../src/renderer/components/Skeleton';

// The skeleton's markup (p9-states, T2, G2, AC5): the bars are hidden from screen readers, and one status line carries the
// loading text. The style is checked in skeleton-css.test.ts, which reads the file.

describe('the skeleton markup (AC5)', () => {
  const html = renderToStaticMarkup(
    createElement(Skeleton, { label: 'Loading the projects…', shape: 'card', count: 3 }),
  );

  it('hides the bars from screen readers', () => {
    expect(html).toMatch(/<div class="skeleton__bars" aria-hidden="true">/);
    expect(html.match(/skeleton__bar skeleton__bar--card/g)).toHaveLength(3);
  });

  it('keeps one role="status" line with the loading text, visually hidden', () => {
    expect(html.match(/role="status"/g)).toHaveLength(1);
    expect(html).toMatch(/<p role="status" class="sr-only">Loading the projects…<\/p>/);
  });

  it('draws one bar by default, in the line shape', () => {
    const one = renderToStaticMarkup(createElement(Skeleton, { label: 'Loading' }));
    expect(one.match(/skeleton__bar skeleton__bar--line/g)).toHaveLength(1);
  });
});
