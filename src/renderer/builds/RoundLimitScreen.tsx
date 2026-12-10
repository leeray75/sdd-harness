import type { ReactNode } from 'react';
import type { BuildMain } from '../../shared/build-main';
import type { DecisionChoiceId, RoundLimitFacts } from '../../shared/decision-screens';
import type { BarActionResult } from '../workspace/next-bar-calls';
import { DecisionChoiceGroup } from './DecisionChoiceGroup';
import { RoundCards } from './BuildMain';
import './DecisionScreens.css';

// The Builds page's round-limit screen (p7-decision-screens, F5, G4; Design Build3Limit): the round cards, an amber banner,
// the open issue or issues in a table with the failing criteria under it, and the three review actions as one radio group.

/** The fixed texts of the screen. */
export const ROUND_LIMIT_TEXTS = {
  stopLine: "The app stops automatic fixing after {n} rounds so a build can't loop forever.",
  issueOne: 'The open issue',
  issueMany: 'The open issues',
  columns: { issue: 'Issue', severity: 'Severity', location: 'Location' },
  failing: 'Failing criteria',
  noneFailing: 'none',
  options: 'Your options',
} as const;

/** The banner's title: "n of n rounds used · k issues left". */
export function limitTitleOf(facts: RoundLimitFacts): string {
  return `${facts.roundsUsed} of ${facts.limit} rounds used · ${facts.issuesLeft} issues left`;
}

export interface RoundLimitScreenProps {
  facts: RoundLimitFacts;
  /** The round cards of the main column, or null when the ledger gives none. */
  rounds: BuildMain['rounds'] | null;
  /** True when the project is unreachable: every input is disabled. */
  disabled: boolean;
  /** Runs a review action: Ask for changes, Approve & push, or Not yet. */
  onChoice: (id: DecisionChoiceId) => Promise<BarActionResult>;
}

export function RoundLimitScreen({
  facts,
  rounds,
  disabled,
  onChoice,
}: RoundLimitScreenProps): ReactNode {
  const many = facts.issues.length > 1;
  const failing =
    facts.failing.length === 0 ? ROUND_LIMIT_TEXTS.noneFailing : facts.failing.join(', ');
  return (
    <section className="decision-screen decision-screen--limit" aria-label={limitTitleOf(facts)}>
      {rounds === null ? null : <RoundCards rounds={rounds} />}
      <div className="decision-banner decision-banner--amber">
        <div className="decision-banner__body">
          <h2 className="decision-banner__title">{limitTitleOf(facts)}</h2>
          <p className="decision-banner__text">
            {ROUND_LIMIT_TEXTS.stopLine.replace('{n}', String(facts.limit))}
          </p>
        </div>
      </div>
      <h2 className="decision-section__head">
        {many ? ROUND_LIMIT_TEXTS.issueMany : ROUND_LIMIT_TEXTS.issueOne}
      </h2>
      <div className="decision-table-wrap">
        <table
          className="decision-table"
          aria-label={many ? ROUND_LIMIT_TEXTS.issueMany : ROUND_LIMIT_TEXTS.issueOne}
        >
          <thead>
            <tr>
              <th scope="col">{ROUND_LIMIT_TEXTS.columns.issue}</th>
              <th scope="col">{ROUND_LIMIT_TEXTS.columns.severity}</th>
              <th scope="col">{ROUND_LIMIT_TEXTS.columns.location}</th>
            </tr>
          </thead>
          <tbody>
            {facts.issues.map((issue) => (
              <tr key={issue.id}>
                <td>
                  <span className="decision-table__id">{issue.id}</span>{' '}
                  <span className="decision-table__problem">{issue.problem}</span>
                </td>
                <td>{issue.severity}</td>
                <td className="decision-table__location">{issue.location}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="decision-table__failing">
        {ROUND_LIMIT_TEXTS.failing}: {failing}
      </p>
      <DecisionChoiceGroup
        question={ROUND_LIMIT_TEXTS.options}
        choices={facts.choices}
        disabled={disabled}
        onChoice={onChoice}
      />
    </section>
  );
}
