// The add-project wizard's shared model (p4-add-project-wizard, D47): the types that cross the bridge, the guards of
// the four wizard requests, the pure helpers the wizard shows (the cards, the default name, the share paths) and the
// reason Add project is blocked. Shared by both sides, so it imports only from src/shared/ and no Node, Electron or
// DOM API. Main's calls are in src/main/projects/add.ts; the strict checks of each kind stay in main (environmentFor,
// the store). Every reason here is fixed text and never echoes a value from the input.

import type { HarnessPlatform } from './bridge';
import { hasLineBreak, parseRules, type ProjectRules } from './project-rules';
import type { ProjectCheck } from './project-checks';

// ---------------------------------------------------------------------------------------------
// The types that cross the bridge
// ---------------------------------------------------------------------------------------------

/** A Docker host the wizard may name: this computer, or a WSL distribution (D44). */
export type WizardDockerHost = { kind: 'host' } | { kind: 'wsl'; distribution: string };

/**
 * The environment of a project as the wizard sends it. Restates the store's descriptor (src/main/projects/store.ts),
 * whose type lives in main and cannot be imported here.
 */
export type WizardEnvironment =
  | { kind: 'local' }
  | { kind: 'wsl'; distribution: string }
  | { kind: 'ssh'; server: string }
  | { kind: 'container'; folder: string; docker: WizardDockerHost };

/** One WSL distribution as the wizard shows it. */
export interface WizardDistribution {
  name: string;
  isDefault: boolean;
}

/** WSL as the wizard sees it: not installed, or the distributions installed. */
export type WizardWsl =
  { installed: false } | { installed: true; distributions: WizardDistribution[] };

/** A saved SSH server as the wizard sees it: no host, user, sign-in method, key path, fingerprint or secret. */
export interface WizardServer {
  id: string;
  name: string;
  /** True when the server's host key is pinned (`hostKey !== null` in the store). */
  trusted: boolean;
}

/** What the wizard's Where step shows: the platform, WSL and the saved servers. */
export interface WhereInfo {
  platform: HarnessPlatform;
  wsl: WizardWsl;
  servers: WizardServer[];
}

/** One dev container the Docker detection found, as the wizard shows it. */
export interface DockerContainerInfo {
  folder: string;
  name: string;
  running: boolean;
}

/** Docker as the wizard sees it, mirroring DockerDetection without the config file. */
export type DockerInfo =
  | { cli: false }
  | { cli: true; engine: false }
  | { cli: true; engine: true; containers: DockerContainerInfo[] };

/** The request to add a project. */
export interface AddProjectRequest {
  name: string;
  environment: WizardEnvironment;
  root: string;
  rules: ProjectRules;
}

/** The request to run the checks of a folder, without storing anything. */
export interface ChecksRequest {
  environment: WizardEnvironment;
  root: string;
}

/** The environments a folder may be browsed in: This computer, or a WSL distribution. */
export type BrowseEnvironment = { kind: 'local' } | { kind: 'wsl'; distribution: string };

/** The request to open the folder dialog. */
export interface BrowseRequest {
  environment: BrowseEnvironment;
}

/** The request to detect Docker on a host. */
export interface DockerRequest {
  docker: WizardDockerHost;
}

/** The refusal every wizard call returns when it cannot run. */
export type AddProjectCallRefusal = {
  ok: false;
  code: 'untrusted-sender' | 'invalid' | 'no-gesture' | 'refused';
  reason: string;
};

export type ChecksResult = { ok: true; checks: ProjectCheck[] } | AddProjectCallRefusal;

export type BrowseResult = { ok: true; path: string | null } | AddProjectCallRefusal;

export type AddProjectResult = { ok: true; project: string } | AddProjectCallRefusal;

// ---------------------------------------------------------------------------------------------
// The guards
// ---------------------------------------------------------------------------------------------

/** The outcome of a guard: the checked request, or the fixed reason it was refused. */
export type WizardParse<T> = { ok: true; request: T } | { ok: false; reason: string };

