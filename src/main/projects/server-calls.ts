// The SSH server calls in main (p4-ssh-server-add, D48): add a server, probe its host key, trust the probed key, remove
// an untrusted server and browse for a key file. Main only, and no Electron import: the sender check, the gesture
// tracker, the logger, the server store, the probe transport maker, the project check, the forget step and the key
// file dialog are passed in. Each call checks the sender first, then the request (its guard), then the gesture, and
// answers a result; it never rejects. Each call writes one decision line, with no name, host, port, user, key path,
// fingerprint, secret or server id. No node:fs, node:fs/promises or node:child_process import.

import { join } from 'node:path';
import type { ConnectFailure, ConnectResult, SshTransport } from '../env/ssh-transport';
import { SSH_RECONNECT_REASONS } from '../env/ssh';
import type { HumanActionSender } from '../human/channel';
import type { GestureTracker } from '../human/gesture';
import type { Logger } from '../log';
import {
  FINGERPRINT_PATTERN,
  parseAddServerRequest,
  parseKeyBrowseRequest,
  parseServerIdRequest,
  parseTrustRequest,
  SERVER_REASONS,
  type AddServerResult,
  type KeyBrowseResult,
  type ProbeOutcome,
  type ProbeResult,
  type RemoveServerResult,
  type ServerCallRefusal,
  type TrustResult,
} from '../../shared/ssh-server-form';
import type { ServerStore, SshServer } from './servers';

export interface ServerCallsDeps {
  /** True only for the app's own window and top-level page. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** The gesture tracker the other channels use, so each gesture serves one request. */
  tracker: GestureTracker;
  logger: Logger;
  /** The saved servers: add, get, list, trustHostKey and remove. */
  servers: Pick<ServerStore, 'add' | 'get' | 'list' | 'trustHostKey' | 'remove'>;
  /** A throwaway transport to one saved server. The app passes `appSshTransport` over the store's latest record. */
  probeTransport: (server: SshServer) => SshTransport;
  /** True while a project uses the server (the store's remove refuses then). */
  projectsUsing: (serverId: string) => boolean;
  /** Closes and drops the server's shared transport after it is removed (forgetSshTransport, D43). */
  forgetTransport: (serverId: string) => void;
  /** Opens the key file dialog at a default path. Resolves the chosen file, or null when cancelled. */
  chooseKeyFile: (defaultPath: string) => Promise<string | null>;
  /** The user's home folder; the key dialog opens at `<home>/.ssh`. */
  homeDir: string;
  /** The time in milliseconds, for the probe's expiry. */
  now: () => number;
}

export interface ServerCalls {
  /** Saves a server, untrusted, with its secret. Needs a gesture. */
  add(sender: HumanActionSender, raw: unknown): Promise<AddServerResult>;
  /** Probes a saved server's host key on a throwaway connection. Needs a gesture. */
  probe(sender: HumanActionSender, raw: unknown): Promise<ProbeResult>;
  /** Pins a host key the probe showed, then checks the sign-in. Needs a gesture. */
  trust(sender: HumanActionSender, raw: unknown): Promise<TrustResult>;
  /** Removes an untrusted server nothing uses. Needs a gesture. */
  remove(sender: HumanActionSender, raw: unknown): Promise<RemoveServerResult>;
  /** The key file dialog, at `<home>/.ssh`. Needs a gesture. */
  keyBrowse(sender: HumanActionSender, raw: unknown): Promise<KeyBrowseResult>;
}

/** How long a probe's fingerprint may be trusted, in milliseconds (D48). */
export const PROBE_EXPIRY_MS = 5 * 60 * 1000;

const UNTRUSTED_REASON = 'the call did not come from the app window';
const NO_GESTURE_REASON = 'no user gesture in the app window just before the call';
const CHECK_AGAIN_REASON = 'check the host key again before trusting it';
const TRUSTED_REMOVE_REASON = 'a trusted server cannot be removed here';

/** A probe's remembered fingerprint, with the time main took it. */
interface ProbeEntry {
  fingerprint: string;
  at: number;
}

