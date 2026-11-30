import { useId, type ReactNode } from 'react';
import { Button } from '../../components/Button';
import type { WizardEnvironment } from '../../../shared/add-project';
import type { CheckStatus, ProjectCheck } from '../../../shared/project-checks';
import { canBrowse, checkStatusText } from './view';

export interface FolderStepProps {
  environment: WizardEnvironment;
  folder: string;
  onFolder: (value: string) => void;
  onBrowse: () => void;
  /** The checks of the newest run, or null when none has answered for this folder. */
  checks: ProjectCheck[] | null;
  /** True while a run is in progress: skeleton rows show instead of the list. */
  checking: boolean;
  /** The fixed reason the checks could not run, shown in place of the list. */
  checkRefusal: string | null;
  /** The reason the folder dialog refused, shown beside Browse. */
  browseRefusal: string | null;
  onCheckAgain: () => void;
  /** The rules column, beside the checks (D49). */
  rules: ReactNode;
}

const SKELETON_ROWS = 5;

/** The shape of each status icon. The shape differs by status, so the status is never colour alone. */
const ICON_SHAPES: Record<CheckStatus, ReactNode> = {
  ok: <path d="M5 12l5 5 9-10" />,
  warn: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v6M12 16.5h.01" />
    </>
  ),
  info: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </>
  ),
  fail: <path d="M6 6l12 12M18 6L6 18" />,
  'not-checked': <path d="M6 12h12" />,
};

/**
 * The Folder and checks step (Design §4, D49): the folder row across the page, then the checks at the left and the
 * rules (passed in as `rules`) at the right.
 */
export function FolderStep({
  environment,
  folder,
  onFolder,
  onBrowse,
  checks,
  checking,
  checkRefusal,
  browseRefusal,
  onCheckAgain,
  rules,
}: FolderStepProps) {
  const checkAgainReasonId = useId();
  const checkAgainReason = checking
    ? 'The checks are running'
    : folder === ''
      ? 'Enter the folder first'
      : null;
  const browsable = canBrowse(environment);
  return (
    <div className="add-folder">
      <div className="add-field">
        <label className="add-field__label" htmlFor="add-folder-input">
          Folder
        </label>
        <div className="add-row">
          <input
            id="add-folder-input"
            className="add-input add-input--mono"
            type="text"
            value={folder}
            spellCheck={false}
            onChange={(event) => onFolder(event.target.value)}
          />
          {browsable ? (
            <Button variant="secondary" onClick={onBrowse}>
              Browse
            </Button>
          ) : null}
        </div>
        {browseRefusal === null ? null : (
          <p role="alert" className="add-alert">
            {browseRefusal}
          </p>
        )}
      </div>

      <div className="add-columns">
        <section className="add-checks" aria-labelledby="add-checks-title">
          <div className="add-checks__head">
            <h2 id="add-checks-title" className="add-checks__title">
              Checks
            </h2>
            <span className="add-muted">run automatically</span>
            <Button
              variant="ghost"
              size="small"
              onClick={onCheckAgain}
              disabled={checkAgainReason !== null}
              title={checkAgainReason ?? undefined}
              aria-describedby={checkAgainReason === null ? undefined : checkAgainReasonId}
            >
              Check again
            </Button>
            {checkAgainReason === null ? null : (
              <span id={checkAgainReasonId} className="sr-only">
                {checkAgainReason}
              </span>
            )}
          </div>

          {checkRefusal === null ? null : (
            <p role="alert" className="add-alert">
              {checkRefusal}
            </p>
          )}

          <ul className="add-check-list" aria-busy={checking}>
            {checking || checks === null
              ? Array.from({ length: SKELETON_ROWS }, (_, index) => (
                  <li key={index} className="add-check add-check--skeleton" aria-hidden="true" />
                ))
              : checks.map((check) => <CheckRow key={check.id} check={check} />)}
          </ul>
        </section>

        {rules}
      </div>
    </div>
  );
}

/** One check, as a row with no box: its status icon, a status word for screen readers, the title, detail and fix. */
function CheckRow({ check }: { check: ProjectCheck }) {
  const status = checkStatusText(check.status);
  return (
    <li className={`add-check add-check--${check.status}`}>
      <svg
        className="add-check__icon"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        aria-hidden="true"
      >
        {ICON_SHAPES[check.status]}
      </svg>
      <span className="sr-only">{status.word}</span>
      <span className="add-check__text">
        <span className="add-check__title">{check.title}</span>
        <span className="add-check__detail">{check.detail}</span>
        {check.fix === undefined ? null : <span className="add-check__fix">{check.fix}</span>}
      </span>
      {check.id === 'tracker' ? (
        <Button
          variant="secondary"
          size="small"
          disabled
          title={check.fix ?? 'Connecting a tracker comes in a later phase'}
          aria-describedby={`add-tracker-reason-${check.id}`}
        >
          Connect tracker
        </Button>
      ) : null}
      {check.id === 'tracker' ? (
        <span id={`add-tracker-reason-${check.id}`} className="sr-only">
          {check.fix ?? 'Connecting a tracker comes in a later phase'}
        </span>
      ) : null}
    </li>
  );
}
