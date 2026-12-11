// The Add a server wizard and the Add provider dialog's shared rules (p8-add-server, D65). Pure: no Node, Electron or DOM
// import, so the renderer, main and the unit tests share one set of checks. The step-1 cards and their detail lines, the
// step-2 prefill and hint, the format choice, the form checks with fixed reasons (the D27 header rule is reused, so a
// reserved name such as Authorization is refused), whether a test result matches the form's current values, the fixed
// Test connection texts per failure kind, and the vendor defaults for Add provider. A reason never holds a key, a header
// value or an address.

import { addressProblem } from '../agent/provider/address';
import { validateHeaders } from '../agent/provider/headers';
import type { HostedVendor, ModelInfo } from './models-overview';
import { hasLineBreak } from './project-rules';
import {
  getServerPreset,
  SERVER_PRESETS,
  type ServerPreset,
  type ServerPresetId,
  type WireFormat,
} from './server-presets';

/** The longest provider name, in characters (the store's limit). */
export const NAME_MAX_LENGTH = 100;

// ---------------------------------------------------------------------------------------------
// Step 1: the server type cards
// ---------------------------------------------------------------------------------------------

/** The detail line of each preset card, as Models2Add.dc.html draws it. */
export const SERVER_DETAILS: Readonly<Record<ServerPresetId, string>> = {
  vllm: 'OpenAI-compatible · :8000',
  ollama: 'OpenAI-compatible · :11434/v1',
  'lm-studio': 'OpenAI-compatible · :1234',
  'llama-cpp': 'OpenAI-compatible · :8080',
  'tgi-sglang': 'OpenAI-compatible',
  litellm: 'Gateway to many providers',
  agentgateway: 'Gateway for models and tools',
  other: 'Any OpenAI- or Anthropic-format URL',
};

/** One step-1 card: a preset's id, its label and its detail line. */
export interface ServerCard {
  id: ServerPresetId;
  label: string;
  detail: string;
}

/** The cards, one per SERVER_PRESETS entry, in the table's order. */
export function serverCards(): ServerCard[] {
  return SERVER_PRESETS.map((preset) => ({
    id: preset.id,
    label: preset.label,
    detail: SERVER_DETAILS[preset.id],
  }));
}

// ---------------------------------------------------------------------------------------------
// Step 2: the prefill, the format choice and the hints
// ---------------------------------------------------------------------------------------------

/** The values step 2 starts with: the name and the address from the preset, and the address hint. */
export interface ConnectPrefill {
  name: string;
  address: string;
  hint: string;
}

/** The step-2 prefill for a preset. The address is empty when the preset has no default. */
export function connectPrefill(preset: ServerPreset): ConnectPrefill {
  if (preset.defaultBaseURL === null) {
    return {
      name: preset.label,
      address: '',
      hint: `Enter the address of your ${preset.label} server.`,
    };
  }
  return {
    name: preset.label,
    address: preset.defaultBaseURL,
    hint: `Filled in from the ${preset.label} default. Change the host if needed.`,
  };
}

/** The format choice is shown only for a preset that offers two formats. */
export function offersFormatChoice(preset: ServerPreset): boolean {
  return preset.formats.length > 1;
}

/** The format names the choice shows. */
export const FORMAT_LABELS: Readonly<Record<WireFormat, string>> = {
  openai: 'OpenAI format',
  anthropic: 'Anthropic format',
};

/** The text under the key field, and the key's placeholder. */
export const KEY_HINT = "Stored in your computer's keychain, never in project files.";

// ---------------------------------------------------------------------------------------------
// The wizard's form
// ---------------------------------------------------------------------------------------------

/** One extra header row. The name and the value are typed; main gets them only on a call. */
export interface HeaderRow {
  name: string;
  value: string;
}

/** The step-2 fields the wizard holds. The key is kept apart (it is never a field of the form). */
export interface ServerForm {
  preset: ServerPresetId;
  name: string;
  address: string;
  format: WireFormat;
  headers: HeaderRow[];
  private: boolean;
}

/** The form a preset starts with: its prefilled name and address, its first format, no headers, private on. */
export function initialServerForm(preset: ServerPreset): ServerForm {
  return {
    preset: preset.id,
    name: connectPrefill(preset).name,
    address: connectPrefill(preset).address,
    format: preset.formats[0],
    headers: [],
    private: true,
  };
}

/** The fixed reasons of the form's checks. None holds a value the user typed. */
export const FORM_REASONS = {
  name: 'The name must be 1 to 100 characters with no line break.',
  address: 'Enter the server address.',
  addressRule: 'The address must be an http or https address with no user name or password.',
  headerName: 'Each extra header needs a name.',
  headerRule:
    'A header name must be a valid HTTP name that the app does not set, such as Authorization. A value cannot hold a line break.',
  headerDuplicate: 'Two extra headers have the same name (names ignore case).',
} as const;

