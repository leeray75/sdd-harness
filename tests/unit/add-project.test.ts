import { describe, expect, it } from 'vitest';
import {
  checksBlockAdd,
  defaultContainerRoot,
  defaultProjectName,
  lastSegment,
  linuxPathFromShare,
  parseAddProjectRequest,
  parseBrowseRequest,
  parseChecksRequest,
  parseDockerRequest,
  type DockerInfo,
  type WhereInfo,
  whereCards,
  wslSharePrefixes,
} from '../../src/shared/add-project';
import type { ProjectCheck } from '../../src/shared/project-checks';
import { DEFAULT_RULES } from '../../src/shared/project-rules';

const SERVER = '6f1d2c3a-1111-4222-8333-944455556666';

const local = { kind: 'local' };
const rules = { roundLimit: 2, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };

function addRequest(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return { environment: local, name: 'repo', root: 'C:\\code\\repo', rules, ...overrides };
}

/** The fixed reasons must never contain a value from the input. */
function expectNoEcho(reason: string, input: string): void {
  expect(reason.includes(input)).toBe(false);
}

describe('parseAddProjectRequest', () => {
  it('accepts a local request and fills the rules', () => {
    const parsed = parseAddProjectRequest(addRequest());
    expect(parsed).toEqual({
      ok: true,
      request: { name: 'repo', environment: { kind: 'local' }, root: 'C:\\code\\repo', rules },
    });
  });

  it('accepts each environment kind', () => {
    const wsl = parseAddProjectRequest(
      addRequest({ environment: { kind: 'wsl', distribution: 'Ubuntu' }, root: '/home/me/repo' }),
    );
    expect(wsl.ok).toBe(true);
    const ssh = parseAddProjectRequest(
      addRequest({ environment: { kind: 'ssh', server: SERVER }, root: '/srv/repo' }),
    );
    expect(ssh.ok).toBe(true);
    const container = parseAddProjectRequest(
      addRequest({
        environment: {
          kind: 'container',
          folder: 'C:\\code\\repo',
          docker: { kind: 'wsl', distribution: 'Ubuntu' },
        },
        root: '/workspaces/repo',
      }),
    );
    expect(container.ok).toBe(true);
  });

  it('refuses a missing or extra key at the top level', () => {
    const missing = addRequest();
    delete missing['rules'];
    expect(parseAddProjectRequest(missing).ok).toBe(false);
    expect(parseAddProjectRequest(addRequest({ extra: 1 })).ok).toBe(false);
  });

  it('refuses a non-object, an array and a non-plain object', () => {
    expect(parseAddProjectRequest('x').ok).toBe(false);
    expect(parseAddProjectRequest(null).ok).toBe(false);
    expect(parseAddProjectRequest([]).ok).toBe(false);
    const withProto = Object.create({ inherited: true }) as Record<string, unknown>;
    Object.assign(withProto, addRequest());
    expect(parseAddProjectRequest(withProto).ok).toBe(false);
  });

  it('refuses an environment with an extra key or an unknown kind', () => {
    expect(parseAddProjectRequest(addRequest({ environment: { kind: 'local', x: 1 } })).ok).toBe(
      false,
    );
    expect(parseAddProjectRequest(addRequest({ environment: { kind: 'vm' } })).ok).toBe(false);
    expect(parseAddProjectRequest(addRequest({ environment: 'local' })).ok).toBe(false);
  });

  it('refuses a bad server id and a bad distribution length', () => {
    const badServer = parseAddProjectRequest(
      addRequest({ environment: { kind: 'ssh', server: 'NOT-A-UUID' } }),
    );
    expect(badServer.ok).toBe(false);
    const longName = 'u'.repeat(65);
    const badDistro = parseAddProjectRequest(
      addRequest({ environment: { kind: 'wsl', distribution: longName } }),
    );
    expect(badDistro.ok).toBe(false);
    if (!badDistro.ok) expectNoEcho(badDistro.reason, longName);
  });

  it('refuses a container with a bad folder or Docker host', () => {
    const badFolder = parseAddProjectRequest(
      addRequest({
        environment: { kind: 'container', folder: 'a\u0000b', docker: { kind: 'host' } },
      }),
    );
    expect(badFolder.ok).toBe(false);
    const badHost = parseAddProjectRequest(
      addRequest({ environment: { kind: 'container', folder: 'c:\\x', docker: { kind: 'vm' } } }),
    );
    expect(badHost.ok).toBe(false);
    const extraHost = parseAddProjectRequest(
      addRequest({
        environment: { kind: 'container', folder: 'c:\\x', docker: { kind: 'host', x: 1 } },
      }),
    );
    expect(extraHost.ok).toBe(false);
  });

  it('refuses a root or a name with NUL or a line break, or with the wrong length', () => {
    const nul = parseAddProjectRequest(addRequest({ root: 'C:\\a\u0000b' }));
    expect(nul.ok).toBe(false);
    const lineBreak = parseAddProjectRequest(addRequest({ root: 'C:\\a\nb' }));
    expect(lineBreak.ok).toBe(false);
    const empty = parseAddProjectRequest(addRequest({ root: '' }));
    expect(empty.ok).toBe(false);
    const tooLong = parseAddProjectRequest(addRequest({ root: 'a'.repeat(4097) }));
    expect(tooLong.ok).toBe(false);
    const atLimit = parseAddProjectRequest(addRequest({ root: 'a'.repeat(4096) }));
    expect(atLimit.ok).toBe(true);
    const longName = 'n'.repeat(81);
    const badName = parseAddProjectRequest(addRequest({ name: longName }));
    expect(badName.ok).toBe(false);
    if (!badName.ok) expectNoEcho(badName.reason, longName);
    expect(parseAddProjectRequest(addRequest({ name: '' })).ok).toBe(false);
    expect(parseAddProjectRequest(addRequest({ name: 'a\rb' })).ok).toBe(false);
    expect(parseAddProjectRequest(addRequest({ name: 42 })).ok).toBe(false);
  });

  it('refuses bad rules through parseRules, with its fixed reason', () => {
    const parsed = parseAddProjectRequest(addRequest({ rules: { roundLimit: '3' } }));
    expect(parsed).toEqual({ ok: false, reason: 'the round limit must be 1, 2 or 3' });
    const extra = parseAddProjectRequest(addRequest({ rules: { x: 1 } }));
    expect(extra.ok).toBe(false);
  });

  it('fills the default rules when given an empty rules object', () => {
    const parsed = parseAddProjectRequest(addRequest({ rules: {} }));
    expect(parsed.ok && parsed.request.rules).toEqual(DEFAULT_RULES);
  });
});

