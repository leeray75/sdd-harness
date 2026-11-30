// The Add project wizard's view helpers (p4-add-project-wizard, D47): plain functions the wizard components call, with no
// React and no DOM. The shared model (the cards, the guards, the path helpers, the checks gate) is in
// src/shared/add-project.ts; these are the texts, choices and rules the wizard adds on top of it.

import {
  checksBlockAdd,
  defaultContainerRoot,
  defaultProjectName,
  MAX_WIZARD_NAME_LENGTH,
  type BrowseEnvironment,
  type DockerInfo,
  type WhereInfo,
  type WhereCard,
  type WizardCardKind,
  type WizardDockerHost,
  type WizardEnvironment,
} from '../../../shared/add-project';
import type { ProjectCheck, CheckStatus } from '../../../shared/project-checks';
import {
  hasLineBreak,
  parseRules,
  type ModelPolicy,
  type ProjectRules,
  type RoundLimit,
} from '../../../shared/project-rules';

/** The two steps, in order (D49, amends D47's three steps). */
export const STEP_LABELS = ['Where', 'Folder and checks'] as const;

export type WizardStep = 1 | 2;

/** One step pill: done (green, a check), the current step (blue) or a future step (dashed). */
export type PillState = 'done' | 'current' | 'future';

export interface StepPill {
  label: string;
  state: PillState;
}

/** The two pills for the step the wizard is on. */
export function stepPills(step: WizardStep): StepPill[] {
  return STEP_LABELS.map((label, index) => {
    const number = index + 1;
    const state: PillState = number < step ? 'done' : number === step ? 'current' : 'future';
    return { label, state };
  });
}

/** The delay between the last folder edit and the checks, in milliseconds (Design §5). */
export const CHECK_DELAY_MS = 600;

/** The reason Add project waits for an empty folder. */
export const FOLDER_REASON = 'Enter the folder first';

/** The reason Add project waits for when the folder has no usable name (D49: the name comes from the folder). */
export const FOLDER_NAME_REASON =
  'Choose a folder with a name, not a drive or the file system root';

/** A drive letter alone, as `lastSegment` returns it for `C:\`. */
const DRIVE_NAME = /^[A-Za-z]:$/;

/**
 * The name a folder gives its project (`defaultProjectName`), or null when the folder has no usable name: an empty
 * name (the file system root), a drive, a name with a line break, or a name the store would refuse (D49).
 */
export function folderName(root: string): string | null {
  const name = defaultProjectName(root);
  if (name === '' || DRIVE_NAME.test(name) || hasLineBreak(name)) return null;
  if (Array.from(name).length > MAX_WIZARD_NAME_LENGTH) return null;
  return name;
}

/** The choice on the Where step. `kind` is null until a card is picked. */
export interface WhereChoice {
  kind: WizardCardKind | null;
  /** A WSL distribution, for the WSL card. */
  distribution: string;
  /** A saved server id, for the SSH card. */
  server: string;
  /** The Docker host value: `host`, or `wsl:<distribution>` (D44). */
  dockerHost: string;
  /** The folder of the chosen dev container (its devcontainer.local_folder label). */
  container: string;
}

export const EMPTY_CHOICE: WhereChoice = {
  kind: null,
  distribution: '',
  server: '',
  dockerHost: 'host',
  container: '',
};

/** The Docker host a select value names. */
export function dockerHostOf(value: string): WizardDockerHost {
  if (value.startsWith('wsl:')) return { kind: 'wsl', distribution: value.slice('wsl:'.length) };
  return { kind: 'host' };
}

/** The Docker host select's options: This computer, then each WSL distribution on Windows. */
export function dockerChoices(where: WhereInfo | null): { value: string; label: string }[] {
  const choices = [{ value: 'host', label: 'This computer' }];
  if (where !== null && where.platform === 'win32' && where.wsl.installed) {
    for (const distribution of where.wsl.distributions) {
      choices.push({
        value: `wsl:${distribution.name}`,
        label: `WSL · ${distribution.name}`,
      });
    }
  }
  return choices;
}

