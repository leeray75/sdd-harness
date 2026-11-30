import { describe, expect, it } from 'vitest';
import {
  browseEnvironmentOf,
  choiceWithDefaults,
  whereBlock,
  canContinueWhere,
  canBrowse,
  checkStatusText,
  commitProblem,
  containerChoices,
  dockerChoices,
  dockerHostOf,
  EMPTY_CHOICE,
  environmentKey,
  environmentOfChoice,
  FOLDER_NAME_REASON,
  FOLDER_REASON,
  folderName,
  addBlock,
  LOCKED_RULES,
  MODEL_OPTIONS,
  placeText,
  ROUND_OPTIONS,
  rulesFromForm,
  startingFolder,
  stepPills,
} from '../../src/renderer/projects/add/view';
import type { DockerInfo, WhereCard, WhereInfo } from '../../src/shared/add-project';
import type { ProjectCheck } from '../../src/shared/project-checks';

const SERVER = '6f1d2c3a-1111-4222-8333-944455556666';

const WHERE: WhereInfo = {
  platform: 'win32',
  wsl: {
    installed: true,
    distributions: [
      { name: 'Ubuntu-24.04', isDefault: true },
      { name: 'Debian', isDefault: false },
    ],
  },
  servers: [{ id: SERVER, name: 'build-01', trusted: true }],
};

function card(kind: WhereCard['kind'], available: boolean): WhereCard {
  return { kind, title: kind, line: '', detail: '', tone: available ? 'ready' : 'fix', available };
}

describe('stepPills', () => {
  it('has two steps: the current one is blue, the one before is done, the one after is future', () => {
    expect(stepPills(1).map((pill) => pill.state)).toEqual(['current', 'future']);
    expect(stepPills(2).map((pill) => pill.state)).toEqual(['done', 'current']);
    expect(stepPills(2).map((pill) => pill.label)).toEqual(['Where', 'Folder and checks']);
  });
});

describe('the name and the folder', () => {
  it('takes the name from the folder, and refuses a folder with no usable name (D49)', () => {
    expect(folderName('C:\\repo')).toBe('repo');
    expect(folderName('/home/me/api-gateway/')).toBe('api-gateway');
    expect(folderName('C:\\')).toBeNull();
    expect(folderName('C:/')).toBeNull();
    expect(folderName('/')).toBeNull();
    expect(folderName('/home/me/a\nb')).toBeNull();
    expect(folderName('/home/me/' + 'n'.repeat(81))).toBe('n'.repeat(80));
  });

  it('starts a container folder at its root inside the container, and other places empty', () => {
    expect(
      startingFolder({ kind: 'container', folder: 'C:\\repo', docker: { kind: 'host' } }),
    ).toBe('/workspaces/repo');
    expect(startingFolder({ kind: 'local' })).toBe('');
    expect(canBrowse({ kind: 'local' })).toBe(true);
    expect(canBrowse({ kind: 'wsl', distribution: 'Ubuntu' })).toBe(true);
    expect(canBrowse({ kind: 'ssh', server: SERVER })).toBe(false);
  });

  it('blocks Add project on no folder, then a folder with no usable name, then the checks', () => {
    const passing: ProjectCheck[] = [{ id: 'git', status: 'ok', title: 'Git', detail: 'ok' }];
    const git = (status: ProjectCheck['status'], detail = 'x'): ProjectCheck[] => [
      { id: 'git', status, title: 'Git', detail },
    ];
    expect(addBlock('', null, '{ticket}: {summary}')).toBe(FOLDER_REASON);
    expect(addBlock('C:\\', passing, '{ticket}: {summary}')).toBe(FOLDER_NAME_REASON);
    expect(addBlock('/', passing, '{ticket}: {summary}')).toBe(FOLDER_NAME_REASON);
    expect(addBlock('/home/me/a\nb', passing, '{ticket}: {summary}')).toBe(FOLDER_NAME_REASON);
    expect(addBlock('C:\\repo', null, '{ticket}: {summary}')).toBe('Check the folder first');
    expect(addBlock('C:\\repo', git('fail', 'not a git repository'), '{ticket}: {summary}')).toBe(
      'not a git repository',
    );
    expect(FOLDER_NAME_REASON).toBe(
      'Choose a folder with a name, not a drive or the file system root',
    );
  });
});

