// The e2e fake of the host-key probe (p4-ssh-server-add, D48). An unpackaged run with HARNESS_SSH_PROBE_FAKE=1 makes the
// server calls' probe transport this fake, so the e2e suite runs the add, probe and trust flow with no network. It
// offers one fixed fingerprint while a server has no pinned key, accepts the sign-in when the pinned key is that
// fingerprint, and reports a changed key otherwise. A packaged app never reads the variable (the app's wiring in
// src/main/index.ts). It imports no ssh2 and no Node file or process API, and it never leaves main.

import type { SshServer } from '../projects/servers';
import type {
  ConnectResult,
  SshExecResult,
  SshSftp,
  SshTransport,
  SystemPlatform,
} from './ssh-transport';
import type { ConnectionState } from './types';

/** The fingerprint the fake offers: `SHA256:` and 43 `A`s, a well-formed value the store will pin. */
export const FAKE_PROBE_FINGERPRINT = `SHA256:${'A'.repeat(43)}`;

/** The SFTP session of the fake: a probe never uses it, so every call fails as a session that is not up does. */
const NOT_CONNECTED: SshSftp = new Proxy({} as SshSftp, {
  get: () => async () => {
    throw Object.assign(new Error('the session is not connected'), { code: 'ENOTCONN' });
  },
});

/** A throwaway transport to one saved server that answers the fake probe's connect. */
export function fakeProbeTransport(server: SshServer): SshTransport {
  let state: ConnectionState = 'unreachable';
  return {
    state: () => state,
    onChange: () => () => undefined,
    connect: async (): Promise<ConnectResult> => {
      if (server.hostKey === null) {
        return { ok: false, code: 'host-key-unknown', fingerprint: FAKE_PROBE_FINGERPRINT };
      }
      if (server.hostKey === FAKE_PROBE_FINGERPRINT) {
        state = 'connected';
        return { ok: true };
      }
      return { ok: false, code: 'host-key-changed' };
    },
    platform: (): SystemPlatform | null => null,
    identity: () => null,
    connectionId: () => 0,
    sftp: NOT_CONNECTED,
    exec: async (): Promise<SshExecResult> => ({ started: false }),
    close: () => {
      state = 'unreachable';
    },
  };
}
