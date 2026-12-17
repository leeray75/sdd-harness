import type { ButtonHTMLAttributes, MouseEvent } from 'react';
import './Button.css';

/** primary: one per view. gate: human-only decisions. secondary: the default. ghost: low weight. danger: destructive text. */
export type ButtonVariant = 'primary' | 'gate' | 'secondary' | 'ghost' | 'danger';

/** default is 40px tall; small is 32px. */
export type ButtonSize = 'default' | 'small';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** The button starts work the user waits for (p9-states, G5). It keeps its label, shows a spinner before it, has
   *  aria-busy, and ignores a second click or submit. It uses aria-disabled, not disabled, so it keeps its focus. */
  busy?: boolean;
}

/** A real button. It is `type="button"` unless a `type` is passed, so it never submits a form by accident. */
export function Button({
  variant = 'secondary',
  size = 'default',
  type = 'button',
  busy = false,
  className,
  onClick,
  children,
  ...rest
}: ButtonProps) {
  const classes = [
    'button',
    `button--${variant}`,
    `button--${size}`,
    busy ? 'button--busy' : null,
    className,
  ]
    .filter(Boolean)
    .join(' ');
  /** A busy button takes no click: the handler is not called, and a submit button does not submit its form. */
  function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (busy) {
      event.preventDefault();
      return;
    }
    onClick?.(event);
  }
  return (
    <button
      type={type}
      className={classes}
      aria-busy={busy ? true : undefined}
      aria-disabled={busy ? true : undefined}
      {...rest}
      onClick={handleClick}
    >
      {busy ? <span className="button__spinner" aria-hidden="true" /> : null}
      {children}
    </button>
  );
}
