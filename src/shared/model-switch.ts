// The switch to a job's backup model, as the app says it (p8-backup-switch-over, G5, D68): the four causes with their fixed
// words, the check and the clean-up of the model names that go in a line, and the texts of the chat line, the activity
// line and the ledger's model text. Shared by both sides, so it imports no Node, Electron or DOM API.
//
// A text here holds fixed words and the two model names only, never an address, a header, a key or a server's own text.
// A model name comes from a server or a user, so it is checked as plain text and bounded before it is used anywhere.

/** The failure kinds that make a switch. `auth` switches at once; the others after one retry (G2). */
export const SWITCH_CAUSES = ['network', 'server', 'rate-limit', 'auth'] as const;
export type SwitchCause = (typeof SWITCH_CAUSES)[number];

/** The words of each cause (G5), after the main model's name: "<main> can't be reached". */
export const CAUSE_WORDS: Readonly<Record<SwitchCause, string>> = {
  network: "can't be reached",
  server: 'had a server error',
  'rate-limit': 'is too busy',
  auth: 'refused the key',
};

/** The longest model name a line may hold, in characters (code points). A longer name is cut with an ellipsis. */
export const MODEL_NAME_MAX_CHARS = 80;

/** The name shown when a model name is empty after the clean-up. */
const NO_NAME = 'unnamed model';

/** True for one of the four causes. */
export function isSwitchCause(value: unknown): value is SwitchCause {
  return typeof value === 'string' && (SWITCH_CAUSES as readonly string[]).includes(value);
}

/** True for a control character or a line separator: C0, DEL, C1, and the two Unicode line separators. */
function isControlCode(code: number): boolean {
  return code <= 0x1f || (code >= 0x7f && code <= 0x9f) || code === 0x2028 || code === 0x2029;
}

/** True when a string is a model name a line may hold: 1 to 80 characters, no control character, no edge space. */
export function isModelName(value: unknown): value is string {
  if (typeof value !== 'string' || value === '' || value !== value.trim()) return false;
  if (Array.from(value).length > MODEL_NAME_MAX_CHARS) return false;
  for (const char of value) {
    if (isControlCode(char.codePointAt(0) ?? 0)) return false;
  }
  return true;
}

/**
 * A model name made fit for a line: control characters and line breaks become spaces, runs of space become one, the ends
 * are trimmed, and a name over 80 characters is cut to 79 and an ellipsis. The ledger reads its models line by its
 * `Reviewer:` label, and a switched model by the `(backup for ` marker, so those inside a name are written without
 * their colon and as `(backup of `. An empty result reads `unnamed model`. The result always passes isModelName.
 */
export function cleanModelName(name: string): string {
  const spaced = Array.from(name)
    .map((char) => (isControlCode(char.codePointAt(0) ?? 0) ? ' ' : char))
    .join('')
    .replace(/Reviewer:/gi, (label) => label.slice(0, -1))
    .replace(/\s+/g, ' ')
    // The ledger's model text is "<backup> (backup for <main>)", so a name may not hold that marker.
    .replace(/\(backup for /gi, '(backup of ')
    .trim();
  if (spaced === '') return NO_NAME;
  const chars = Array.from(spaced);
  if (chars.length <= MODEL_NAME_MAX_CHARS) return spaced;
  return `${chars
    .slice(0, MODEL_NAME_MAX_CHARS - 1)
    .join('')
    .trimEnd()}…`;
}

/** The two models of a switch and its cause: the main model that failed, the backup that took over, and why. */
export interface ModelSwitch {
  main: string;
  backup: string;
  cause: SwitchCause;
}

/** A switch with its names cleaned (cleanModelName). The producers of a switch pass it through this. */
export function cleanSwitch(value: ModelSwitch): ModelSwitch {
  return {
    main: cleanModelName(value.main),
    backup: cleanModelName(value.backup),
    cause: value.cause,
  };
}

/** The sentence tail shared by the two lines: `<backup>: <main> <cause words>`. */
function tailOf(value: ModelSwitch): string {
  return `${value.backup}: ${value.main} ${CAUSE_WORDS[value.cause]}`;
}

/** The chat line above a reply that was written by the backup (G5): "Switched to the backup model <backup>: <main> <cause>". */
export function chatSwitchText(value: ModelSwitch): string {
  return `Switched to the backup model ${tailOf(value)}`;
}

/** The activity line of a switch (G5): "<job> switched to the backup model <backup>: <main> <cause>". */
export function activitySwitchText(job: string, value: ModelSwitch): string {
  return `${job} switched to the backup model ${tailOf(value)}`;
}

/** The text of the model in use after a switch, in the ledger and the report (G5): "<backup> (backup for <main>)". */
export function backupModelText(backup: string, main: string): string {
  return `${backup} (backup for ${main})`;
}

/**
 * The parsed `<backup> (backup for <main>)` text of a ledger model value, or null when the value is a plain model name.
 * It reads the whole text back: the backup is everything before ` (backup for `, the main is what is inside.
 */
export function parseBackupModelText(text: string): { backup: string; main: string } | null {
  const marker = ' (backup for ';
  if (!text.endsWith(')')) return null;
  const at = text.indexOf(marker);
  if (at <= 0) return null;
  const backup = text.slice(0, at);
  const main = text.slice(at + marker.length, -1);
  if (!isModelName(backup) || !isModelName(main)) return null;
  return { backup, main };
}
