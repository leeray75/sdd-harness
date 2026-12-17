import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AnnouncerRegion } from '../../src/renderer/shell/AnnouncerRegion';
import {
  KEEP_MS,
  announce,
  announceOnce,
  announcements,
  resetAnnouncements,
  subscribeAnnouncements,
} from '../../src/renderer/shell/announcer';
import { StatusLine } from '../../src/renderer/shell/StatusLine';

// The announcer (p9-accessibility, G5, AC5, O3). The one region is on the page before any text; each message is added to it as
// its own element; two messages that arrive together are both kept; the same message twice is added twice (announce), except
// the skeletons' loading text, which is added once while it is in the region (announceOnce). A message is removed later. The
// status lines draw no live region of their own. The visibility rule of the skeleton and the status lines needs a DOM and is
// checked by the e2e. The dialogs' regions are checked in dialog-regions-source.test.ts.

beforeEach(() => {
  vi.useFakeTimers();
  resetAnnouncements();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('the announcer queue', () => {
  it('keeps two messages that arrive together, in order', () => {
    announce('First');
    announce('Second');
    expect(announcements().map((item) => item.text)).toEqual(['First', 'Second']);
  });

  it('adds the same message twice, as two messages', () => {
    announce('Same');
    announce('Same');
    const items = announcements();
    expect(items).toHaveLength(2);
    expect(items[0]?.id).not.toBe(items[1]?.id);
  });

  it('keeps the messages already there when a new one is added', () => {
    announce('One');
    const before = announcements()[0];
    announce('Two');
    expect(announcements()[0]).toBe(before);
  });

  it('removes a message after KEEP_MS, and keeps the others', () => {
    announce('Gone soon', KEEP_MS);
    vi.advanceTimersByTime(KEEP_MS - 1);
    announce('Later');
    vi.advanceTimersByTime(1);
    expect(announcements().map((item) => item.text)).toEqual(['Later']);
  });

  it('tells its listeners about each change, and stops after unsubscribe', () => {
    const listener = vi.fn();
    const off = subscribeAnnouncements(listener);
    announce('Heard');
    expect(listener).toHaveBeenCalledTimes(1);
    off();
    announce('Not heard');
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('announceOnce (O3): the skeletons with the same text are read once', () => {
  it('adds a text that is not in the region yet', () => {
    expect(announceOnce('Loading the projects…')).not.toBeNull();
    expect(announcements().map((item) => item.text)).toEqual(['Loading the projects…']);
  });

  it('does not add a second copy of a text still in the region', () => {
    announceOnce('Loading the chat…');
    expect(announceOnce('Loading the chat…')).toBeNull();
    expect(announcements()).toHaveLength(1);
  });

  it('adds the text again once the first copy has been removed', () => {
    announceOnce('Loading', KEEP_MS);
    vi.advanceTimersByTime(KEEP_MS);
    expect(announceOnce('Loading')).not.toBeNull();
  });

  it('leaves announce alone: the same message twice is still added twice', () => {
    announceOnce('Mixed');
    announce('Mixed');
    expect(announcements()).toHaveLength(2);
  });
});

describe('the region on the page', () => {
  it('is drawn before any message, polite and not atomic, with no text in it', () => {
    const markup = renderToStaticMarkup(createElement(AnnouncerRegion));
    expect(markup).toContain('aria-live="polite"');
    expect(markup).toContain('aria-atomic="false"');
    expect(markup).toContain('sr-only');
    expect(markup).not.toContain('<p>');
  });

  it('draws its messages as their own paragraphs', () => {
    announce('Shown to the reader');
    const markup = renderToStaticMarkup(createElement(AnnouncerRegion));
    expect(markup).toContain('<p>Shown to the reader</p>');
  });
});

describe('the status lines (G5)', () => {
  it('draws the visible line with no live region of its own', () => {
    const markup = renderToStaticMarkup(
      createElement(StatusLine, { text: 'Checking the build', className: 'line' }),
    );
    expect(markup).toBe('<p class="line">Checking the build</p>');
    expect(markup).not.toContain('role="status"');
  });

  it('draws nothing for an empty text', () => {
    expect(renderToStaticMarkup(createElement(StatusLine, { text: null }))).toBe('');
    expect(renderToStaticMarkup(createElement(StatusLine, { text: '' }))).toBe('');
  });

  it('draws a span when asked, and keeps the id', () => {
    const markup = renderToStaticMarkup(
      createElement(StatusLine, { text: 'Copied', tag: 'span', id: 'copy-note' }),
    );
    expect(markup).toBe('<span id="copy-note">Copied</span>');
  });
});