/** The trimmed name when it is 1 to 100 characters with no line break; otherwise null. */
export function cleanFormName(value: string): string | null {
  const trimmed = value.trim();
  const length = Array.from(trimmed).length;
  if (length < 1 || length > NAME_MAX_LENGTH || hasLineBreak(trimmed)) return null;
  return trimmed;
}

/** The address the server is reached at: the typed one, or the preset's default when the field is empty. */
export function effectiveAddress(form: Pick<ServerForm, 'preset' | 'address'>): string | null {
  const typed = form.address.trim();
  if (typed !== '') return typed;
  return getServerPreset(form.preset)?.defaultBaseURL ?? null;
}

/** The header rows that carry anything (a row with a blank name and a blank value is skipped). */
function filledRows(rows: readonly HeaderRow[]): HeaderRow[] {
  return rows.filter((row) => row.name.trim() !== '' || row.value.trim() !== '');
}

/**
 * The first problem with the form, as its fixed reason, or null when the form is valid. A blank address is valid only
 * when the preset has a default, which the save uses. Header values are not trimmed (a value is sent as typed).
 */
export function serverFormProblem(form: ServerForm): string | null {
  const preset = getServerPreset(form.preset);
  if (preset === undefined) return FORM_REASONS.address;
  if (cleanFormName(form.name) === null) return FORM_REASONS.name;

  if (form.address.trim() === '' && preset.defaultBaseURL === null) return FORM_REASONS.address;
  const address = effectiveAddress(form);
  if (address === null || addressProblem(address) !== null) return FORM_REASONS.addressRule;

  const seen = new Set<string>();
  for (const row of filledRows(form.headers)) {
    const name = row.name.trim();
    if (name === '') return FORM_REASONS.headerName;
    if (!validateHeaders({ [name]: row.value }).ok) return FORM_REASONS.headerRule;
    const folded = name.toLowerCase();
    if (seen.has(folded)) return FORM_REASONS.headerDuplicate;
    seen.add(folded);
  }
  return null;
}

/** The extra headers as the record the calls send. Blank rows are left out; names are trimmed. */
export function headersRecordOf(rows: readonly HeaderRow[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const row of filledRows(rows)) out[row.name.trim()] = row.value;
  return out;
}

// ---------------------------------------------------------------------------------------------
// The requests the wizard and the dialog send to main
// ---------------------------------------------------------------------------------------------

/** A self-hosted server as the calls take it. Its key goes beside it, never inside it. */
export interface ServerRequest {
  kind: 'server';
  name: string;
  preset: ServerPresetId;
  address: string;
  format: WireFormat;
  headers: Record<string, string>;
  private: boolean;
}

/** A hosted provider as the calls take it. Its key goes beside it, never inside it. */
export interface HostedRequest {
  kind: 'hosted';
  name: string;
  vendor: HostedVendor;
}

/** What Test connection and the saves take: the server's fields, or a vendor for the hosted test. */
export type ConnectionRequest =
  Omit<ServerRequest, 'name' | 'private'> | { kind: 'hosted'; vendor: HostedVendor };

/** The save request of a server form. Only a valid form has one. */
export function serverRequestOf(form: ServerForm): ServerRequest {
  return {
    kind: 'server',
    name: form.name.trim(),
    preset: form.preset,
    address: form.address.trim(),
    format: form.format,
    headers: headersRecordOf(form.headers),
    private: form.private,
  };
}

/** The Test connection request of a server form: the fields that reach the server. */
export function connectionRequestOf(form: ServerForm): Omit<ServerRequest, 'name' | 'private'> {
  const { kind, preset, address, format, headers } = serverRequestOf(form);
  return { kind, preset, address, format, headers };
}

// ---------------------------------------------------------------------------------------------
// The test result
// ---------------------------------------------------------------------------------------------

/** The answer of Test connection: the listed models, or the fixed reason. */
export type TestAnswer = { ok: true; models: ModelInfo[] } | { ok: false; reason: string };

/** The answer of a save or a remove: done, or the fixed reason it was refused. Nothing else comes back. */
export type ModelsResult = { ok: true } | { ok: false; reason: string };

/** The failure kinds of a test, each with one fixed text. */
export type TestFailure =
  | 'unreachable'
  | 'timeout'
  | 'refused-key'
  | 'not-a-server'
  | 'server-error'
  | 'busy'
  | 'invalid'
  | 'failed';

/** The fixed Test connection text of each failure kind. Never holds an address, a key or a header value. */
export const TEST_TEXTS: Readonly<Record<TestFailure, string>> = {
  unreachable: 'The server could not be reached.',
  timeout: 'The server did not answer in time.',
  'refused-key': 'The server refused the key.',
  'not-a-server': 'The address did not answer as a model server.',
  'server-error': 'The server answered with an error.',
  busy: 'The server is busy. Try again in a moment.',
  invalid: 'The server settings are not valid.',
  failed: 'The test failed.',
};

