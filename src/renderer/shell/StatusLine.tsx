import { useEffect, useRef } from 'react';
import { announce } from './announcer';

// A visible status line that a screen reader hears through the announcer (p9-accessibility, G5). The line is drawn as before and
// has no live region of its own: when its text arrives (or changes), the text is announced once, if the line shows. A line on a
// hidden page (the Workspace under another page) is silent, as a live region in a hidden page always was (O3). Null text draws
// nothing.

export interface StatusLineProps {
  text: string | null | undefined;
  /** The element: a paragraph by default, a span where the line sits in a row. */
  tag?: 'p' | 'span';
  className?: string;
  id?: string;
}

export function StatusLine({ text, tag = 'p', className, id }: StatusLineProps) {
  const node = useRef<HTMLElement | null>(null);
  useEffect(() => {
    const element = node.current;
    if (text && element !== null && element.checkVisibility()) announce(text);
  }, [text]);
  if (!text) return null;
  const ref = (element: HTMLElement | null) => {
    node.current = element;
  };
  if (tag === 'span') {
    return (
      <span ref={ref} id={id} className={className}>
        {text}
      </span>
    );
  }
  return (
    <p ref={ref} id={id} className={className}>
      {text}
    </p>
  );
}