/** The containers of a Docker detection, for the Container select (a stopped one is disabled). */
export function containerChoices(
  docker: DockerInfo | null,
): { value: string; label: string; disabled: boolean; title: string }[] {
  if (docker === null || !docker.cli || !docker.engine) return [];
  return docker.containers.map((container) => ({
    value: container.folder,
    label: container.name,
    disabled: !container.running,
    title: container.running ? '' : 'Start it to use this',
  }));
}

/**
 * The environment a Where choice names, or null while a part of it is still missing (no distribution, server or
 * container picked). The card's availability is checked separately (canContinueWhere).
 */
export function environmentOfChoice(choice: WhereChoice): WizardEnvironment | null {
  switch (choice.kind) {
    case null:
      return null;
    case 'local':
      return { kind: 'local' };
    case 'wsl':
      return choice.distribution === '' ? null : { kind: 'wsl', distribution: choice.distribution };
    case 'ssh':
      return choice.server === '' ? null : { kind: 'ssh', server: choice.server };
    case 'container':
      return choice.container === ''
        ? null
        : {
            kind: 'container',
            folder: choice.container,
            docker: dockerHostOf(choice.dockerHost),
          };
  }
}

/** True when the chosen card is available and its selects name a complete environment: Continue may go on. */
export function canContinueWhere(choice: WhereChoice, cards: readonly WhereCard[]): boolean {
  return whereBlock(choice, cards) === null;
}

/**
 * The reason Continue on the Where step waits: no card picked, the facts still loading, the card unavailable (its own
 * fix text), or a select still empty. Null when Continue may go on.
 */
export function whereBlock(choice: WhereChoice, cards: readonly WhereCard[]): string | null {
  if (choice.kind === null) return 'Choose a place first';
  const card = cards.find((item) => item.kind === choice.kind);
  if (card === undefined) return 'Looking at this computer…';
  if (!card.available) return card.detail;
  if (environmentOfChoice(choice) === null) return 'Choose the item this place needs';
  return null;
}

/** The place's name for the Folder step's header: This computer, WSL · <distribution>, Server · <name>, Container · <name>. */
export function placeText(
  environment: WizardEnvironment,
  names: { serverName?: string; containerName?: string },
): string {
  switch (environment.kind) {
    case 'local':
      return 'This computer';
    case 'wsl':
      return `WSL · ${environment.distribution}`;
    case 'ssh':
      return `Server · ${names.serverName ?? ''}`;
    case 'container':
      return `Container · ${names.containerName ?? ''}`;
  }
}

/** The folder a new wizard starts with: a container's root inside the container, and empty for the other places. */
export function startingFolder(environment: WizardEnvironment): string {
  return environment.kind === 'container' ? defaultContainerRoot(environment.folder) : '';
}

/** True for the places that have a folder dialog (Design §5): This computer and WSL only. */
export function canBrowse(environment: WizardEnvironment): boolean {
  return environment.kind === 'local' || environment.kind === 'wsl';
}

/** A stable key for an environment, so an effect can tell that the place changed. */
export function environmentKey(environment: WizardEnvironment): string {
  return JSON.stringify(environment);
}

/** The status text of a check: a glyph and a word, so the status is never colour alone (WCAG 2.2 AA). */
export function checkStatusText(status: CheckStatus): { glyph: string; word: string } {
  switch (status) {
    case 'ok':
      return { glyph: '✓', word: 'Passed' };
    case 'warn':
      return { glyph: '!', word: 'Warning' };
    case 'info':
      return { glyph: 'i', word: 'Note' };
    case 'fail':
      return { glyph: '×', word: 'Failed' };
    case 'not-checked':
      return { glyph: '–', word: 'Not checked' };
  }
}

