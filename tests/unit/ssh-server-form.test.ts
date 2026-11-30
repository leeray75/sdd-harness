import { isIPv6 } from 'node:net';
import { describe, expect, it } from 'vitest';
import { MAX_SECRET_VALUE_LENGTH } from '../../src/main/secrets/store';
import {
  FINGERPRINT_PATTERN,
  MAX_SERVER_SECRET_LENGTH,
  cleanServerAuth,
  cleanServerHost,
  cleanServerName,
  cleanServerPort,
  cleanServerUser,
  isIPv6Literal,
  parseAddServerRequest,
  parseKeyBrowseRequest,
  parseServerIdRequest,
  parseTrustRequest,
  secretKindForAuth,
  serverAuthOf,
  serverFormReason,
  type ServerForm,
} from '../../src/shared/ssh-server-form';

const ID = '0f8fad5b-d9cb-469f-a165-8c45a0b1c2d3';
const FP = `SHA256:${'A'.repeat(43)}`;

function form(overrides: Partial<ServerForm> = {}): ServerForm {
  return {
    name: 'Build box',
    host: 'build.example.com',
    port: '22',
    user: 'deploy',
    method: 'password',
    keyPath: '',
    hasPassphrase: false,
    secret: 'pw',
    ...overrides,
  };
}

function addBody(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    name: 'Build box',
    host: 'build.example.com',
    port: 22,
    user: 'deploy',
    auth: { method: 'password' },
    secret: 'pw',
    ...overrides,
  };
}

describe('the field checks', () => {
  it('trims and limits the name', () => {
    expect(cleanServerName('  Box  ')).toBe('Box');
    expect(cleanServerName('   ')).toBeNull();
    expect(cleanServerName('a'.repeat(80))).toBe('a'.repeat(80));
    expect(cleanServerName('a'.repeat(81))).toBeNull();
    expect(cleanServerName('a\nb')).toBeNull();
    expect(cleanServerName(3)).toBeNull();
  });

  it('accepts DNS names, IPv4 and IPv6 hosts and refuses the rest', () => {
    expect(cleanServerHost('build.example.com')).toBe('build.example.com');
    expect(cleanServerHost('10.0.0.255')).toBe('10.0.0.255');
    expect(cleanServerHost('10.0.0.256')).toBeNull();
    expect(cleanServerHost('[2001:db8::1]')).toBe('[2001:db8::1]');
    expect(cleanServerHost('2001:db8::1')).toBe('2001:db8::1');
    expect(cleanServerHost('-bad')).toBeNull();
    expect(cleanServerHost('has space')).toBeNull();
    expect(cleanServerHost('user@host')).toBeNull();
    expect(cleanServerHost('')).toBeNull();
  });

  it('checks the port, the user and the fingerprint pattern', () => {
    expect(cleanServerPort(1)).toBe(1);
    expect(cleanServerPort(65535)).toBe(65535);
    expect(cleanServerPort(0)).toBeNull();
    expect(cleanServerPort(65536)).toBeNull();
    expect(cleanServerPort(22.5)).toBeNull();
    expect(cleanServerUser('deploy')).toBe('deploy');
    expect(cleanServerUser('Deploy')).toBeNull();
    expect(FINGERPRINT_PATTERN.test(FP)).toBe(true);
    expect(FINGERPRINT_PATTERN.test(`SHA256:${'A'.repeat(42)}`)).toBe(false);
  });
});

