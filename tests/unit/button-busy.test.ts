import { createElement, type ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { Button, type ButtonProps } from '../../src/renderer/components/Button';

// The busy Button (p9-states, T3, G5, AC6): the markup and the click guard. The style and the places that use it are checked
// in button-busy-css.test.ts, which reads the files.

/** Calls the Button function directly, so its click handler can be reached without a DOM. */
function element(props: ButtonProps): ReactElement<ButtonProps & { onClick?: unknown }> {
  return Button(props) as ReactElement<ButtonProps & { onClick?: unknown }>;
}

describe('the busy Button markup (AC6)', () => {
  it('keeps its label, draws a spinner before it, and sets aria-busy and aria-disabled', () => {
    const html = renderToStaticMarkup(createElement(Button, { busy: true }, 'Test connection'));
    expect(html).toMatch(/aria-busy="true"/);
    expect(html).toMatch(/aria-disabled="true"/);
    expect(html).toMatch(
      /<span class="button__spinner" aria-hidden="true"><\/span>Test connection/,
    );
    expect(html).toMatch(/button--busy/);
  });

  it('is not busy by default, and has no spinner or aria-busy', () => {
    const html = renderToStaticMarkup(createElement(Button, {}, 'Refresh'));
    expect(html).not.toMatch(/aria-busy/);
    expect(html).not.toMatch(/aria-disabled/);
    expect(html).not.toMatch(/button__spinner/);
    expect(html).toMatch(/>Refresh<\/button>/);
  });

  it('does not add the disabled attribute, so the button keeps its focus', () => {
    const html = renderToStaticMarkup(createElement(Button, { busy: true }, 'Reconnect'));
    expect(html).not.toMatch(/ disabled=/);
  });
});

describe('the busy Button takes no click and no submit (AC6)', () => {
  it('does not call the handler, and stops the default action', () => {
    const onClick = vi.fn();
    const preventDefault = vi.fn();
    const props = element({ busy: true, onClick, children: 'Test' });
    (props.props.onClick as (event: { preventDefault: () => void }) => void)({ preventDefault });
    expect(onClick).not.toHaveBeenCalled();
    expect(preventDefault).toHaveBeenCalledOnce();
  });

  it('calls the handler of a button that is not busy', () => {
    const onClick = vi.fn();
    const props = element({ onClick, children: 'Test' });
    (props.props.onClick as (event: { preventDefault: () => void }) => void)({
      preventDefault: vi.fn(),
    });
    expect(onClick).toHaveBeenCalledOnce();
  });
});