describe('parseChecksRequest', () => {
  it('accepts a checks request and refuses extra or missing keys', () => {
    expect(parseChecksRequest({ environment: local, root: 'C:\\x' }).ok).toBe(true);
    expect(parseChecksRequest({ environment: local }).ok).toBe(false);
    expect(parseChecksRequest({ environment: local, root: 'C:\\x', name: 'n' }).ok).toBe(false);
    expect(parseChecksRequest({ environment: local, root: 'a\u0000' }).ok).toBe(false);
  });
});

describe('parseBrowseRequest', () => {
  it('accepts local and WSL, and refuses other kinds', () => {
    expect(parseBrowseRequest({ environment: local }).ok).toBe(true);
    expect(parseBrowseRequest({ environment: { kind: 'wsl', distribution: 'Ubuntu' } }).ok).toBe(
      true,
    );
    expect(parseBrowseRequest({ environment: { kind: 'ssh', server: SERVER } }).ok).toBe(false);
    expect(parseBrowseRequest({ environment: { kind: 'local', x: 1 } }).ok).toBe(false);
    expect(parseBrowseRequest({}).ok).toBe(false);
  });
});

describe('parseDockerRequest', () => {
  it('accepts this computer and a WSL host, and refuses the rest', () => {
    expect(parseDockerRequest({ docker: { kind: 'host' } }).ok).toBe(true);
    expect(parseDockerRequest({ docker: { kind: 'wsl', distribution: 'Debian' } }).ok).toBe(true);
    const bad = parseDockerRequest({ docker: { kind: 'wsl', distribution: '' } });
    expect(bad.ok).toBe(false);
    expect(parseDockerRequest({ docker: { kind: 'host' }, extra: true }).ok).toBe(false);
  });
});