describe('the Where choice', () => {
  it('names an environment for each card, and nothing while a select is empty', () => {
    expect(environmentOfChoice({ ...EMPTY_CHOICE, kind: 'local' })).toEqual({ kind: 'local' });
    expect(
      environmentOfChoice({ ...EMPTY_CHOICE, kind: 'wsl', distribution: 'Ubuntu-24.04' }),
    ).toEqual({ kind: 'wsl', distribution: 'Ubuntu-24.04' });
    expect(environmentOfChoice({ ...EMPTY_CHOICE, kind: 'wsl' })).toBeNull();
    expect(environmentOfChoice({ ...EMPTY_CHOICE, kind: 'ssh', server: SERVER })).toEqual({
      kind: 'ssh',
      server: SERVER,
    });
    expect(
      environmentOfChoice({
        ...EMPTY_CHOICE,
        kind: 'container',
        container: 'C:\\repo',
        dockerHost: 'wsl:Debian',
      }),
    ).toEqual({
      kind: 'container',
      folder: 'C:\\repo',
      docker: { kind: 'wsl', distribution: 'Debian' },
    });
    expect(environmentOfChoice(EMPTY_CHOICE)).toBeNull();
  });

  it('continues only when the card is available and the environment is complete', () => {
    const cards = [card('local', true), card('wsl', false)];
    expect(canContinueWhere({ ...EMPTY_CHOICE, kind: 'local' }, cards)).toBe(true);
    expect(canContinueWhere({ ...EMPTY_CHOICE, kind: 'wsl', distribution: 'X' }, cards)).toBe(
      false,
    );
    expect(canContinueWhere(EMPTY_CHOICE, cards)).toBe(false);
  });

  it('reads the Docker host value both ways', () => {
    expect(dockerHostOf('host')).toEqual({ kind: 'host' });
    expect(dockerHostOf('wsl:Ubuntu')).toEqual({ kind: 'wsl', distribution: 'Ubuntu' });
  });

  it('offers This computer and each WSL distribution as Docker hosts on Windows only', () => {
    expect(dockerChoices(WHERE).map((item) => item.value)).toEqual([
      'host',
      'wsl:Ubuntu-24.04',
      'wsl:Debian',
    ]);
    expect(dockerChoices({ ...WHERE, platform: 'linux' }).map((item) => item.value)).toEqual([
      'host',
    ]);
    expect(dockerChoices(null).map((item) => item.value)).toEqual(['host']);
  });

  it('disables a stopped container with its reason', () => {
    const docker: DockerInfo = {
      cli: true,
      engine: true,
      containers: [
        { folder: 'C:\\a', name: 'a', running: true },
        { folder: 'C:\\b', name: 'b', running: false },
      ],
    };
    expect(containerChoices(docker)).toEqual([
      { value: 'C:\\a', label: 'a', disabled: false, title: '' },
      { value: 'C:\\b', label: 'b', disabled: true, title: 'Start it to use this' },
    ]);
    expect(containerChoices({ cli: false })).toEqual([]);
    expect(containerChoices(null)).toEqual([]);
  });

  it('names the place for the Folder step header', () => {
    expect(placeText({ kind: 'local' }, {})).toBe('This computer');
    expect(placeText({ kind: 'wsl', distribution: 'Debian' }, {})).toBe('WSL · Debian');
    expect(placeText({ kind: 'ssh', server: SERVER }, { serverName: 'build-01' })).toBe(
      'Server · build-01',
    );
    expect(
      placeText(
        { kind: 'container', folder: 'C:\\r', docker: { kind: 'host' } },
        { containerName: 'app' },
      ),
    ).toBe('Container · app');
  });

  it('gives a key that changes with the place', () => {
    expect(environmentKey({ kind: 'local' })).not.toBe(
      environmentKey({ kind: 'wsl', distribution: 'Debian' }),
    );
  });
});

