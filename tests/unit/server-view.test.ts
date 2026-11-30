import { describe, expect, it } from 'vitest';
import {
  addRequestOf,
  BEFORE_PROBE_TEXT,
  CHANGED_TEXT,
  formAfterAdd,
  initialServerForm,
  panelOfProbe,
  removeQuestion,
  secretLabelOf,
  signedInText,
  signInFailedText,
} from '../../src/renderer/projects/add/server-view';
import type { ServerForm } from '../../src/shared/ssh-server-form';

const FP = `SHA256:${'A'.repeat(43)}`;

function form(overrides: Partial<ServerForm> = {}): ServerForm {
  return {
    name: '  Build box  ',
    host: 'build.example.com',
    port: '2222',
    user: 'deploy',
    method: 'password',
    keyPath: '',
    hasPassphrase: false,
    secret: 'pw-123',
    ...overrides,
  };
}

describe('panelOfProbe', () => {
  it('opens the host key panels for their answers, and the result panel for trusted', () => {
    expect(panelOfProbe({ kind: 'fingerprint', fingerprint: FP })).toBe('fingerprint');
    expect(panelOfProbe({ kind: 'changed' })).toBe('changed');
    expect(panelOfProbe({ kind: 'failed', reason: 'x' })).toBe('failed');
    expect(panelOfProbe({ kind: 'trusted' })).toBe('result');
  });
});

describe('the texts', () => {
  it('says the saved server is not trusted until its key is checked', () => {
    expect(BEFORE_PROBE_TEXT).toBe('Saved, not trusted yet. Check its host key to use it.');
  });

  it('names the server in the sign-in and remove texts', () => {
    expect(signedInText('Build box')).toBe('Signed in to Build box');
    expect(signInFailedText('the server refused the sign-in')).toBe(
      'The key is trusted, but sign-in failed: the server refused the sign-in',
    );
    expect(removeQuestion('Build box')).toBe(
      'Remove Build box? Its password or passphrase is deleted too.',
    );
    expect(CHANGED_TEXT).toBe("This server's host key has changed, so it cannot be trusted here");
  });
});

describe('the form', () => {
  it('starts with port 22, the password method and nothing typed', () => {
    expect(initialServerForm()).toEqual({
      name: '',
      host: '',
      port: '22',
      user: '',
      method: 'password',
      keyPath: '',
      hasPassphrase: false,
      secret: '',
    });
  });

  it('labels the secret as a password, or as a key passphrase when the key has one', () => {
    expect(secretLabelOf(form())).toBe('Password');
    expect(secretLabelOf(form({ method: 'key', keyPath: '/k', hasPassphrase: true }))).toBe(
      'Key passphrase',
    );
  });

  it('builds the request with the trimmed name and the numeric port, and the secret only when one is needed', () => {
    expect(addRequestOf(form())).toEqual({
      name: 'Build box',
      host: 'build.example.com',
      port: 2222,
      user: 'deploy',
      auth: { method: 'password' },
      secret: 'pw-123',
    });
    const agent = addRequestOf(form({ method: 'agent', secret: '' }));
    expect(agent).toEqual({
      name: 'Build box',
      host: 'build.example.com',
      port: 2222,
      user: 'deploy',
      auth: { method: 'agent' },
    });
    expect(agent !== null && 'secret' in agent).toBe(false);
    const key = addRequestOf(form({ method: 'key', keyPath: '/home/me/id', secret: '' }));
    expect(key).toMatchObject({
      auth: { method: 'key', keyPath: '/home/me/id', hasPassphrase: false },
    });
    expect(key !== null && 'secret' in key).toBe(false);
  });

  it('drops the secret from the form after the add, and keeps the other fields', () => {
    const after = formAfterAdd(form());
    expect(after.secret).toBe('');
    expect(after).toMatchObject({ name: '  Build box  ', host: 'build.example.com', port: '2222' });
  });

  it('builds no request while the form has a reason it cannot be saved', () => {
    expect(addRequestOf(form({ host: 'bad host' }))).toBeNull();
    expect(addRequestOf(form({ secret: '' }))).toBeNull();
    expect(addRequestOf(form({ port: '0' }))).toBeNull();
  });
});