describe('linuxPathFromShare', () => {
  it('maps both prefixes to the Linux path', () => {
    expect(linuxPathFromShare('\\\\wsl.localhost\\Ubuntu\\home\\me\\repo', 'Ubuntu')).toBe(
      '/home/me/repo',
    );
    expect(linuxPathFromShare('\\\\wsl$\\Ubuntu\\home\\me', 'Ubuntu')).toBe('/home/me');
  });

  it('compares the prefix and the distribution without case', () => {
    expect(linuxPathFromShare('\\\\WSL.LOCALHOST\\ubuntu\\srv', 'Ubuntu')).toBe('/srv');
  });

  it('maps the share root to /', () => {
    expect(linuxPathFromShare('\\\\wsl.localhost\\Ubuntu', 'Ubuntu')).toBe('/');
    expect(linuxPathFromShare('\\\\wsl.localhost\\Ubuntu\\', 'Ubuntu')).toBe('/');
  });

  it('refuses another distribution, a prefix that is only partly the name, and a non-share path', () => {
    expect(linuxPathFromShare('\\\\wsl.localhost\\Debian\\home', 'Ubuntu')).toBeNull();
    expect(linuxPathFromShare('\\\\wsl.localhost\\Ubuntu2\\home', 'Ubuntu')).toBeNull();
    expect(linuxPathFromShare('C:\\code\\repo', 'Ubuntu')).toBeNull();
    expect(linuxPathFromShare('\\\\wsl.localhost\\Ubuntu\\a\\..\\etc', 'Ubuntu')).toBeNull();
  });

  it('lists both prefixes for a distribution', () => {
    expect(wslSharePrefixes('Ubuntu')).toEqual(['\\\\wsl.localhost\\Ubuntu', '\\\\wsl$\\Ubuntu']);
  });
});

describe('name and root helpers', () => {
  it('takes the last segment for either separator', () => {
    expect(lastSegment('C:\\code\\repo')).toBe('repo');
    expect(lastSegment('/home/me/repo/')).toBe('repo');
    expect(lastSegment('/')).toBe('');
    expect(lastSegment('')).toBe('');
  });

  it('defaults the project name to the last segment, cut to 80 characters', () => {
    expect(defaultProjectName('C:\\code\\repo')).toBe('repo');
    expect(defaultProjectName('/x/' + 'n'.repeat(100))).toHaveLength(80);
  });

  it('defaults a container root to /workspaces/<segment>', () => {
    expect(defaultContainerRoot('C:\\code\\repo')).toBe('/workspaces/repo');
    expect(defaultContainerRoot('/')).toBe('/workspaces');
  });
});

const TRUSTED_SERVER = { id: SERVER, name: 'build box', trusted: true };

function where(overrides: Partial<WhereInfo> = {}): WhereInfo {
  return {
    platform: 'win32',
    wsl: { installed: true, distributions: [{ name: 'Ubuntu', isDefault: true }] },
    servers: [],
    ...overrides,
  };
}

