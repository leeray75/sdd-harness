// The saved SSH servers' shared model (p4-ssh-server-add, D48): the field checks the store and the server calls use, the
// types that cross the bridge, the guards of the four server requests, and the pure helpers the Add server dialog
// shows. Shared by both sides, so it imports only from src/shared/ and no Node, Electron or DOM API (the IPv6 check is
// a pure function here for that reason). Every reason is fixed text and never echoes a value from the input.

import { hasLineBreak } from './project-rules';

// ---------------------------------------------------------------------------------------------
// Constants and the fixed reasons
// ---------------------------------------------------------------------------------------------

/** The longest server name, in characters. */
export const MAX_SERVER_NAME_LENGTH = 80;

/** The default SSH port. */
export const DEFAULT_SSH_PORT = 22;

/** The longest key file path, in characters. */
export const MAX_KEY_PATH_LENGTH = 1024;

/** The longest password or key passphrase, in characters. Equal to the secret store's limit (a unit test checks it). */
export const MAX_SERVER_SECRET_LENGTH = 4096;

/** A pinned host key: `SHA256:` and 43 base64 characters. */
export const FINGERPRINT_PATTERN = /^SHA256:[A-Za-z0-9+/]{43}$/;

/** A lowercase UUID: the id of a saved SSH server. */
const SERVER_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const DNS_NAME = /^[A-Za-z0-9]([A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/;
const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/;
const IPV4_OCTET = /^(25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9][0-9]|[0-9])$/;
const USER_NAME = /^[a-z_][a-z0-9_.-]{0,31}$/;
const HEX_GROUP = /^[0-9a-fA-F]{1,4}$/;
const ZONE_ID = /^[0-9a-zA-Z-.:]+$/;
/** An absolute path on any OS: POSIX `/`, a drive `X:\` or `X:/`, or a UNC `\\`. */
const ABSOLUTE_KEY_PATH = /^(\/|[A-Za-z]:[\\/]|\\\\)/;

/** The fixed refusal reasons. None echoes a value from the input. */
export const SERVER_REASONS = {
  noServer: 'no saved server with this id',
  invalid: 'the server details are not valid',
  name: 'the name must be 1 to 80 characters with no line break',
  host: 'the host must be a DNS name, an IPv4 address or an IPv6 address',
  port: 'the port must be a whole number from 1 to 65535',
  user: 'the user name is not valid',
  auth: 'the sign-in method is not valid',
  keyPath: 'the key file must be an absolute path to a file',
  secret: 'the password or key passphrase is not valid',
  secretRequired: 'a password or key passphrase is needed for this sign-in method',
  secretUnexpected: 'no password or key passphrase is used with this sign-in method',
  secretSave: 'the password or key passphrase could not be saved, so nothing changed',
  fingerprint: 'the host key fingerprint must be a SHA256 fingerprint',
  hostKey: 'the host key is pinned only by trusting it',
  inUse: 'a project uses this server, so it cannot be removed',
  save: 'the servers could not be saved, so nothing changed',
  failed: 'the action failed',
} as const;

// ---------------------------------------------------------------------------------------------
// Field checks
// ---------------------------------------------------------------------------------------------

/** A field check: the cleaned value, or the fixed reason it failed. */
export type FieldCheck<T> = { ok: true; value: T } | { ok: false; reason: string };

function fieldFail<T = never>(reason: string): FieldCheck<T> {
  return { ok: false, reason };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The trimmed name when it is 1 to 80 characters with no line break; otherwise null. */
export function cleanServerName(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  const length = Array.from(trimmed).length;
  if (length < 1 || length > MAX_SERVER_NAME_LENGTH) return null;
  if (hasLineBreak(trimmed)) return null;
  return trimmed;
}

/**
 * The pure IPv6 test, agreeing with `node:net` `isIPv6`: eight groups of one to four hex digits, or fewer with one `::`,
 * with an IPv4 dotted quad allowed as the last two groups, and an optional `%zone` suffix.
 */
export function isIPv6Literal(text: string): boolean {
  const percent = text.indexOf('%');
  let address = text;
  if (percent >= 0) {
    if (!ZONE_ID.test(text.slice(percent + 1))) return false;
    address = text.slice(0, percent);
  }
  if (address.length === 0) return false;
  if (address.includes('.')) {
    const lastColon = address.lastIndexOf(':');
    if (lastColon < 0) return false;
    const quad = address.slice(lastColon + 1).split('.');
    if (quad.length !== 4 || !quad.every((octet) => IPV4_OCTET.test(octet))) return false;
    address = `${address.slice(0, lastColon + 1)}0:0`;
  }
  const halves = address.split('::');
  if (halves.length > 2) return false;
  const groupsOf = (side: string): string[] | null => {
    if (side === '') return [];
    const groups = side.split(':');
    return groups.every((group) => HEX_GROUP.test(group)) ? groups : null;
  };
  const head = groupsOf(halves[0] ?? '');
  if (head === null) return false;
  if (halves.length === 1) return head.length === 8;
  const tail = groupsOf(halves[1] ?? '');
  if (tail === null) return false;
  return head.length + tail.length <= 7;
}

/** A DNS name, an IPv4 address, or an IPv6 address (bare or in brackets). No space, no `@`, no leading `-`. */
export function cleanServerHost(value: unknown): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length > 255) return null;
  if (value.startsWith('[') && value.endsWith(']')) {
    return isIPv6Literal(value.slice(1, -1)) ? value : null;
  }
  if (IPV4.test(value)) {
    return value.split('.').every((octet) => Number(octet) <= 255) ? value : null;
  }
  if (isIPv6Literal(value)) return value;
  return DNS_NAME.test(value) ? value : null;
}

