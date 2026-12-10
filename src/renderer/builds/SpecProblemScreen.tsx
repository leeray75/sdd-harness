import { useId, type ReactNode } from 'react';
import { Button } from '../components/Button';
import type {
  DecisionChoiceId,
  DiffLine,
  SpecProblemFacts,
  SuggestedChange,
} from '../../shared/decision-screens';
import type { BarActionResult } from '../workspace/next-bar-calls';
import { DecisionChoiceGroup } from './DecisionChoiceGroup';
import './DecisionScreens.css';

// The Builds page's spec-problem screen (p7-decision-screens, F5, G4; Design Build2Paused): an amber banner, the spec and the
// conflicting source side by side, the three choices, and, while a revision waits, one line and a Back to chat button. The
// suggested spec change is its own block, drawn in the side panel above Activity (SuggestedChangeBlock).

/** The fixed texts of the screen and its side block. */
export const SPEC_PROBLEM_TEXTS = {
  bannerTitle: 'Build paused: the problem is in the spec, not the code',
  kept: 'The code so far is kept, uncommitted.',
  specHead: 'Spec',
  sourceHead: 'Conflicts with',
  choose: 'How do you want to handle it?',
  waiting: 'The changed spec is waiting for your approval in the chat',
  backToChat: 'Back to chat',
  suggestionHead: 'Suggested spec change',
  removedMark: '−',
  addedMark: '+',
  gapMark: '…',
} as const;

/** The banner's line: who found the problem, what it is, and that the code so far is kept. */
export function bannerTextOf(facts: SpecProblemFacts): string {
  const who = facts.step.startsWith('reviewer')
    ? 'The reviewer'
    : facts.step.startsWith('writer')
      ? 'The writer'
      : 'The build';
  const found = facts.problem === '' ? '' : `${who} found: ${facts.problem}. `;
  return `${found}${SPEC_PROBLEM_TEXTS.kept}`;
}

/** A padlock, drawn with the banner's text so the colour is never the only sign. */
function LockIcon(): ReactNode {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      focusable="false"
      className="decision-banner__icon"
    >
      <rect x="5" y="11" width="14" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}

export interface SpecProblemScreenProps {
  facts: SpecProblemFacts;
  /** True when the project is unreachable: every input is disabled. */
  disabled: boolean;
  /** Runs a choice's action (Revise, Continue as a deviation, Stop the build). */
  onChoice: (id: DecisionChoiceId) => Promise<BarActionResult>;
  /** Returns to the feature's chat, where the changed spec is approved. */
  onBackToChat: () => void;
}

export function SpecProblemScreen({
  facts,
  disabled,
  onChoice,
  onBackToChat,
}: SpecProblemScreenProps): ReactNode {
  const specId = useId();
  const sourceId = useId();
  return (
    <section
      className="decision-screen decision-screen--spec"
      aria-label={SPEC_PROBLEM_TEXTS.bannerTitle}
    >
      <div className="decision-banner decision-banner--amber">
        <LockIcon />
        <div className="decision-banner__body">
          <h2 className="decision-banner__title">{SPEC_PROBLEM_TEXTS.bannerTitle}</h2>
          <p className="decision-banner__text">{bannerTextOf(facts)}</p>
        </div>
      </div>
      <div className="decision-cards">
        <article className="decision-card" aria-labelledby={specId}>
          <h3 id={specId} className="decision-card__head">
            {SPEC_PROBLEM_TEXTS.specHead}
          </h3>
          <p
            className={
              facts.specFallback
                ? 'decision-card__text decision-card__text--fallback'
                : 'decision-card__text'
            }
          >
            {facts.specCard}
          </p>
        </article>
        <article className="decision-card" aria-labelledby={sourceId}>
          <h3 id={sourceId} className="decision-card__head">
            {SPEC_PROBLEM_TEXTS.sourceHead}
          </h3>
          <p
            className={
              facts.sourceNamed
                ? 'decision-card__text'
                : 'decision-card__text decision-card__text--fallback'
            }
          >
            {facts.sourceCard}
          </p>
        </article>
      </div>
      {facts.revisionWaiting ? (
        <div className="decision-waiting">
          <p className="decision-waiting__text">{SPEC_PROBLEM_TEXTS.waiting}</p>
          <Button variant="secondary" size="small" onClick={onBackToChat} disabled={disabled}>
            {SPEC_PROBLEM_TEXTS.backToChat}
          </Button>
        </div>
      ) : (
        <DecisionChoiceGroup
          question={SPEC_PROBLEM_TEXTS.choose}
          choices={facts.choices}
          disabled={disabled}
          onChoice={onChoice}
        />
      )}
    </section>
  );
}

/** The mark that goes before a diff line's text: the words are kept with the colour, never colour alone. */
function markOf(kind: DiffLine['kind']): string {
  if (kind === 'removed') return SPEC_PROBLEM_TEXTS.removedMark;
  if (kind === 'added') return SPEC_PROBLEM_TEXTS.addedMark;
  if (kind === 'gap') return SPEC_PROBLEM_TEXTS.gapMark;
  return ' ';
}

/** The suggested spec change (p7-decision-screens, G4): the hint, the line diff, or the fixed text. */
export function SuggestedChangeBlock({ suggestion }: { suggestion: SuggestedChange }): ReactNode {
  return (
    <section className="decision-suggest" aria-label={SPEC_PROBLEM_TEXTS.suggestionHead}>
      <h2 className="decision-suggest__head">{SPEC_PROBLEM_TEXTS.suggestionHead}</h2>
      {suggestion.kind === 'diff' ? (
        <ul className="decision-diff" aria-label="Changed lines">
          {suggestion.lines.map((line, at) => (
            <li key={at} className={`decision-diff__line decision-diff__line--${line.kind}`}>
              <span className="decision-diff__mark">{markOf(line.kind)}</span>
              <span className="decision-diff__text">{line.text}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="decision-suggest__text">{suggestion.text}</p>
      )}
    </section>
  );
}
