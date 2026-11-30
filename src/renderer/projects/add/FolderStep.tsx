import { useId } from 'react';
import { Button } from '../../components/Button';
import type { WizardEnvironment } from '../../../shared/add-project';
import type { ProjectCheck } from '../../../shared/project-checks';
import { canBrowse, checkStatusText } from './view';

export interface FolderStepProps {
  environment: WizardEnvironment;
  folder: string;
  onFolder: (value: string) => void;
  onBrowse: () => void;
  name: string;
  onName: (value: string) => void;
  /** The checks of the newest run, or null when none has answered for this folder. */
  checks: ProjectCheck[] | null;
  /** True while a run is in progress: skeleton rows show instead of the list. */
  checking: boolean;
  /** The fixed reason the checks could not run, shown in place of the list. */
  checkRefusal: string | null;
  /** The reason the folder dialog refused, shown beside Browse. */
  browseRefusal: string | null;
  onCheckAgain: () => void;
}

const SKELETON_ROWS = 5;

/** The Folder and checks step (Design §4): the folder, the project name, and the five checks. */
export function FolderStep({
  environment,
  folder,
  onFolder,
  onBrowse,
  name,
  onName,
  checks,
  checking,
  checkRefusal,
  browseRefusal,
  onCheckAgain,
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

      <div className="add-field">
        <label className="add-field__label" htmlFor="add-name-input">
          Project name
        </label>
        <input
          id="add-name-input"
          className="add-input"
          type="text"
          value={name}
          onChange={(event) => onName(event.target.value)}
        />
      </div>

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
    </div>
  );
}

/** One check: its status as a glyph and a word, its title, its detail and the fix. */
function CheckRow({ check }: { check: ProjectCheck }) {
  const status = checkStatusText(check.status);
  return (
    <li className={`add-check add-check--${check.status}`}>
      <span className="add-check__status">
        <span aria-hidden="true" className="add-check__glyph">
          {status.glyph}
        </span>
        <span className="add-check__word">{status.word}</span>
      </span>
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