/** A whole number from 1 to 65535; otherwise null. */
export function cleanServerPort(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isInteger(value)) return null;
  return value >= 1 && value <= 65535 ? value : null;
}

/** The store's user name pattern; otherwise null. */
export function cleanServerUser(value: unknown): string | null {
  return typeof value === 'string' && USER_NAME.test(value) ? value : null;
}

// ---------------------------------------------------------------------------------------------
// The sign-in method
// ---------------------------------------------------------------------------------------------

/** How the app signs in to a server, as a request carries it (D43). The key's passphrase and a password are not here. */
export type ServerAuthInput =
  | { method: 'key'; keyPath: string; hasPassphrase: boolean }
  | { method: 'agent' }
  | { method: 'password' };

/** The sign-in method, with exactly the keys of its shape. A key path must be absolute on any OS. */
export function cleanServerAuth(value: unknown): FieldCheck<ServerAuthInput> {
  if (!isRecord(value)) return fieldFail(SERVER_REASONS.auth);
  const keys = Object.keys(value).sort().join(',');
  if (value['method'] === 'agent' || value['method'] === 'password') {
    if (keys !== 'method') return fieldFail(SERVER_REASONS.auth);
    return {
      ok: true,
      value: value['method'] === 'agent' ? { method: 'agent' } : { method: 'password' },
    };
  }
  if (value['method'] === 'key') {
    if (keys !== 'hasPassphrase,keyPath,method') return fieldFail(SERVER_REASONS.auth);
    const keyPath = value['keyPath'];
    if (
      typeof keyPath !== 'string' ||
      keyPath === '' ||
      keyPath.length > MAX_KEY_PATH_LENGTH ||
      keyPath.includes('\0') ||
      hasLineBreak(keyPath) ||
      !ABSOLUTE_KEY_PATH.test(keyPath)
    ) {
      return fieldFail(SERVER_REASONS.keyPath);
    }
    const hasPassphrase = value['hasPassphrase'];
    if (typeof hasPassphrase !== 'boolean') return fieldFail(SERVER_REASONS.auth);
    return { ok: true, value: { method: 'key', keyPath, hasPassphrase } };
  }
  return fieldFail(SERVER_REASONS.auth);
}

/** The secret a sign-in method needs: 'password', 'passphrase', or null when it needs none. */
export function secretKindForAuth(auth: ServerAuthInput): 'password' | 'passphrase' | null {
  if (auth.method === 'password') return 'password';
  if (auth.method === 'key' && auth.hasPassphrase) return 'passphrase';
  return null;
}

// ---------------------------------------------------------------------------------------------
// The types that cross the bridge
// ---------------------------------------------------------------------------------------------

