import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import {
  NEXT_BAR_TEXTS,
  type NextBar,
  type NextBarAction,
  type NextBarButton,
  type NextBarStyle,
} from '../../shared/next-bar';
import './NextBar.css';

// The Next bar (p6-next-bar, D58, Design §6): the one next action of the feature or the chat, above the message box. Its
// style, sentence, explanation and buttons come from nextBarOf (src/shared/next-bar.ts); this component only shows them
// and calls the parent's handlers. A button with a reason is disabled, and the reason is its title and its description.
// A refusal shows in an alert line under the bar. The bar takes focus when its style changes to amber, unless the
// message box holds text (Design §11).

/** What an action returned: done, or the reason it was refused. */
export type NextBarOutcome = { ok: true } | { ok: false; reason: string };

export interface NextBarProps {
  bar: NextBar;
  /** False while the message box holds text: an amber bar then does not take focus. */
  focusOnAmber: boolean;
  /** Stops the open session's reply. */
  onStop: () => Promise<NextBarOutcome>;
  /** Approve plan (D58). Called from the click, so the call is the user's gesture. */
  onApprovePlan: () => Promise<NextBarOutcome>;
  /** Approve spec, through the human-only channel. Called from the click, so the click is the gesture (D3). */
  onApproveSpec: () => Promise<NextBarOutcome>;
  /** Focuses the message box and asks for the changes in it. */
  onAskForChanges: () => void;
  /** Start build (D59): starts the feature's build; the call's refusal is shown in the bar. */
  onStartBuild: () => Promise<NextBarOutcome>;
  /** Not now (D59): focuses the message box and changes nothing else. */
  onNotNow: () => void;
  /** See every step (D59): opens the build ledger in the reader. */
  onSeeEverySteps: () => void;
  /** Pause (D59): asks the build to pause after its current step. */
  onPause: () => Promise<NextBarOutcome>;
  /** Continue (D59): the paused build's continue. */
  onContinue: () => Promise<NextBarOutcome>;
  /** Revise the spec (D59): the build's revise, then the human-only edit from the same click. */
  onRevise: () => Promise<NextBarOutcome>;
  /** Stop the build (D59): the paused build's stop. */
  onStopBuild: () => Promise<NextBarOutcome>;
  /** Approve and push, or Push again (D60): the human-only approve-result, from the click. */
  onApproveResult: () => Promise<NextBarOutcome>;
  /** Mark as done (D60): the human-only mark-done, from the click. */
  onMarkDone: () => Promise<NextBarOutcome>;
  /** Not yet (D60): focuses the message box and changes nothing else. */
  onNotYet: () => void;
  /** Copy ticket (D60): copies the child ticket draft to the clipboard. */
  onCopyTicket: () => Promise<NextBarOutcome>;
  /** Start next feature (D61): reads the carried summary and opens the New feature screen with it. */
  onStartNextFeature: () => Promise<NextBarOutcome>;
  /** Open pull request (D61): opens GitHub's new pull request page for the pushed branch. */
  onOpenPullRequest: () => Promise<NextBarOutcome>;
}

/** The icon tile of the bar: a spinner while Claude works, a check when it is done, a dot otherwise. */
function TileIcon({ style }: { style: NextBarStyle }) {
  if (style === 'working') return <span className="next-bar__spinner" />;
  if (style === 'amber') {
    // The gate's lock, as the design draws it (docs/design/png/Main.png).
    return (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        aria-hidden="true"
      >
        <rect x="5" y="11" width="14" height="10" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
    );
  }
  if (style === 'green') {
    return (
      <svg
        width="14"
        height="14"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        aria-hidden="true"
      >
        <path d="M5 12.5l4.5 4.5L19 7.5" />
      </svg>
    );
  }
  return <span className="next-bar__dot" />;
}

/** One button of the bar. Its reason, when it is disabled, is its title and a visually hidden description. */
function NextButton({
  button,
  busy,
  onPress,
}: {
  button: NextBarButton;
  busy: boolean;
  onPress: () => void;
}) {
  const reasonId = useId();
  const reason = button.disabledReason;
  return (
    <>
      <Button
        variant={button.variant}
        size="small"
        data-next-action={button.action}
        disabled={reason !== null || busy}
        title={reason ?? undefined}
        aria-describedby={reason === null ? undefined : reasonId}
        onClick={onPress}
      >
        {button.label}
      </Button>
      {reason === null ? null : (
        <span id={reasonId} className="sr-only">
          {reason}
        </span>
      )}
    </>
  );
}