export type AddProjectParse = WizardParse<AddProjectRequest>;
export type ChecksParse = WizardParse<ChecksRequest>;
export type BrowseParse = WizardParse<BrowseRequest>;
export type DockerParse = WizardParse<DockerRequest>;

/** The longest root, in characters. */
export const MAX_ROOT_LENGTH = 4096;
/** The longest project name, in characters (the store's rule). */
export const MAX_WIZARD_NAME_LENGTH = 80;
/** The longest WSL distribution name the wizard passes on, in characters. */
export const MAX_DISTRIBUTION_LENGTH = 64;

/** The wire name of the Docker host field of a request (D44). */
const DOCKER_FIELD = 'docker';

/** A lowercase UUID: the id of a saved SSH server. */
const SERVER_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/** The fixed reasons of the guards. None echoes a value from the input. */
const REASONS = {
  notObject: 'the request must be an object',
  notPlain: 'the request must be a plain object',
  environment: 'the environment must be local, wsl, ssh or container',
  distribution: `the Linux distribution must be 1 to ${MAX_DISTRIBUTION_LENGTH} characters`,
  server: 'the server must be a saved server id',
  dockerHost: 'the Docker host must be this computer or a WSL distribution',
  root: `the folder must be 1 to ${MAX_ROOT_LENGTH} characters with no line break or NUL`,
  name: `the name must be 1 to ${MAX_WIZARD_NAME_LENGTH} characters with no line break`,
  rules: 'the rules must be valid',
} as const;

function fail(reason: string): { ok: false; reason: string } {
  return { ok: false, reason };
}

/** True when the value is a plain object (its prototype is Object.prototype or null). */
function isPlain(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Checks a plain object with exactly the named keys. The reason names the fields, never a value. */
function exactRecord(
  value: unknown,
  keys: readonly string[],
): { ok: true; record: Record<string, unknown> } | { ok: false; reason: string } {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return fail(REASONS.notObject);
  }
  if (!isPlain(value)) return fail(REASONS.notPlain);
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  if (actual.length !== expected.length || actual.some((key, i) => key !== expected[i])) {
    return fail(`the request must have exactly the fields ${keys.join(', ')}`);
  }
  return { ok: true, record: value };
}

/** True when the text has a NUL character. */
function hasNul(text: string): boolean {
  return text.includes('\u0000');
}

/** A string of 1 to `max` characters with no NUL and no line break. */
function isPathText(value: unknown, max: number): value is string {
  if (typeof value !== 'string') return false;
  const length = Array.from(value).length;
  return length >= 1 && length <= max && !hasNul(value) && !hasLineBreak(value);
}

/** A distribution name the wizard passes on: a string of 1 to 64 characters. The strict check is in main. */
function isDistributionText(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const length = Array.from(value).length;
  return length >= 1 && length <= MAX_DISTRIBUTION_LENGTH;
}

/** Checks a Docker host the wizard sends (D44). */
function parseHost(
  value: unknown,
): { ok: true; host: WizardDockerHost } | { ok: false; reason: string } {
  if (!isPlain(value)) return fail(REASONS.dockerHost);
  const kind = value['kind'];
  if (kind === 'host') {
    const exact = exactRecord(value, ['kind']);
    return exact.ok ? { ok: true, host: { kind: 'host' } } : fail(REASONS.dockerHost);
  }
  if (kind === 'wsl') {
    const exact = exactRecord(value, ['distribution', 'kind']);
    if (!exact.ok) return fail(REASONS.dockerHost);
    const distribution = exact.record['distribution'];
    if (!isDistributionText(distribution)) return fail(REASONS.distribution);
    return { ok: true, host: { kind: 'wsl', distribution } };
  }
  return fail(REASONS.dockerHost);
}