/** The request to save a server. `secret` is given exactly when the sign-in method needs one. */
export interface AddServerRequest {
  name: string;
  host: string;
  port: number;
  user: string;
  auth: ServerAuthInput;
  secret?: string;
}

/** The request for probe and remove: the saved server's id. */
export interface ServerIdRequest {
  server: string;
}

/** The request to trust a host key: the server and the fingerprint the probe showed. */
export interface TrustRequest {
  server: string;
  fingerprint: string;
}

/** The request to open the key file dialog: no fields. */
export type KeyBrowseRequest = Record<string, never>;

/** The refusal every server call returns when it cannot run. */
export type ServerCallRefusal = {
  ok: false;
  code: 'untrusted-sender' | 'invalid' | 'no-gesture' | 'refused';
  reason: string;
};

/** The saved server a successful add answers with: no host, user, key path or secret. */
export interface AddedServer {
  id: string;
  name: string;
  trusted: false;
}

/** The saved server a successful trust answers with. */
export interface TrustedServer {
  id: string;
  name: string;
  trusted: true;
}

/** What a host-key probe found. `failed` carries the fixed reason from SSH_RECONNECT_REASONS. */
export type ProbeOutcome =
  | { kind: 'fingerprint'; fingerprint: string }
  | { kind: 'trusted' }
  | { kind: 'changed' }
  | { kind: 'failed'; reason: string };

export type AddServerResult = { ok: true; server: AddedServer } | ServerCallRefusal;

export type ProbeResult = { ok: true; outcome: ProbeOutcome } | ServerCallRefusal;

export type TrustResult =
  | {
      ok: true;
      server: TrustedServer;
      signIn: { ok: true } | { ok: false; reason: string };
    }
  | ServerCallRefusal;

export type RemoveServerResult = { ok: true } | ServerCallRefusal;

export type KeyBrowseResult = { ok: true; path: string | null } | ServerCallRefusal;

// ---------------------------------------------------------------------------------------------
// The guards
// ---------------------------------------------------------------------------------------------

/** The outcome of a guard: the checked request, or the fixed reason it was refused. */
export type ServerParse<T> = { ok: true; request: T } | { ok: false; reason: string };

/** The reason for a request that is not a plain object with exactly the listed fields. Names the fields, never a value. */
function shapeReason(required: readonly string[], optional: readonly string[] = []): string {
  const names = [...required, ...optional.map((key) => `${key} (optional)`)];
  return `the request must have exactly the fields ${names.length === 0 ? 'none' : names.join(', ')}`;
}

