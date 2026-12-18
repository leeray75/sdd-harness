import { useId, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { StatusLine } from '../shell/StatusLine';
import type { NextBarOutcome } from './NextBar';
import { FirstShipQuestion } from './FirstShipQuestion';
import './ShippedCard.css';

// The shipped card (p6-review-and-ship, D60, Design §8): drawn under the "Marked as done" receipt. It names the feature, lists
// the follow-ups from SUMMARY.md (its runtime checks and open issues), and copies the child ticket draft.

export interface ShippedCardProps {
  feature: string;
  /** SUMMARY.md's runtime checks and open issues. Empty when there are none. */
  followUps: string[];
  /** The feature's branch when it is pushed (D61), or null: the pull request line is drawn only then. */
  branch: string | null;
  /** Copies SUBTASK.md's text. */
  onCopyTicket: () => Promise<NextBarOutcome>;
  /** Start next feature (D61): the same handler as the bar's. */
  onStartNextFeature: () => Promise<NextBarOutcome>;
  /** Open pull request (D61): the same handler as the bar's. */
  onOpenPullRequest: () => Promise<NextBarOutcome>;
  /** The time and cost, "32 minutes from ticket to push · $0.58" (p9-usage-tracking, G7); null or absent shows no line. */
  usageText?: string | null;
  /** The project the feature belongs to: the one-time first-ship question is asked for it (p9-pilot-metrics, AC4). */
  project?: string | null;
}

export function ShippedCard({
  feature,
  followUps,
  branch,
  onCopyTicket,
  onStartNextFeature,
  onOpenPullRequest,
  usageText = null,
  project = null,
}: ShippedCardProps): ReactNode {
  const headingId = useId();
  const [refusal, setRefusal] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [opened, setOpened] = useState(false);

  async function copy(): Promise<void> {
    setRefusal(null);
    setCopied(false);
    const result = await onCopyTicket();
    if (result.ok) setCopied(true);
    else setRefusal(result.reason);
  }

  async function openPullRequest(): Promise<void> {
    setRefusal(null);
    setOpened(false);
    const result = await onOpenPullRequest();
    if (result.ok) setOpened(true);
    else setRefusal(result.reason);
  }

  async function startNext(): Promise<void> {
    setRefusal(null);
    const result = await onStartNextFeature();
    if (!result.ok) setRefusal(result.reason);
  }

  return (
    <section aria-labelledby={headingId} className="shipped-card">
      <h3 id={headingId} className="shipped-card__title">
        {feature} shipped
      </h3>
      {usageText === null ? null : <p className="shipped-card__sub">{usageText}</p>}
      <p className="shipped-card__label">Follow-ups</p>
      {followUps.length === 0 ? (
        <p className="shipped-card__none">No follow-ups</p>
      ) : (
        <ul className="shipped-card__list">
          {followUps.map((item, index) => (
            <li key={`${index}-${item}`}>{item}</li>
          ))}
        </ul>
      )}
      {branch === null ? null : (
        <p className="shipped-card__label">Pull request ready to open from {branch}</p>
      )}
      <p className="shipped-card__none">
        When you start the next feature, I&apos;ll carry over a short summary of this one and drop
        the rest, so the conversation stays fast.
      </p>
      {project === null ? null : <FirstShipQuestion project={project} feature={feature} />}
      <div className="shipped-card__actions">
        <Button variant="primary" size="small" onClick={() => void startNext()}>
          Start next feature
        </Button>
        <Button variant="secondary" size="small" onClick={() => void openPullRequest()}>
          Open pull request
        </Button>
        <Button variant="secondary" size="small" onClick={() => void copy()}>
          Copy ticket
        </Button>
        <StatusLine text={copied ? 'Copied' : null} tag="span" className="shipped-card__status" />
        <StatusLine
          text={opened ? 'Opened in your browser' : null}
          tag="span"
          className="shipped-card__status"
        />
      </div>
      {refusal === null ? null : (
        <p role="alert" className="shipped-card__alert">
          {refusal}
        </p>
      )}
    </section>
  );
}
