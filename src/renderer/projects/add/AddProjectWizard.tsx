import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Button } from '../../components/Button';
import {
  defaultProjectName,
  whereCards,
  type AddProjectRequest,
  type DockerInfo,
  type WhereCard,
  type WhereInfo,
  type WizardEnvironment,
} from '../../../shared/add-project';
import type { ProjectCheck } from '../../../shared/project-checks';
import type { ModelPolicy, RoundLimit } from '../../../shared/project-rules';
import { createLatestGate } from '../view';
import { FolderStep } from './FolderStep';
import { NextBar } from './NextBar';
import { RulesStep } from './RulesStep';
import { StepPills } from './StepPills';
import { WhereStep } from './WhereStep';
import {
  addBlock,
  browseEnvironmentOf,
  CHECK_DELAY_MS,
  canContinueWhere,
  dockerHostOf,
  EMPTY_CHOICE,
  environmentKey,
  environmentOfChoice,
  folderBlock,
  placeText,
  rulesFromForm,
  startingFolder,
  whereBlock,
  type WhereChoice,
  type WizardStep,
} from './view';
import './AddProject.css';

export interface AddProjectWizardProps {
  /** Called when the wizard is done: Cancel, or a successful add. The screen goes back to Projects. */
  onDone: () => void;
}

const FAILED_REASON = 'the action failed';

/**
 * The Add project wizard (p4-add-project-wizard, D47): three steps, Where, Folder and checks, and Rules and models. Each
 * step reads its facts through the wizard's bridge calls, and main checks each request again. Nothing is stored until
 * Add project on the last step succeeds.
 */