describe('isIPv6Literal agrees with node:net isIPv6', () => {
  const table = [
    '::',
    '::1',
    '1::',
    '1::2',
    '2001:db8::1',
    '1:2:3:4:5:6:7:8',
    '1:2:3:4:5:6:7::',
    '1:2:3:4:5:6:7:8:9',
    '1:2:3:4:5:6:7',
    '1:2:3:4:5:6:7:8::',
    '::1:2:3:4:5:6:7:8',
    '1::2::3',
    ':::',
    ':1::',
    '1:::2',
    '12345::',
    'g::1',
    '::ffff:192.168.0.1',
    '1:2:3:4:5:6:1.2.3.4',
    '1::1.2.3.4',
    '1::1.2.3.256',
    '1::1.2.3',
    '1.2.3.4',
    '::1.2.3.4.5',
    '1::01.2.3.4',
    'fe80::1%eth0',
    'fe80::1%',
    'fe80::1%e th',
    '',
    ':',
    '1:2:3:4:5:6:7:8%1',
    '::1%zone.1',
    '2001:0db8:0000:0000:0000:ff00:0042:8329',
    'abcd::ef01:2345:6789:abcd:ef12',
  ];
  for (const text of table) {
    it(`"${text}"`, () => {
      expect(isIPv6Literal(text)).toBe(isIPv6(text));
    });
  }
});

describe('the secret and the key path', () => {
  it('keeps the server secret limit equal to the secret store limit', () => {
    expect(MAX_SERVER_SECRET_LENGTH).toBe(MAX_SECRET_VALUE_LENGTH);
  });

  it('accepts an absolute key path on any OS and refuses a relative one', () => {
    const key = (keyPath: string) =>
      cleanServerAuth({ method: 'key', keyPath, hasPassphrase: false });
    expect(key('/home/me/.ssh/id_ed25519').ok).toBe(true);
    expect(key('C:\\Users\\me\\.ssh\\id').ok).toBe(true);
    expect(key('D:/keys/id').ok).toBe(true);
    expect(key('\\\\server\\share\\id').ok).toBe(true);
    expect(key('relative/id').ok).toBe(false);
    expect(key('C:id').ok).toBe(false);
    expect(key('/bad\nname').ok).toBe(false);
    expect(key('/bad\0name').ok).toBe(false);
    expect(key(`/${'a'.repeat(1024)}`).ok).toBe(false);
  });

  it('requires a secret exactly when the method needs one', () => {
    expect(secretKindForAuth({ method: 'password' })).toBe('password');
    expect(secretKindForAuth({ method: 'key', keyPath: '/k', hasPassphrase: true })).toBe(
      'passphrase',
    );
    expect(secretKindForAuth({ method: 'key', keyPath: '/k', hasPassphrase: false })).toBeNull();
    expect(secretKindForAuth({ method: 'agent' })).toBeNull();
  });
});

describe('the sign-in shapes', () => {
  it('accepts exactly the three shapes', () => {
    expect(cleanServerAuth({ method: 'agent' }).ok).toBe(true);
    expect(cleanServerAuth({ method: 'password' }).ok).toBe(true);
    expect(cleanServerAuth({ method: 'agent', extra: 1 }).ok).toBe(false);
    expect(cleanServerAuth({ method: 'password', keyPath: '/k' }).ok).toBe(false);
    expect(cleanServerAuth({ method: 'key', keyPath: '/k' }).ok).toBe(false);
    expect(cleanServerAuth({ method: 'key', keyPath: '/k', hasPassphrase: 'yes' }).ok).toBe(false);
    expect(cleanServerAuth({ method: 'other' }).ok).toBe(false);
    expect(cleanServerAuth(null).ok).toBe(false);
  });
});

