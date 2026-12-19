// The app update rules (p9-auto-update, D75, AC2). Pure: no Electron, no Node module, no network. The main updater
// (src/main/update/) feeds it the platform facts and the updater's events; the window reads its states, texts and URL.
//
// The install mode says how an update lands. Windows NSIS and the Linux AppImage download in the background and offer
// "Restart to update" (`in-place`). Unsigned macOS, a deb and any other Linux install only say that a version is
// available and open its release page (`notify`). When the signing state is unknown on macOS, the mode is `notify`,
// which is always safe.
//
// Release notes come from the network, so they are data: they become plain text here and are never rendered as HTML.

/** The public repo the update feed reads (electron-builder.yml `publish`, D75). */
export const UPDATE_OWNER = 'leeray75';
export const UPDATE_REPO = 'sdd-harness';

/** The first check runs this long after start (AC2). */
export const FIRST_CHECK_DELAY_MS = 10_000;
/** Checks repeat at this interval while the app runs (AC2). */
export const CHECK_INTERVAL_MS = 6 * 60 * 60 * 1000;
/** The notes shown to the user are capped at this many characters (AC2). */
export const NOTES_MAX_CHARS = 20_000;

/** The fixed texts (AC2). `<v>` is the version the text names. */
export const NO_NOTES_TEXT = 'No release notes.';
export const ERROR_TEXT = "Couldn't check for updates.";
export const UNPACKAGED_TEXT = 'Updates are checked in installed builds only.';
export function readyText(version: string): string {
  return `Version ${version} is ready. Restart to update.`;
}
export function availableText(version: string): string {
  return `Version ${version} is available.`;
}
export function upToDateText(version: string): string {
  return `SDD Harness is up to date (${version}).`;
}

export type InstallMode = 'in-place' | 'notify';

/** The platform facts the mode is read from. `signed` is the macOS signing state; null means unknown. */
export interface PlatformFacts {
  platform: string;
  /** True when the app runs as an AppImage (the APPIMAGE variable is set). */
  appImage: boolean;
  /** On macOS, true only when the app's code signature is present with a team id. */
  signed: boolean | null;
}

/** How an update lands on this install (AC2, the install mode). */
export function installModeOf(facts: PlatformFacts): InstallMode {
  if (facts.platform === 'win32') return 'in-place';
  if (facts.platform === 'linux') return facts.appImage ? 'in-place' : 'notify';
  if (facts.platform === 'darwin') return facts.signed === true ? 'in-place' : 'notify';
  return 'notify';
}

/** The update states (AC2). `version` is the version on offer, and `notes` is plain text. */
export type UpdateState =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'none' }
  | { kind: 'available'; version: string; notes: string }
  | { kind: 'downloading'; version: string; percent: number }
  | { kind: 'ready'; version: string; notes: string }
  | { kind: 'error' };

/** The result of an update call: done, or a fixed text that repeats nothing from the request (AC5). */
export type UpdateResult = { ok: true } | { ok: false; reason: string };

/** The state call's answer: the snapshot, or a fixed refusal for a sender that is not the window (AC5). */
export type UpdateStateAnswer =
  { ok: true; snapshot: UpdateSnapshot } | { ok: false; reason: string };

/** The state the window shows: the state, the mode, the versions and the settings (AC5, AC7). */
export interface UpdateSnapshot {
  state: UpdateState;
  mode: InstallMode;
  currentVersion: string;
  /** True for an unpackaged run: nothing is checked, and the reason text is shown. */
  unpackaged: boolean;
  autoCheck: boolean;
  /** Epoch milliseconds of the last check that finished, or null before the first one. */
  lastCheckedAt: number | null;
}

const SEMVER =
  /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?$/;

/** True only for a strict semver version without a leading `v` and without build metadata (AC2). */
export function isStrictSemver(version: unknown): version is string {
  return typeof version === 'string' && version.length <= 64 && SEMVER.test(version);
}

/** The release page of a version on the public repo, or null for any version that is not strict semver (AC2). */
export function releasePageUrl(version: unknown): string | null {
  if (!isStrictSemver(version)) return null;
  return `https://github.com/${UPDATE_OWNER}/${UPDATE_REPO}/releases/tag/v${version}`;
}