describe('whereCards', () => {
  it('gives the four cards in order, with This computer always ready', () => {
    const cards = whereCards(where(), null);
    expect(cards.map((card) => card.kind)).toEqual(['local', 'wsl', 'ssh', 'container']);
    expect(cards[0]).toEqual({
      kind: 'local',
      title: 'This computer',
      line: 'Windows · runs commands on this computer',
      detail: 'Ready',
      tone: 'ready',
      available: true,
    });
    expect(whereCards(where({ platform: 'darwin' }), null)[0]?.line).toBe(
      'macOS · runs commands on this computer',
    );
    expect(whereCards(where({ platform: 'linux' }), null)[0]?.line).toBe(
      'Linux · runs commands on this computer',
    );
  });

  it('gives the WSL texts in order: not Windows, not installed, no distribution, found', () => {
    const offWindows = whereCards(where({ platform: 'linux', wsl: { installed: false } }), null)[1];
    expect(offWindows).toMatchObject({
      line: 'Linux on this computer',
      detail: 'WSL runs only on Windows',
      tone: 'fix',
      available: false,
    });
    const notInstalled = whereCards(where({ wsl: { installed: false } }), null)[1];
    expect(notInstalled).toMatchObject({
      detail: 'WSL is not installed: install it to use this',
      available: false,
    });
    const noDistro = whereCards(where({ wsl: { installed: true, distributions: [] } }), null)[1];
    expect(noDistro).toMatchObject({
      detail: 'No Linux distribution installed: install one to use this',
      available: false,
    });
    const found = whereCards(
      where({
        wsl: {
          installed: true,
          distributions: [
            { name: 'Ubuntu', isDefault: true },
            { name: 'Debian', isDefault: false },
          ],
        },
      }),
      null,
    )[1];
    expect(found).toMatchObject({
      detail: 'Found: Ubuntu, Debian',
      tone: 'ready',
      available: true,
    });
  });

  it('gives the SSH texts: no server, saved and trusted, saved and not trusted', () => {
    const none = whereCards(where(), null)[2];
    expect(none).toMatchObject({
      line: 'Code and commands stay on the server',
      detail: 'No saved server yet: adding one comes next',
      available: false,
    });
    const trusted = whereCards(where({ servers: [TRUSTED_SERVER] }), null)[2];
    expect(trusted).toMatchObject({
      detail: 'Saved: build box',
      tone: 'ready',
      available: true,
    });
    const untrusted = whereCards(
      where({ servers: [{ id: SERVER, name: 'build box', trusted: false }] }),
      null,
    )[2];
    expect(untrusted).toMatchObject({
      detail: 'Host key not trusted yet: trust it to use this',
      tone: 'fix',
      available: false,
    });
  });

  it('gives the container texts, with the pending state while Docker is looked for', () => {
    const pending = whereCards(where(), null)[3];
    expect(pending).toMatchObject({
      line: "Runs inside Docker from the repo's devcontainer.json",
      detail: 'Looking for Docker…',
      tone: 'pending',
      available: false,
    });
    const cases: [DockerInfo, string][] = [
      [{ cli: false }, 'Docker is not installed: install it to use this'],
      [{ cli: true, engine: false }, 'Docker not running: start it to use this'],
      [
        { cli: true, engine: true, containers: [] },
        "No dev container found: start one from the repo's devcontainer.json",
      ],
      [
        {
          cli: true,
          engine: true,
          containers: [{ folder: 'C:\\x', name: 'x', running: false }],
        },
        'No running dev container: start one to use this',
      ],
    ];
    for (const [docker, detail] of cases) {
      expect(whereCards(where(), docker)[3]).toMatchObject({
        detail,
        tone: 'fix',
        available: false,
      });
    }
    const found = whereCards(where(), {
      cli: true,
      engine: true,
      containers: [
        { folder: 'C:\\a', name: 'a', running: true },
        { folder: 'C:\\b', name: 'b', running: true },
        { folder: 'C:\\c', name: 'c', running: false },
      ],
    })[3];
    expect(found).toMatchObject({ detail: 'Found: 2 running', tone: 'ready', available: true });
  });
});

function check(id: ProjectCheck['id'], status: ProjectCheck['status'], detail = 'd'): ProjectCheck {
  return { id, status, title: id, detail };
}

describe('checksBlockAdd', () => {
  it('asks for a check first when there is no result', () => {
    expect(checksBlockAdd(null)).toBe('Check the folder first');
    expect(checksBlockAdd([check('tracker', 'ok')])).toBe('Check the folder first');
  });

  it('blocks on a git fail with its own detail, and on a git check that did not run', () => {
    expect(checksBlockAdd([check('git', 'fail', 'not a git repository')])).toBe(
      'not a git repository',
    );
    expect(checksBlockAdd([check('git', 'not-checked')])).toBe('Check the folder first');
  });

  it('passes when the git check is ok, whatever the other checks say', () => {
    expect(
      checksBlockAdd([
        check('git', 'ok'),
        check('code-host', 'fail'),
        check('tracker', 'not-checked'),
        check('test-command', 'warn'),
        check('earlier-specs', 'info'),
      ]),
    ).toBeNull();
  });
});