export function NextBarView({
  bar,
  focusOnAmber,
  onStop,
  onApprovePlan,
  onApproveSpec,
  onAskForChanges,
  onStartBuild,
  onNotNow,
  onSeeEverySteps,
  onPause,
  onContinue,
  onRevise,
  onStopBuild,
  onApproveResult,
  onMarkDone,
  onNotYet,
  onCopyTicket,
  onStartNextFeature,
  onOpenPullRequest,
}: NextBarProps): ReactNode {
  const barRef = useRef<HTMLElement>(null);
  const [pending, setPending] = useState<NextBarAction | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  // Open pull request's success status (D61): shown until the next press.
  const [opened, setOpened] = useState(false);
  const allowFocus = useRef(focusOnAmber);
  useEffect(() => {
    allowFocus.current = focusOnAmber;
  }, [focusOnAmber]);

  // The focus rule (Design §11): once per change to amber, not on every render. The first render counts as a change.
  const lastStyle = useRef<NextBarStyle | null>(null);
  useEffect(() => {
    const changed = lastStyle.current !== bar.style;
    lastStyle.current = bar.style;
    if (changed && bar.style === 'amber' && allowFocus.current) barRef.current?.focus();
  }, [bar.style]);

  /** Runs one button. The handler is called at once, before any await, so the click stays the gesture. */
  function press(action: NextBarAction) {
    if (action === 'ask-for-changes') {
      onAskForChanges();
      return;
    }
    if (action === 'not-now') {
      onNotNow();
      return;
    }
    if (action === 'see-every-step') {
      onSeeEverySteps();
      return;
    }
    if (action === 'not-yet') {
      onNotYet();
      return;
    }
    setRefusal(null);
    setOpened(false);
    setPending(action);
    const handler = handlerOf(action);
    handler().then(
      (result) => {
        setPending(null);
        if (!result.ok) setRefusal(result.reason);
        else if (action === 'open-pull-request') setOpened(true);
      },
      () => {
        setPending(null);
        setRefusal(NEXT_BAR_TEXTS.failed);
      },
    );
  }

  /** The call behind a button that goes through a result: its handler, given by the parent. */
  function handlerOf(
    action: Exclude<NextBarAction, 'ask-for-changes' | 'not-now' | 'see-every-step' | 'not-yet'>,
  ): () => Promise<NextBarOutcome> {
    switch (action) {
      case 'stop':
        return onStop;
      case 'approve-result':
        return onApproveResult;
      case 'mark-done':
        return onMarkDone;
      case 'copy-ticket':
        return onCopyTicket;
      case 'start-next-feature':
        return onStartNextFeature;
      case 'open-pull-request':
        return onOpenPullRequest;
      case 'approve-plan':
        return onApprovePlan;
      case 'approve-spec':
        return onApproveSpec;
      case 'start-build':
        return onStartBuild;
      case 'pause':
        return onPause;
      case 'continue':
        return onContinue;
      case 'revise':
        return onRevise;
      case 'stop-build':
        return onStopBuild;
    }
  }

  return (
    <section
      ref={barRef}
      tabIndex={-1}
      aria-label={NEXT_BAR_TEXTS.label}
      aria-live="polite"
      className={`next-bar next-bar--${bar.style}`}
    >
      <div className="next-bar__main">
        <span className="next-bar__tile" aria-hidden="true">
          <TileIcon style={bar.style} />
        </span>
        <div className="next-bar__text">
          <p className="next-bar__label">{NEXT_BAR_TEXTS.label}</p>
          <p className="next-bar__sentence">{bar.sentence}</p>
          <p className="next-bar__explanation">{bar.explanation}</p>
        </div>
        {bar.buttons.length === 0 ? null : (
          <div className="next-bar__buttons">
            {bar.buttons.map((button) => (
              <NextButton
                key={button.action}
                button={button}
                busy={pending !== null && pending === button.action}
                onPress={() => press(button.action)}
              />
            ))}
          </div>
        )}
      </div>
      {refusal === null ? null : (
        <p role="alert" className="next-bar__alert">
          {refusal}
        </p>
      )}
      {opened ? (
        <p role="status" className="next-bar__status">
          Opened in your browser
        </p>
      ) : null}
    </section>
  );
}