/** The version a bar or dialog is about: the offered version in ready or available, else null. */
export function offeredVersionOf(state: UpdateState): string | null {
  return state.kind === 'ready' || state.kind === 'available' ? state.version : null;
}

/** The bar's state (AC6): ready and available are shown, unless the user dismissed that version. */
export type BarView =
  | { kind: 'ready'; version: string; text: string }
  | { kind: 'available'; version: string; text: string };

/**
 * The bar for a snapshot, or null when there is nothing to offer. Dismiss hides the bar until a newer version is
 * offered: a dismissed version that is still the one on offer stays hidden.
 */
export function barOf(snapshot: UpdateSnapshot, dismissedVersion: string | null): BarView | null {
  const { state } = snapshot;
  if (state.kind !== 'ready' && state.kind !== 'available') return null;
  if (state.version === dismissedVersion) return null;
  if (state.kind === 'ready') {
    return { kind: 'ready', version: state.version, text: readyText(state.version) };
  }
  return { kind: 'available', version: state.version, text: availableText(state.version) };
}

/** The Updates section's text before any check has finished (AC7). */
export const NOT_CHECKED_TEXT = 'Not checked yet';

/** The Updates section's last-check line: the time of the last finished check, or NOT_CHECKED_TEXT (AC7). */
export function lastCheckedTextOf(lastCheckedAt: number | null): string {
  if (lastCheckedAt === null) return NOT_CHECKED_TEXT;
  return `Last checked ${new Date(lastCheckedAt).toLocaleString()}`;
}

/** The text of a finished check, for the status line (AC7). Null while a check runs or before the first one. */
export function checkResultText(snapshot: UpdateSnapshot): string | null {
  const { state, currentVersion } = snapshot;
  if (snapshot.unpackaged) return UNPACKAGED_TEXT;
  if (state.kind === 'none') return upToDateText(currentVersion);
  if (state.kind === 'error') return ERROR_TEXT;
  if (state.kind === 'available') return availableText(state.version);
  if (state.kind === 'ready') return readyText(state.version);
  return null;
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

/** Decodes the named and numeric entities. An unknown or out-of-range entity stays as it is. */
function decodeEntities(text: string): string {
  return text.replace(/&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z]+);/g, (whole, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      return codePointText(Number.parseInt(body.slice(2), 16), whole);
    }
    if (body.startsWith('#')) return codePointText(Number.parseInt(body.slice(1), 10), whole);
    return NAMED_ENTITIES[body] ?? whole;
  });
}

function codePointText(code: number, whole: string): string {
  if (!Number.isInteger(code) || code < 0 || code > 0x10ffff) return whole;
  if (code >= 0xd800 && code <= 0xdfff) return whole;
  return String.fromCodePoint(code);
}

/**
 * Release notes as plain text (AC2). Script and style blocks go with their text; the block ends and line breaks become
 * line breaks; the other tags are stripped; the entities are decoded after the tags are gone, so decoded text is never
 * read as markup. Blank runs collapse, and the text is capped at NOTES_MAX_CHARS. A missing, non-string or empty value
 * becomes NO_NOTES_TEXT.
 */
export function notesToText(raw: unknown): string {
  if (typeof raw !== 'string') return NO_NOTES_TEXT;
  const stripped = raw
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(
      /<\/(p|div|li|ul|ol|h[1-6]|tr|blockquote|pre|section|article|header|footer)\s*>/gi,
      '\n',
    )
    .replace(/<li\b[^>]*>/gi, '- ')
    .replace(/<[^>]*>/g, '');
  const lines = decodeEntities(stripped)
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t\f\v\u00a0]+/g, ' ').trim());
  const collapsed: string[] = [];
  for (const line of lines) {
    if (line === '' && (collapsed.length === 0 || collapsed[collapsed.length - 1] === '')) continue;
    collapsed.push(line);
  }
  const text = collapsed.join('\n').trim();
  if (text === '') return NO_NOTES_TEXT;
  return text.length > NOTES_MAX_CHARS ? text.slice(0, NOTES_MAX_CHARS) : text;
}