export function AddProjectWizard({ onDone }: AddProjectWizardProps) {
  const [step, setStep] = useState<WizardStep>(1);
  const reasonId = useId();

  // The Where step: the facts, the Docker detection and the choice.
  const [where, setWhere] = useState<WhereInfo | null>(null);
  const [whereFailed, setWhereFailed] = useState(false);
  const [docker, setDocker] = useState<DockerInfo | null>(null);
  const [choice, setChoice] = useState<WhereChoice>(EMPTY_CHOICE);
  const dockerGate = useRef(createLatestGate());

  // The place the user chose, and the folder step's fields.
  const [environment, setEnvironment] = useState<WizardEnvironment | null>(null);
  const [folder, setFolder] = useState('');
  const [name, setName] = useState('');
  const [nameEdited, setNameEdited] = useState(false);
  const [checks, setChecks] = useState<ProjectCheck[] | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkRefusal, setCheckRefusal] = useState<string | null>(null);
  const [browseRefusal, setBrowseRefusal] = useState<string | null>(null);
  const checkGate = useRef(createLatestGate());

  // The rules step.
  const [roundLimit, setRoundLimit] = useState<RoundLimit>(3);
  const [modelPolicy, setModelPolicy] = useState<ModelPolicy>('defaults');
  const [commitFormat, setCommitFormat] = useState('{ticket}: {summary}');
  const [busy, setBusy] = useState(false);
  const [addRefusal, setAddRefusal] = useState<string | null>(null);

  // On open: the facts and the Docker detection for This computer, asked separately so no card waits for Docker.
  useEffect(() => {
    let active = true;
    window.harness.addProject.where().then(
      (info) => {
        if (active) setWhere(info);
      },
      () => {
        if (active) setWhereFailed(true);
      },
    );
    const request = dockerGate.current.next();
    window.harness.addProject.docker({ docker: { kind: 'host' } }).then(
      (info) => {
        if (dockerGate.current.isLatest(request)) setDocker(info);
      },
      () => {
        if (dockerGate.current.isLatest(request)) setDocker({ cli: false });
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const cards: WhereCard[] = where === null ? [] : whereCards(where, docker);

  /** Asks for the Docker detection of a host again. Only the newest answer is shown (Design §3). */
  function detectDocker(value: string) {
    const request = dockerGate.current.next();
    setDocker(null);
    window.harness.addProject.docker({ docker: dockerHostOf(value) }).then(
      (info) => {
        if (dockerGate.current.isLatest(request)) setDocker(info);
      },
      () => {
        if (dockerGate.current.isLatest(request)) setDocker({ cli: false });
      },
    );
  }

  /** Runs the five checks of a folder. Only the newest run's answer is shown; an older one is dropped. */
  const runChecks = useCallback((place: WizardEnvironment, root: string) => {
    const request = checkGate.current.next();
    if (root === '') {
      setChecks(null);
      setChecking(false);
      setCheckRefusal(null);
      return;
    }
    setChecking(true);
    setCheckRefusal(null);
    window.harness.addProject.checks({ environment: place, root }).then(
      (result) => {
        if (!checkGate.current.isLatest(request)) return;
        setChecking(false);
        if (result.ok) {
          setChecks(result.checks);
        } else {
          setChecks(null);
          setCheckRefusal(result.reason);
        }
      },
      () => {
        if (!checkGate.current.isLatest(request)) return;
        setChecking(false);
        setChecks(null);
        setCheckRefusal(FAILED_REASON);
      },
    );
  }, []);

  // The checks run CHECK_DELAY_MS after the last folder edit (Design §5).
  useEffect(() => {
    if (step !== 2 || environment === null) return;
    const timer = window.setTimeout(() => runChecks(environment, folder), CHECK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [step, environment, folder, runChecks]);

  /** A new folder: the checks of the old one no longer count, and the name follows it until the user types one. */
  function changeFolder(value: string) {
    setFolder(value);
    setChecks(null);
    setCheckRefusal(null);
    if (!nameEdited) setName(defaultProjectName(value));
  }

  function changeName(value: string) {
    setName(value);
    setNameEdited(true);
  }

  /**
   * A saved server changed in the Add server dialog or the remove confirmation: the facts are read again (D48). When a
   * server was pinned, the SSH card is chosen with that server, so the user can continue at once.
   */
  function serversChanged(trusted: string | null) {
    void window.harness.addProject.where().then(
      (info) => {
        setWhere(info);
        if (trusted !== null) {
          setChoice((previous) => ({ ...previous, kind: 'ssh', server: trusted }));
        }
      },
      () => undefined,
    );
  }

  /** Continue on the Where step: the chosen place becomes the environment, and its folder starts. */
  function continueToFolder() {
    if (!canContinueWhere(choice, cards)) return;
    const next = environmentOfChoice(choice);
    if (next === null) return;
    if (environment === null || environmentKey(environment) !== environmentKey(next)) {
      const start = startingFolder(next);
      setEnvironment(next);
      setFolder(start);
      setName(defaultProjectName(start));
      setNameEdited(false);
      setChecks(null);
      setCheckRefusal(null);
      setBrowseRefusal(null);
    }
    setStep(2);
  }

  /** The folder dialog (This computer or WSL only). A pick that is the same folder checks it at once. */
  async function browse() {
    if (environment === null) return;
    const target = browseEnvironmentOf(environment);
    if (target === null) return;
    setBrowseRefusal(null);
    try {
      const result = await window.harness.addProject.browse({ environment: target });
      if (!result.ok) {
        setBrowseRefusal(result.reason);
        return;
      }
      if (result.path === null) return;
      if (result.path === folder) {
        runChecks(environment, folder);
      } else {
        changeFolder(result.path);
      }
    } catch {
      setBrowseRefusal(FAILED_REASON);
    }
  }

  /** Add project on the last step. A refusal shows in the alert line; success goes back to Projects. */
  async function addProject() {
    if (environment === null) return;
    const rules = rulesFromForm(roundLimit, modelPolicy, commitFormat);
    if (!rules.ok) {
      setAddRefusal(rules.reason);
      return;
    }
    const request: AddProjectRequest = { name, environment, root: folder, rules: rules.rules };
    setBusy(true);
    setAddRefusal(null);
    try {
      const result = await window.harness.addProject.add(request);
      if (result.ok) {
        onDone();
        return;
      }
      setAddRefusal(result.reason);
    } catch {
      setAddRefusal(FAILED_REASON);
    }
    setBusy(false);
  }

  // The subtitle names the place once one is chosen (Design §4).
  const serverName =
    environment?.kind === 'ssh'
      ? where?.servers.find((server) => server.id === environment.server)?.name
      : undefined;
  const containerName =
    environment?.kind === 'container'
      ? docker?.cli && docker.engine
        ? docker.containers.find((item) => item.folder === environment.folder)?.name
        : undefined
      : undefined;
  const subtitle =
    step === 1 || environment === null
      ? 'Where does the code live?'
      : placeText(environment, { serverName, containerName });

  // The reason each step's primary action waits, shown beside it and on its title.
  const whereReason = step === 1 ? whereBlock(choice, cards) : null;
  const folderReason =
    step === 2 && environment !== null ? folderBlock(folder, name, checks) : null;
  const rulesReason = step === 3 ? addBlock(folder, name, checks, commitFormat) : null;
  const rulesCheck = rulesFromForm(roundLimit, modelPolicy, commitFormat);
  const commitReason = step === 3 && !rulesCheck.ok ? rulesCheck.reason : null;

  return (
    <div className="add-wizard">
      <div className="add-head">
        <h1 className="add-title">Add a project</h1>
        <p className="add-subtitle">{subtitle}</p>
      </div>

      <StepPills step={step} />

      {step === 1 ? (
        <WhereStep
          where={where}
          whereFailed={whereFailed}
          cards={cards}
          docker={docker}
          choice={choice}
          onChoice={setChoice}
          onDockerHost={detectDocker}
          onServersChanged={serversChanged}
        />
      ) : null}

      {step === 2 && environment !== null ? (
        <FolderStep
          environment={environment}
          folder={folder}
          onFolder={changeFolder}
          onBrowse={() => void browse()}
          name={name}
          onName={changeName}
          checks={checks}
          checking={checking}
          checkRefusal={checkRefusal}
          browseRefusal={browseRefusal}
          onCheckAgain={() => runChecks(environment, folder)}
        />
      ) : null}

      {step === 3 ? (
        <RulesStep
          roundLimit={roundLimit}
          onRoundLimit={setRoundLimit}
          modelPolicy={modelPolicy}
          onModelPolicy={setModelPolicy}
          commitFormat={commitFormat}
          onCommitFormat={setCommitFormat}
          commitReason={commitReason}
        />
      ) : null}

      {step === 1 ? (
        <NextBar title="Next: choose the folder">
          <Button
            variant="primary"
            disabled={whereReason !== null}
            title={whereReason ?? undefined}
            aria-describedby={whereReason === null ? undefined : reasonId}
            onClick={continueToFolder}
          >
            Continue
          </Button>
          <Button variant="ghost" onClick={onDone}>
            Cancel
          </Button>
          {whereReason === null ? null : (
            <span id={reasonId} className="add-reason">
              {whereReason}
            </span>
          )}
        </NextBar>
      ) : null}

      {step === 2 ? (
        <NextBar title="Next: set the rules and models">
          <Button variant="ghost" onClick={() => setStep(1)}>
            Back
          </Button>
          <Button
            variant="primary"
            disabled={folderReason !== null}
            title={folderReason ?? undefined}
            aria-describedby={folderReason === null ? undefined : reasonId}
            onClick={() => setStep(3)}
          >
            Continue
          </Button>
          {folderReason === null ? null : (
            <span id={reasonId} className="add-reason">
              {folderReason}
            </span>
          )}
        </NextBar>
      ) : null}

      {step === 3 ? (
        <NextBar
          title={name === '' ? 'Add project' : `Add ${name}`}
          text="You can change these later from the project's menu"
        >
          <Button variant="ghost" onClick={() => setStep(2)} disabled={busy}>
            Back
          </Button>
          <Button
            variant="primary"
            disabled={busy || rulesReason !== null}
            title={rulesReason ?? undefined}
            aria-describedby={rulesReason === null ? undefined : reasonId}
            onClick={() => void addProject()}
          >
            {busy ? <span className="add-spinner" aria-hidden="true" /> : null}
            Add project
          </Button>
          {rulesReason === null ? null : (
            <span id={reasonId} className="add-reason">
              {rulesReason}
            </span>
          )}
          {addRefusal === null ? null : (
            <p role="alert" className="add-alert add-alert--block">
              {addRefusal}
            </p>
          )}
        </NextBar>
      ) : null}
    </div>
  );
}