/** True when the value is a plain object (its prototype is Object.prototype or null). */
function isPlainObject(value: unknown): boolean {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const prototype: unknown = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** The record when the value is a plain object with the required keys and no others but the optional ones. */
function plainFields(
  value: unknown,
  required: readonly string[],
  optional: readonly string[] = [],
): Record<string, unknown> | null {
  if (!isPlainObject(value)) return null;
  const keys = Object.keys(value as object);
  if (!required.every((key) => keys.includes(key))) return null;
  if (!keys.every((key) => required.includes(key) || optional.includes(key))) return null;
  return value as Record<string, unknown>;
}

/** Checks the add request: name, host, port, user, auth, and the secret the sign-in method needs (and no other). */
export function parseAddServerRequest(value: unknown): ServerParse<AddServerRequest> {
  const required = ['auth', 'host', 'name', 'port', 'user'];
  const record = plainFields(value, required, ['secret']);
  if (record === null) return { ok: false, reason: shapeReason(required, ['secret']) };
  const name = cleanServerName(record['name']);
  if (name === null) return { ok: false, reason: SERVER_REASONS.name };
  const host = cleanServerHost(record['host']);
  if (host === null) return { ok: false, reason: SERVER_REASONS.host };
  const port = cleanServerPort(record['port']);
  if (port === null) return { ok: false, reason: SERVER_REASONS.port };
  const user = cleanServerUser(record['user']);
  if (user === null) return { ok: false, reason: SERVER_REASONS.user };
  if (!isPlainObject(record['auth'])) return { ok: false, reason: SERVER_REASONS.auth };
  const auth = cleanServerAuth(record['auth']);
  if (!auth.ok) return { ok: false, reason: auth.reason };

  const kind = secretKindForAuth(auth.value);
  // A key that is undefined counts as no secret: the bridge may carry the key with no value.
  const secret = record['secret'];
  if (secret === undefined) {
    if (kind !== null) return { ok: false, reason: SERVER_REASONS.secretRequired };
    return { ok: true, request: { name, host, port, user, auth: auth.value } };
  }
  if (kind === null) return { ok: false, reason: SERVER_REASONS.secretUnexpected };
  if (typeof secret !== 'string' || secret.length < 1 || secret.length > MAX_SERVER_SECRET_LENGTH) {
    return { ok: false, reason: SERVER_REASONS.secret };
  }
  return { ok: true, request: { name, host, port, user, auth: auth.value, secret } };
}

/** Checks a server-id request: exactly `server`, a lowercase UUID. */
export function parseServerIdRequest(value: unknown): ServerParse<ServerIdRequest> {
  const record = plainFields(value, ['server']);
  if (record === null) return { ok: false, reason: shapeReason(['server']) };
  const server = record['server'];
  if (typeof server !== 'string' || !SERVER_ID_PATTERN.test(server)) {
    return { ok: false, reason: SERVER_REASONS.noServer };
  }
  return { ok: true, request: { server } };
}

/** Checks a trust request: exactly `server` and `fingerprint`, the fingerprint in the SHA256 form. */
export function parseTrustRequest(value: unknown): ServerParse<TrustRequest> {
  const record = plainFields(value, ['fingerprint', 'server']);
  if (record === null) return { ok: false, reason: shapeReason(['fingerprint', 'server']) };
  const server = record['server'];
  if (typeof server !== 'string' || !SERVER_ID_PATTERN.test(server)) {
    return { ok: false, reason: SERVER_REASONS.noServer };
  }
  const fingerprint = record['fingerprint'];
  if (typeof fingerprint !== 'string' || !FINGERPRINT_PATTERN.test(fingerprint)) {
    return { ok: false, reason: SERVER_REASONS.fingerprint };
  }
  return { ok: true, request: { server, fingerprint } };
}

/** Checks the key browse request: an empty plain object. */
export function parseKeyBrowseRequest(value: unknown): ServerParse<KeyBrowseRequest> {
  const record = plainFields(value, []);
  if (record === null) return { ok: false, reason: shapeReason([]) };
  return { ok: true, request: {} };
}

// ---------------------------------------------------------------------------------------------
// Form helpers for the renderer
// ---------------------------------------------------------------------------------------------

/** The Add server form as the dialog holds it. The port is text, as typed. */
export interface ServerForm {
  name: string;
  host: string;
  port: string;
  user: string;
  method: 'key' | 'agent' | 'password';
  keyPath: string;
  hasPassphrase: boolean;
  secret: string;
}

/** The sign-in method of a form, in the shape the request carries. */
export function serverAuthOf(form: ServerForm): ServerAuthInput {
  if (form.method === 'key') {
    return { method: 'key', keyPath: form.keyPath, hasPassphrase: form.hasPassphrase };
  }
  return form.method === 'agent' ? { method: 'agent' } : { method: 'password' };
}

/** The first fixed reason the form fails, or null when it can be saved. */
export function serverFormReason(form: ServerForm): string | null {
  if (cleanServerName(form.name) === null) return SERVER_REASONS.name;
  if (cleanServerHost(form.host) === null) return SERVER_REASONS.host;
  const port = /^\d{1,5}$/.test(form.port) ? cleanServerPort(Number(form.port)) : null;
  if (port === null) return SERVER_REASONS.port;
  if (cleanServerUser(form.user) === null) return SERVER_REASONS.user;
  const auth = cleanServerAuth(serverAuthOf(form));
  if (!auth.ok) return auth.reason;
  const kind = secretKindForAuth(auth.value);
  if (kind === null) return null;
  if (form.secret.length === 0) return SERVER_REASONS.secretRequired;
  if (form.secret.length > MAX_SERVER_SECRET_LENGTH) return SERVER_REASONS.secret;
  return null;
}
