import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Gallery } from '../../src/renderer/Gallery';

// The dev gallery's States section (p9-states, T10, G12): the busy buttons, the skeleton shapes, the No projects card, the
// unreachable banner and the failed load line are drawn, so they can be looked at and captured.

describe('the gallery shows the new parts (G12)', () => {
  const html = renderToStaticMarkup(createElement(Gallery));

  it('has a States section with a heading', () => {
    expect(html).toContain('States not drawn (section 9)');
  });

  it('draws the busy buttons with aria-busy', () => {
    expect(html).toMatch(
      /aria-busy="true"[^>]*>(<span class="button__spinner"[^>]*><\/span>)Reconnect/,
    );
    expect(html).toMatch(
      /aria-busy="true"[^>]*>(<span class="button__spinner"[^>]*><\/span>)Test connection/,
    );
  });

  it('draws the three skeleton shapes', () => {
    expect(html).toContain('skeleton__bar--line');
    expect(html).toContain('skeleton__bar--row');
    expect(html).toContain('skeleton__bar--card');
  });

  it('draws the No projects card, the unreachable banner and the failed load line', () => {
    expect(html).toContain('No projects yet');
    expect(html).toContain('unreachable-banner');
    expect(html).toContain('The projects could not be loaded.');
  });
});