/** The reason a failed connect gives, from the reconnect reasons (D43). */
function reasonOf(code: string): string {
  return Object.prototype.hasOwnProperty.call(SSH_RECONNECT_REASONS, code)
    ? SSH_RECONNECT_REASONS[code as ConnectFailure]
    : SSH_RECONNECT_REASONS.unreachable;
}

/** The name of a thrown value, for the log: its error name only. */
function nameOf(error: unknown): string {
  return error instanceof Error ? error.name : 'non-error';
}

export function createServerCalls(deps: ServerCallsDeps): ServerCalls {
  const { logger, servers } = deps;
  /** The fingerprints main's own probes saw, by server id. Only trust reads it. */
  const probes = new Map<string, ProbeEntry>();

  /**
   * Writes the one decision line of a call: `ssh server <call>: accepted`, or `ssh server <call>: refused (<code>)`,
   * with a detail (` outcome=`, ` signin=`, ` error=`) when the call has one.
   */
  function logLine(call: string, outcome: 'accepted' | 'refused', code: string, detail = ''): void {
    const head =
      outcome === 'accepted'
        ? `ssh server ${call}: accepted`
        : `ssh server ${call}: refused (${code})`;
    const line = `${head}${detail}`;
    if (outcome === 'accepted') logger.info(line);
    else logger.error(line);
  }

  function refuse(
    call: string,
    code: ServerCallRefusal['code'],
    reason: string,
    detail = '',
  ): ServerCallRefusal {
    logLine(call, 'refused', code, detail);
    return { ok: false, code, reason };
  }

  /** One throwaway connection: connect, then always close (D48). A throw from the transport propagates. */
  async function connectOnce(server: SshServer): Promise<ConnectResult> {
    const transport = deps.probeTransport(server);
    try {
      return await transport.connect();
    } finally {
      transport.close();
    }
  }

  /** The probe outcome of a connect, which also remembers a fingerprint main was offered. */
  function outcomeOf(serverId: string, result: ConnectResult): ProbeOutcome {
    if (result.ok) return { kind: 'trusted' };
    if (
      result.code === 'host-key-unknown' &&
      result.fingerprint !== undefined &&
      FINGERPRINT_PATTERN.test(result.fingerprint)
    ) {
      probes.set(serverId, { fingerprint: result.fingerprint, at: deps.now() });
      return { kind: 'fingerprint', fingerprint: result.fingerprint };
    }
    if (result.code === 'host-key-changed') return { kind: 'changed' };
    return { kind: 'failed', reason: reasonOf(result.code) };
  }

  return {
    async add(sender, raw) {
      if (!deps.isTrustedSender(sender)) return refuse('add', 'untrusted-sender', UNTRUSTED_REASON);
      const parsed = parseAddServerRequest(raw);
      if (!parsed.ok) return refuse('add', 'invalid', parsed.reason);
      if (!deps.tracker.consume()) return refuse('add', 'no-gesture', NO_GESTURE_REASON);
      try {
        const { secret, ...fields } = parsed.request;
        const added = await servers.add(fields, secret);
        if (!added.ok) return refuse('add', 'refused', added.reason);
        logLine('add', 'accepted', '');
        return {
          ok: true,
          server: { id: added.server.id, name: added.server.name, trusted: false },
        };
      } catch (error) {
        return refuse('add', 'refused', SERVER_REASONS.failed, ` error=${nameOf(error)}`);
      }
    },

    async probe(sender, raw) {
      if (!deps.isTrustedSender(sender))
        return refuse('probe', 'untrusted-sender', UNTRUSTED_REASON);
      const parsed = parseServerIdRequest(raw);
      if (!parsed.ok) return refuse('probe', 'invalid', parsed.reason);
      if (!deps.tracker.consume()) return refuse('probe', 'no-gesture', NO_GESTURE_REASON);
      const id = parsed.request.server;
      // A new probe replaces any earlier fingerprint for the server, whatever this one finds.
      probes.delete(id);
      try {
        const server = servers.get(id);
        if (server === null) return refuse('probe', 'refused', SERVER_REASONS.noServer);
        const outcome = outcomeOf(id, await connectOnce(server));
        logLine('probe', 'accepted', '', ` outcome=${outcome.kind}`);
        return { ok: true, outcome };
      } catch (error) {
        logLine('probe', 'accepted', '', ` outcome=failed error=${nameOf(error)}`);
        return { ok: true, outcome: { kind: 'failed', reason: reasonOf('unreachable') } };
      }
    },

    async trust(sender, raw) {
      if (!deps.isTrustedSender(sender))
        return refuse('trust', 'untrusted-sender', UNTRUSTED_REASON);
      const parsed = parseTrustRequest(raw);
      if (!parsed.ok) return refuse('trust', 'invalid', parsed.reason);
      if (!deps.tracker.consume()) return refuse('trust', 'no-gesture', NO_GESTURE_REASON);
      const { server: id, fingerprint } = parsed.request;
      try {
        const entry = probes.get(id);
        const fresh =
          entry !== undefined &&
          entry.fingerprint === fingerprint &&
          deps.now() - entry.at < PROBE_EXPIRY_MS;
        if (!fresh) return refuse('trust', 'refused', CHECK_AGAIN_REASON);
        // The entry is used once: it goes whether or not the pin is saved.
        probes.delete(id);
        const pinned = await servers.trustHostKey(id, fingerprint);
        if (!pinned.ok) return refuse('trust', 'refused', pinned.reason);

        // The pin stays even when the sign-in check fails.
        let signIn: { ok: true } | { ok: false; reason: string };
        let thrown = '';
        try {
          const signed = await connectOnce(pinned.server);
          signIn = signed.ok ? { ok: true } : { ok: false, reason: reasonOf(signed.code) };
        } catch (error) {
          signIn = { ok: false, reason: reasonOf('unreachable') };
          thrown = ` error=${nameOf(error)}`;
        }
        logLine('trust', 'accepted', '', ` signin=${signIn.ok ? 'ok' : 'failed'}${thrown}`);
        return {
          ok: true,
          server: { id: pinned.server.id, name: pinned.server.name, trusted: true },
          signIn,
        };
      } catch (error) {
        return refuse('trust', 'refused', SERVER_REASONS.failed, ` error=${nameOf(error)}`);
      }
    },

    async remove(sender, raw) {
      if (!deps.isTrustedSender(sender))
        return refuse('remove', 'untrusted-sender', UNTRUSTED_REASON);
      const parsed = parseServerIdRequest(raw);
      if (!parsed.ok) return refuse('remove', 'invalid', parsed.reason);
      if (!deps.tracker.consume()) return refuse('remove', 'no-gesture', NO_GESTURE_REASON);
      const id = parsed.request.server;
      try {
        const existing = servers.get(id);
        if (existing !== null && existing.hostKey !== null) {
          return refuse('remove', 'refused', TRUSTED_REMOVE_REASON);
        }
        const removed = await servers.remove(id, deps.projectsUsing);
        if (!removed.ok) return refuse('remove', 'refused', removed.reason);
        deps.forgetTransport(id);
        probes.delete(id);
        logLine('remove', 'accepted', '');
        return { ok: true };
      } catch (error) {
        return refuse('remove', 'refused', SERVER_REASONS.failed, ` error=${nameOf(error)}`);
      }
    },

    async keyBrowse(sender, raw) {
      if (!deps.isTrustedSender(sender))
        return refuse('keyBrowse', 'untrusted-sender', UNTRUSTED_REASON);
      const parsed = parseKeyBrowseRequest(raw);
      if (!parsed.ok) return refuse('keyBrowse', 'invalid', parsed.reason);
      if (!deps.tracker.consume()) return refuse('keyBrowse', 'no-gesture', NO_GESTURE_REASON);
      try {
        const path = await deps.chooseKeyFile(join(deps.homeDir, '.ssh'));
        logLine('keyBrowse', 'accepted', '');
        return { ok: true, path };
      } catch (error) {
        return refuse('keyBrowse', 'refused', SERVER_REASONS.failed, ` error=${nameOf(error)}`);
      }
    },
  };
}
