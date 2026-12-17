import { useEffect } from 'react';
import { Button } from '../components/Button';
import { announceTextOf, barTextOf, type BudgetWarning } from '../../shared/usage-page';
import { announce } from './announcer';
import './UsageWarningBar.css';

// The budget warning bar (p9-usage-page-and-budgets, G8). It sits above every page, in the place and style of the No providers
// bar, while a provider is at 80% of its budget or more. The visible sentence carries the amounts. The announcer carries the
// level in words only (announceTextOf), read once when the bar appears and again only when that sentence changes, so a change
// of the amount alone is not announced (p9-accessibility, G5). The bar has no live region of its own. Dismiss hides the bar;
// App decides when it comes back. It reads what App passed in and writes nothing.

export interface UsageWarningBarProps {
  /** The current warnings, from the budget watch. */
  warnings: readonly BudgetWarning[];
  /** Opens the Usage and budgets tab. */
  onOpen: () => void;
  /** Hides the bar until a warning changes. */
  onDismiss: () => void;
}

export function UsageWarningBar({ warnings, onOpen, onDismiss }: UsageWarningBarProps) {
  const sentence = barTextOf(warnings);
  const announced = announceTextOf(warnings);
  const over = warnings.some((warning) => warning.level === 'over');
  useEffect(() => {
    if (announced !== null) announce(announced);
  }, [announced]);
  return (
    <div className={over ? 'usage-bar usage-bar--over' : 'usage-bar'}>
      <p className="usage-bar__text">{sentence}</p>
      <div className="usage-bar__actions">
        <Button variant="secondary" size="small" onClick={onOpen}>
          Open Usage and budgets
        </Button>
        <Button variant="ghost" size="small" onClick={onDismiss}>
          Dismiss
        </Button>
      </div>
    </div>
  );
}