/**
 * The failure kind of a listing failure: a provider error kind (or 'timeout'). An unknown text is the generic failure,
 * so no text the server sent can reach the window.
 */
export function testFailureOf(failure: string): TestFailure {
  switch (failure) {
    case 'auth':
      return 'refused-key';
    case 'network':
      return 'unreachable';
    case 'timeout':
    case 'aborted':
      return 'timeout';
    case 'bad-request':
      return 'not-a-server';
    case 'server':
      return 'server-error';
    case 'rate-limit':
      return 'busy';
    default:
      return 'failed';
  }
}

/**
 * The inputs a test ran with, as one comparable text: the preset, the effective address, the format, the headers (names
 * ignore case, sorted) and the key. The name and the private flag do not reach the server, so they are left out.
 */
export function testInputsOf(form: ServerForm, key: string): string | null {
  const address = effectiveAddress(form);
  if (address === null) return null;
  const headers = Object.entries(headersRecordOf(form.headers))
    .map(([name, value]) => [name.toLowerCase(), value] as const)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  return JSON.stringify({ preset: form.preset, address, format: form.format, headers, key });
}

/** True when a test ran with exactly these field values and key. A test that never ran is not a match. */
export function testMatches(tested: string | null, form: ServerForm, key: string): boolean {
  return tested !== null && tested === testInputsOf(form, key);
}

// ---------------------------------------------------------------------------------------------
// Add provider
// ---------------------------------------------------------------------------------------------

/** The vendors Add provider offers, in the order the radio group draws them. */
export const VENDOR_ORDER: readonly HostedVendor[] = ['anthropic', 'openai'];

/** The vendor's label, its official address and its wire format. The address is the vendor's own (D65). */
export const HOSTED_VENDORS: Readonly<
  Record<HostedVendor, { label: string; address: string; format: WireFormat }>
> = {
  anthropic: { label: 'Anthropic', address: 'https://api.anthropic.com', format: 'anthropic' },
  openai: { label: 'OpenAI', address: 'https://api.openai.com/v1', format: 'openai' },
};

/** The reason a hosted provider needs a key. */
export const HOSTED_KEY_REASON = 'Enter the API key for this provider.';

/** The first problem with an Add provider form, as its fixed reason, or null when it can be saved. */
export function hostedFormProblem(name: string, key: string): string | null {
  if (cleanFormName(name) === null) return FORM_REASONS.name;
  if (key === '') return HOSTED_KEY_REASON;
  return null;
}

/** The name the dialog prefills for a vendor: the vendor's label. */
export function hostedNameOf(vendor: HostedVendor): string {
  return HOSTED_VENDORS[vendor].label;
}

/**
 * The inputs a hosted test ran with, as one comparable text: the vendor and the key. The name does not reach the vendor,
 * so changing it keeps the test.
 */
export function hostedTestInputsOf(vendor: HostedVendor, key: string): string {
  return JSON.stringify({ vendor, key });
}

/** True when a hosted test ran with this vendor and key. A test that never ran is not a match. */
export function hostedTestMatches(
  tested: string | null,
  vendor: HostedVendor,
  key: string,
): boolean {
  return tested !== null && tested === hostedTestInputsOf(vendor, key);
}

// ---------------------------------------------------------------------------------------------
// The wizard's steps and the remove question
// ---------------------------------------------------------------------------------------------

/** The step ids of the wizard. Step 3 is drawn but cannot be reached in this build. */
/** The wizard's steps: 1 the server type, 2 the connection, 3 Test and assign (p8-test-and-assign, D66). */
export type WizardStep = 'type' | 'connect' | 'test';

/** The three step pills, in order. */
export const WIZARD_PILLS: readonly { id: WizardStep; label: string }[] = [
  { id: 'type', label: 'Server type' },
  { id: 'connect', label: 'Connect' },
  { id: 'test', label: 'Test and assign' },
];

/** The place of a step in the pills' order. */
function orderOf(step: WizardStep): number {
  return WIZARD_PILLS.findIndex((pill) => pill.id === step);
}

/**
 * A pill's state: done (ticked) for a step before the current one, the current step, or a future step that cannot be
 * reached yet. Step 3 is reached when step 2 saves the server (D66).
 */
export function pillState(current: WizardStep, pill: WizardStep): 'done' | 'current' | 'future' {
  if (pill === current) return 'current';
  return orderOf(pill) < orderOf(current) ? 'done' : 'future';
}

/** The step Next goes to: step 1 to step 2. Step 2's Next saves and is not a step. */
export function nextStep(current: WizardStep): WizardStep | null {
  return current === 'type' ? 'connect' : null;
}

/** The step Back goes to: step 2 to step 1. */
export function previousStep(current: WizardStep): WizardStep | null {
  return current === 'connect' ? 'type' : null;
}

/** The remove confirmation's question. */
export const REMOVE_TEXT = (name: string): string =>
  `Remove ${name}? Its key is deleted too, and any job that uses it is set to Not set.`;