/** Checks an environment of the add request, the checks request or the Docker request's host. */
function parseEnvironment(
  value: unknown,
): { ok: true; environment: WizardEnvironment } | { ok: false; reason: string } {
  if (!isPlain(value)) return fail(REASONS.environment);
  const kind = value['kind'];
  if (kind === 'local') {
    const exact = exactRecord(value, ['kind']);
    return exact.ok ? { ok: true, environment: { kind: 'local' } } : fail(REASONS.environment);
  }
  if (kind === 'wsl') {
    const exact = exactRecord(value, ['distribution', 'kind']);
    if (!exact.ok) return fail(REASONS.environment);
    const distribution = exact.record['distribution'];
    if (!isDistributionText(distribution)) return fail(REASONS.distribution);
    return { ok: true, environment: { kind: 'wsl', distribution } };
  }
  if (kind === 'ssh') {
    const exact = exactRecord(value, ['kind', 'server']);
    if (!exact.ok) return fail(REASONS.environment);
    const server = exact.record['server'];
    if (typeof server !== 'string' || !SERVER_ID.test(server)) return fail(REASONS.server);
    return { ok: true, environment: { kind: 'ssh', server } };
  }
  if (kind === 'container') {
    const exact = exactRecord(value, [DOCKER_FIELD, 'folder', 'kind']);
    if (!exact.ok) return fail(REASONS.environment);
    const folder = exact.record['folder'];
    if (!isPathText(folder, MAX_ROOT_LENGTH)) return fail(REASONS.root);
    const host = parseHost(exact.record[DOCKER_FIELD]);
    if (!host.ok) return host;
    return { ok: true, environment: { kind: 'container', folder, docker: host.host } };
  }
  return fail(REASONS.environment);
}

/**
 * Checks the add request: exactly `environment`, `name`, `root` and `rules`. Every string is checked for its
 * length and for NUL and line breaks, the environment is checked as above, and the rules through parseRules.
 */
export function parseAddProjectRequest(value: unknown): AddProjectParse {
  const exact = exactRecord(value, ['environment', 'name', 'root', 'rules']);
  if (!exact.ok) return exact;
  const record = exact.record;
  const name = record['name'];
  if (typeof name !== 'string') return fail(REASONS.name);
  const length = Array.from(name).length;
  if (length < 1 || length > MAX_WIZARD_NAME_LENGTH || hasLineBreak(name)) {
    return fail(REASONS.name);
  }
  const root = record['root'];
  if (!isPathText(root, MAX_ROOT_LENGTH)) return fail(REASONS.root);
  const environment = parseEnvironment(record['environment']);
  if (!environment.ok) return environment;
  const rules = parseRules(record['rules']);
  if (!rules.ok) return fail(rules.reason);
  return {
    ok: true,
    request: { name, environment: environment.environment, root, rules: rules.rules },
  };
}

/** Checks the checks request: exactly `environment` and `root`. */
export function parseChecksRequest(value: unknown): ChecksParse {
  const exact = exactRecord(value, ['environment', 'root']);
  if (!exact.ok) return exact;
  const root = exact.record['root'];
  if (!isPathText(root, MAX_ROOT_LENGTH)) return fail(REASONS.root);
  const environment = parseEnvironment(exact.record['environment']);
  if (!environment.ok) return environment;
  return { ok: true, request: { environment: environment.environment, root } };
}

/** Checks the browse request: exactly `environment`, which is This computer or a WSL distribution. */
export function parseBrowseRequest(value: unknown): BrowseParse {
  const exact = exactRecord(value, ['environment']);
  if (!exact.ok) return exact;
  const environment = exact.record['environment'];
  if (!isPlain(environment)) return fail(REASONS.environment);
  if (environment['kind'] === 'local') {
    const local = exactRecord(environment, ['kind']);
    return local.ok
      ? { ok: true, request: { environment: { kind: 'local' } } }
      : fail(REASONS.environment);
  }
  if (environment['kind'] === 'wsl') {
    const wsl = exactRecord(environment, ['distribution', 'kind']);
    if (!wsl.ok) return fail(REASONS.environment);
    const distribution = wsl.record['distribution'];
    if (!isDistributionText(distribution)) return fail(REASONS.distribution);
    return { ok: true, request: { environment: { kind: 'wsl', distribution } } };
  }
  return fail(REASONS.environment);
}