describe('parseAddServerRequest', () => {
  it('accepts the exact shapes', () => {
    const parsed = parseAddServerRequest(addBody());
    expect(parsed).toEqual({
      ok: true,
      request: {
        name: 'Build box',
        host: 'build.example.com',
        port: 22,
        user: 'deploy',
        auth: { method: 'password' },
        secret: 'pw',
      },
    });
    const agent = parseAddServerRequest(addBody({ auth: { method: 'agent' }, secret: undefined }));
    expect(agent.ok).toBe(true);
    if (agent.ok) expect('secret' in agent.request).toBe(false);
  });

  it('refuses extra keys, missing keys and wrong types', () => {
    expect(parseAddServerRequest(addBody({ extra: 1 })).ok).toBe(false);
    const noPort = addBody();
    delete noPort['port'];
    expect(parseAddServerRequest(noPort).ok).toBe(false);
    expect(parseAddServerRequest(addBody({ port: '22' })).ok).toBe(false);
    expect(parseAddServerRequest(addBody({ auth: { method: 'agent', x: 1 } })).ok).toBe(false);
    expect(parseAddServerRequest(addBody({ auth: [] })).ok).toBe(false);
    expect(parseAddServerRequest([]).ok).toBe(false);
    expect(parseAddServerRequest(null).ok).toBe(false);
  });

  it('requires the secret exactly when the method needs one', () => {
    const noSecret = parseAddServerRequest(addBody({ secret: undefined }));
    expect(noSecret.ok).toBe(false);
    const unexpected = parseAddServerRequest(addBody({ auth: { method: 'agent' } }));
    expect(unexpected.ok).toBe(false);
    const empty = parseAddServerRequest(addBody({ secret: '' }));
    expect(empty.ok).toBe(false);
    const tooLong = parseAddServerRequest(addBody({ secret: 'x'.repeat(4097) }));
    expect(tooLong.ok).toBe(false);
    const longest = parseAddServerRequest(addBody({ secret: 'x'.repeat(4096) }));
    expect(longest.ok).toBe(true);
  });

  it('never echoes an input value in a reason', () => {
    const secret = 'SECRET-VALUE-XYZ';
    const parsed = parseAddServerRequest(addBody({ host: 'bad host', secret }));
    expect(parsed.ok).toBe(false);
    if (!parsed.ok) expect(parsed.reason).not.toContain(secret);
  });
});

describe('the other guards', () => {
  it('accepts a server id and a trust request in the exact shape', () => {
    expect(parseServerIdRequest({ server: ID })).toEqual({ ok: true, request: { server: ID } });
    expect(parseServerIdRequest({ server: ID.toUpperCase() }).ok).toBe(false);
    expect(parseServerIdRequest({ server: ID, x: 1 }).ok).toBe(false);
    expect(parseTrustRequest({ server: ID, fingerprint: FP }).ok).toBe(true);
    expect(parseTrustRequest({ server: ID, fingerprint: 'SHA256:short' }).ok).toBe(false);
    expect(parseTrustRequest({ server: ID }).ok).toBe(false);
  });

  it('accepts only an empty plain object for key browse', () => {
    expect(parseKeyBrowseRequest({}).ok).toBe(true);
    expect(parseKeyBrowseRequest({ path: '/' }).ok).toBe(false);
    expect(parseKeyBrowseRequest(null).ok).toBe(false);
  });
});

describe('serverFormReason', () => {
  it('returns null for a complete form', () => {
    expect(serverFormReason(form())).toBeNull();
    expect(serverFormReason(form({ method: 'agent', secret: '' }))).toBeNull();
  });

  it('gives the first failing reason in field order', () => {
    expect(serverFormReason(form({ name: '' }))).toMatch(/name must be/);
    expect(serverFormReason(form({ host: 'bad host' }))).toMatch(/host must be/);
    expect(serverFormReason(form({ port: '0' }))).toMatch(/port must be/);
    expect(serverFormReason(form({ port: '65536' }))).toMatch(/port must be/);
    expect(serverFormReason(form({ port: '2x' }))).toMatch(/port must be/);
    expect(serverFormReason(form({ user: 'Root' }))).toMatch(/user name/);
    expect(serverFormReason(form({ method: 'key', keyPath: 'relative' }))).toMatch(/absolute path/);
    expect(serverFormReason(form({ secret: '' }))).toMatch(/needed for this sign-in method/);
    expect(serverFormReason(form({ secret: 'x'.repeat(4097) }))).toMatch(
      /password or key passphrase is not valid/,
    );
  });

  it('needs a passphrase only when the key has one', () => {
    const keyNoPass = form({
      method: 'key',
      keyPath: '/home/me/id',
      hasPassphrase: false,
      secret: '',
    });
    expect(serverFormReason(keyNoPass)).toBeNull();
    const keyPass = { ...keyNoPass, hasPassphrase: true };
    expect(serverFormReason(keyPass)).toMatch(/needed/);
    expect(serverAuthOf(keyPass)).toEqual({
      method: 'key',
      keyPath: '/home/me/id',
      hasPassphrase: true,
    });
  });
});