/** The reason a commit message is refused, or null when it passes (parseRules, the store's rule). */
export function commitProblem(commitFormat: string): string | null {
  const parsed = parseRules({ commitFormat });
  return parsed.ok ? null : parsed.reason;
}

/** The rules the Rules step would store, or the reason they are refused. */
export function rulesFromForm(
  roundLimit: RoundLimit,
  modelPolicy: ModelPolicy,
  commitFormat: string,
): { ok: true; rules: ProjectRules } | { ok: false; reason: string } {
  const parsed = parseRules({ roundLimit, modelPolicy, commitFormat });
  return parsed.ok ? { ok: true, rules: parsed.rules } : { ok: false, reason: parsed.reason };
}

/**
 * The reason Add project waits for, in this order (D49): no folder; a folder with no usable name; a git check that is
 * not ok; a commit message that parseRules refuses. Null when Add project can run.
 */
export function addBlock(
  root: string,
  checks: readonly ProjectCheck[] | null,
  commitFormat: string,
): string | null {
  if (root === '') return FOLDER_REASON;
  if (folderName(root) === null) return FOLDER_NAME_REASON;
  const git = checksBlockAdd(checks);
  if (git !== null) return git;
  return commitProblem(commitFormat);
}

/** The round limit options, the default first (Design §6). */
export const ROUND_OPTIONS: readonly RoundLimit[] = [3, 2, 1];

/** The model policy options. Custom is shown and disabled until model routing (phase 8). */
export const MODEL_OPTIONS: readonly {
  value: ModelPolicy;
  label: string;
  disabled: boolean;
  title: string;
}[] = [
  { value: 'defaults', label: 'Use my defaults', disabled: false, title: '' },
  { value: 'self-hosted-only', label: 'Self-hosted only', disabled: false, title: '' },
  {
    value: 'custom',
    label: 'Custom',
    disabled: true,
    title: 'Comes with model routing (later phase)',
  },
];

/** The two locked rules: shown as switches, checked and disabled, with their one-line explanation (AC6). */
export const LOCKED_RULES: readonly { title: string; line: string }[] = [
  {
    title: 'Code changes need an approved spec',
    line: "Agents can't edit source files until you approve a spec",
  },
  {
    title: 'Review before every result',
    line: 'A separate reviewer checks the code against the spec',
  },
];

/**
 * The choice with its selects filled in as far as the facts allow: a WSL card takes the default distribution (the
 * default first), and an SSH card the first trusted server. A container is never picked for the user.
 */
export function choiceWithDefaults(choice: WhereChoice, where: WhereInfo | null): WhereChoice {
  if (where === null) return choice;
  if (choice.kind === 'wsl' && choice.distribution === '' && where.wsl.installed) {
    const distributions = [...where.wsl.distributions].sort(
      (a, b) => Number(b.isDefault) - Number(a.isDefault),
    );
    const first = distributions[0];
    return first === undefined ? choice : { ...choice, distribution: first.name };
  }
  if (choice.kind === 'ssh' && choice.server === '') {
    const first = where.servers.find((server) => server.trusted);
    return first === undefined ? choice : { ...choice, server: first.id };
  }
  return choice;
}

/** The WSL distributions a select lists, the default first. */
export function distributionsFirst(where: WhereInfo): { name: string; isDefault: boolean }[] {
  if (!where.wsl.installed) return [];
  return [...where.wsl.distributions].sort((a, b) => Number(b.isDefault) - Number(a.isDefault));
}

/**
 * The folder dialog's environment for a place: This computer, or a WSL distribution. Null for the other places, which
 * have no dialog (Design §5).
 */
export function browseEnvironmentOf(environment: WizardEnvironment): BrowseEnvironment | null {
  if (environment.kind === 'local') return { kind: 'local' };
  if (environment.kind === 'wsl') return { kind: 'wsl', distribution: environment.distribution };
  return null;
}