/** Checks the Docker request: exactly one field, the Docker host, which is this computer or a WSL distribution. */
export function parseDockerRequest(value: unknown): DockerParse {
  const exact = exactRecord(value, [DOCKER_FIELD]);
  if (!exact.ok) return exact;
  const host = parseHost(exact.record[DOCKER_FIELD]);
  if (!host.ok) return host;
  return { ok: true, request: { docker: host.host } };
}

// ---------------------------------------------------------------------------------------------
// Paths and names
// ---------------------------------------------------------------------------------------------

/** The two prefixes of a WSL distribution's share in Windows: `\\wsl.localhost\<name>` and `\\wsl$\<name>`. */
export function wslSharePrefixes(distribution: string): string[] {
  return [`\\\\wsl.localhost\\${distribution}`, `\\\\wsl$\\${distribution}`];
}

/**
 * The Linux path of a Windows path on a WSL distribution's share. A path under either prefix maps to its Linux path
 * (`\\wsl.localhost\Ubuntu\home\me\repo` gives `/home/me/repo`); the share root gives `/`. The prefix and the
 * distribution are compared without case. A path under another distribution, a path that is not on the share, and
 * a path with a `.` or `..` segment give null.
 */
export function linuxPathFromShare(path: string, distribution: string): string | null {
  for (const prefix of wslSharePrefixes(distribution)) {
    if (path.slice(0, prefix.length).toLowerCase() !== prefix.toLowerCase()) continue;
    const rest = path.slice(prefix.length);
    if (rest !== '' && !rest.startsWith('\\')) return null;
    const segments = rest.split('\\').filter((segment) => segment !== '');
    if (segments.some((segment) => segment === '.' || segment === '..')) return null;
    return `/${segments.join('/')}`;
  }
  return null;
}

/** The last non-empty segment of a path, for either separator, or ''. */
export function lastSegment(path: string): string {
  const segments = path.split(/[\\/]/).filter((segment) => segment !== '');
  return segments[segments.length - 1] ?? '';
}

/** The default project name for a root: its last segment, cut to 80 characters. */
export function defaultProjectName(root: string): string {
  return Array.from(lastSegment(root)).slice(0, MAX_WIZARD_NAME_LENGTH).join('');
}

/** The default folder of a dev container: `/workspaces/<last segment>`, or `/workspaces` when there is none. */
export function defaultContainerRoot(folder: string): string {
  const segment = lastSegment(folder);
  return segment === '' ? '/workspaces' : `/workspaces/${segment}`;
}

// ---------------------------------------------------------------------------------------------
// The Where step's cards
// ---------------------------------------------------------------------------------------------

/** The four kinds of place the Where step offers. */
export type WizardCardKind = 'local' | 'wsl' | 'ssh' | 'container';

/** One card of the Where step. `tone` says whether it is ready, needs a fix, or is still being looked for. */
export interface WhereCard {
  kind: WizardCardKind;
  title: string;
  line: string;
  detail: string;
  tone: 'ready' | 'fix' | 'pending';
  available: boolean;
}

const OS_NAMES: Readonly<Record<HarnessPlatform, string>> = {
  win32: 'Windows',
  darwin: 'macOS',
  linux: 'Linux',
};