describe('the checks and the rules', () => {
  it('gives each status a word as well as a glyph', () => {
    expect(checkStatusText('ok').word).toBe('Passed');
    expect(checkStatusText('warn').word).toBe('Warning');
    expect(checkStatusText('info').word).toBe('Note');
    expect(checkStatusText('fail').word).toBe('Failed');
    expect(checkStatusText('not-checked').word).toBe('Not checked');
    for (const status of ['ok', 'warn', 'info', 'fail', 'not-checked'] as const) {
      expect(checkStatusText(status).glyph.length).toBeGreaterThan(0);
    }
  });

  it('refuses a bad commit message with the store reason, and passes the default', () => {
    expect(commitProblem('{ticket}: {summary}')).toBeNull();
    expect(commitProblem('{ticket}')).toBe('the commit format must contain {summary} once');
  });

  it('gives the rules, or the reason they are refused', () => {
    expect(rulesFromForm(2, 'defaults', '{ticket}: {summary}')).toEqual({
      ok: true,
      rules: { roundLimit: 2, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' },
    });
    expect(rulesFromForm(2, 'defaults', 'x')).toEqual({
      ok: false,
      reason: 'the commit format must contain {summary} once',
    });
  });

  it('blocks Add project on the commit message last, after the folder and the checks', () => {
    const passing: ProjectCheck[] = [{ id: 'git', status: 'ok', title: 'Git', detail: 'ok' }];
    expect(addBlock('C:\\repo', passing, '{ticket}: {summary}')).toBeNull();
    expect(addBlock('C:\\repo', passing, '{ticket}')).toBe(
      'the commit format must contain {summary} once',
    );
    expect(addBlock('C:\\', null, '{ticket}')).toBe(FOLDER_NAME_REASON);
  });

  it('keeps the two locked rules, the round options and Custom disabled', () => {
    expect(LOCKED_RULES.map((rule) => rule.title)).toEqual([
      'Code changes need an approved spec',
      'Review before every result',
    ]);
    expect(ROUND_OPTIONS).toEqual([3, 2, 1]);
    expect(MODEL_OPTIONS.find((option) => option.value === 'custom')).toMatchObject({
      disabled: true,
      title: 'Comes with model routing (later phase)',
    });
  });
});

describe('the Where step: the reason Continue waits, and the defaults of a choice', () => {
  const cards: WhereCard[] = [
    card('local', true),
    { ...card('wsl', false), detail: 'WSL is not installed: install it to use this' },
    card('ssh', true),
  ];

  it('names why Continue waits: no card, an unavailable card, or an empty select', () => {
    expect(whereBlock(EMPTY_CHOICE, cards)).toBe('Choose a place first');
    expect(whereBlock({ ...EMPTY_CHOICE, kind: 'wsl' }, cards)).toBe(
      'WSL is not installed: install it to use this',
    );
    expect(whereBlock({ ...EMPTY_CHOICE, kind: 'ssh' }, cards)).toBe(
      'Choose the item this place needs',
    );
    expect(whereBlock({ ...EMPTY_CHOICE, kind: 'local' }, cards)).toBeNull();
    expect(whereBlock({ ...EMPTY_CHOICE, kind: 'local' }, [])).toBe('Looking at this computer…');
  });

  it('picks the default WSL distribution and the first trusted server when a card is chosen', () => {
    expect(choiceWithDefaults({ ...EMPTY_CHOICE, kind: 'wsl' }, WHERE)).toMatchObject({
      kind: 'wsl',
      distribution: 'Ubuntu-24.04',
    });
    expect(choiceWithDefaults({ ...EMPTY_CHOICE, kind: 'ssh' }, WHERE)).toMatchObject({
      kind: 'ssh',
      server: SERVER,
    });
    expect(choiceWithDefaults({ ...EMPTY_CHOICE, kind: 'container' }, WHERE).container).toBe('');
    expect(choiceWithDefaults({ ...EMPTY_CHOICE, kind: 'wsl' }, null).distribution).toBe('');
  });

  it('gives the folder dialog its environment for This computer and WSL only', () => {
    expect(browseEnvironmentOf({ kind: 'local' })).toEqual({ kind: 'local' });
    expect(browseEnvironmentOf({ kind: 'wsl', distribution: 'Debian' })).toEqual({
      kind: 'wsl',
      distribution: 'Debian',
    });
    expect(browseEnvironmentOf({ kind: 'ssh', server: SERVER })).toBeNull();
  });
});