/** The WSL card (Design §3). Off Windows, WSL is never available. */
function wslCard(where: WhereInfo): WhereCard {
  const base = { kind: 'wsl' as const, title: 'WSL', line: 'Linux on this computer' };
  if (where.platform !== 'win32') {
    return { ...base, detail: 'WSL runs only on Windows', tone: 'fix', available: false };
  }
  if (!where.wsl.installed) {
    return {
      ...base,
      detail: 'WSL is not installed: install it to use this',
      tone: 'fix',
      available: false,
    };
  }
  if (where.wsl.distributions.length === 0) {
    return {
      ...base,
      detail: 'No Linux distribution installed: install one to use this',
      tone: 'fix',
      available: false,
    };
  }
  const names = where.wsl.distributions.map((distribution) => distribution.name).join(', ');
  return { ...base, detail: `Found: ${names}`, tone: 'ready', available: true };
}

/** The SSH card (Design §3). A server is available only once its host key is pinned. */
function sshCard(where: WhereInfo): WhereCard {
  const base = {
    kind: 'ssh' as const,
    title: 'A server over SSH',
    line: 'Code and commands stay on the server',
  };
  if (where.servers.length === 0) {
    return {
      ...base,
      detail: 'No saved server yet: adding one comes next',
      tone: 'fix',
      available: false,
    };
  }
  const trusted = where.servers.filter((server) => server.trusted);
  if (trusted.length === 0) {
    return {
      ...base,
      detail: 'Host key not trusted yet: trust it to use this',
      tone: 'fix',
      available: false,
    };
  }
  const names = where.servers.map((server) => server.name).join(', ');
  return { ...base, detail: `Saved: ${names}`, tone: 'ready', available: true };
}

/** The dev container card (Design §3). `docker` is null while the detection is still running. */
function containerCard(docker: DockerInfo | null): WhereCard {
  const base = {
    kind: 'container' as const,
    title: 'A dev container',
    line: "Runs inside Docker from the repo's devcontainer.json",
  };
  if (docker === null) {
    return { ...base, detail: 'Looking for Docker…', tone: 'pending', available: false };
  }
  if (!docker.cli) {
    return {
      ...base,
      detail: 'Docker is not installed: install it to use this',
      tone: 'fix',
      available: false,
    };
  }
  if (!docker.engine) {
    return {
      ...base,
      detail: 'Docker not running: start it to use this',
      tone: 'fix',
      available: false,
    };
  }
  if (docker.containers.length === 0) {
    return {
      ...base,
      detail: "No dev container found: start one from the repo's devcontainer.json",
      tone: 'fix',
      available: false,
    };
  }
  const running = docker.containers.filter((container) => container.running).length;
  if (running === 0) {
    return {
      ...base,
      detail: 'No running dev container: start one to use this',
      tone: 'fix',
      available: false,
    };
  }
  return { ...base, detail: `Found: ${running} running`, tone: 'ready', available: true };
}

/**
 * The four cards of the Where step, in order: This computer, WSL, a server over SSH and a dev container. `docker` is
 * null while the Docker detection has not answered, so the other cards never wait for it.
 */
export function whereCards(where: WhereInfo, docker: DockerInfo | null): WhereCard[] {
  return [
    {
      kind: 'local',
      title: 'This computer',
      line: `${OS_NAMES[where.platform]} · runs commands on this computer`,
      detail: 'Ready',
      tone: 'ready',
      available: true,
    },
    wslCard(where),
    sshCard(where),
    containerCard(docker),
  ];
}

// ---------------------------------------------------------------------------------------------
// The checks gate
// ---------------------------------------------------------------------------------------------

/** The reason the folder's checks have not been run, shown while Add project waits for them. */
export const CHECK_FIRST_REASON = 'Check the folder first';

/**
 * The reason Add project is blocked by the checks, or null when it may go on. Only the git check blocks: a result
 * that is not ok gives its own detail, and a git check that did not run (or no result yet) gives CHECK_FIRST_REASON.
 * Every other check is information only.
 */
export function checksBlockAdd(checks: readonly ProjectCheck[] | null): string | null {
  const git = checks?.find((check) => check.id === 'git');
  if (git === undefined) return CHECK_FIRST_REASON;
  if (git.status === 'ok') return null;
  if (git.status === 'not-checked') return CHECK_FIRST_REASON;
  return git.detail;
}
