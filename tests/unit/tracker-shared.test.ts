// The GitHub Issues tracker's shared contract (p5-tracker-read, D54): src/shared/tracker.ts. It tests the
// repository, origin and ticket id parsers, the fixed texts and the limits. Pure: no network, no file.

import { describe, expect, it } from 'vitest';
import {
  MAX_BODY_CHARS,
  MAX_ISSUES,
  MAX_TOKEN_LENGTH,
  REQUEST_TIMEOUT_MS,
  TRACKER_TEXTS,
  parseRepo,
  parseTicketId,
  repoFromOrigin,
} from '../../src/shared/tracker';

describe('parseRepo', () => {
  it('reads owner/name after trimming', () => {
    expect(parseRepo('acme/widgets')).toEqual({ owner: 'acme', name: 'widgets' });
    expect(parseRepo('  acme/my.repo_v2-x  ')).toEqual({ owner: 'acme', name: 'my.repo_v2-x' });
  });

  it('accepts the length limits of each part', () => {
    const owner = 'a'.repeat(39);
    const name = 'b'.repeat(100);
    expect(parseRepo(`${owner}/${name}`)).toEqual({ owner, name });
    expect(parseRepo(`${'a'.repeat(40)}/x`)).toBeNull();
    expect(parseRepo(`x/${'b'.repeat(101)}`)).toBeNull();
  });

  it('refuses empty parts, dot names and extra slashes', () => {
    for (const text of ['', '/', 'acme/', '/widgets', 'acme', 'a/b/c', 'acme/.', 'acme/..']) {
      expect(parseRepo(text)).toBeNull();
    }
  });

  it("refuses characters outside each part's rule, and a non-string", () => {
    for (const text of [
      'ac me/widgets',
      'acme/wid gets',
      'ac_me/widgets',
      'acme/wid#gets',
      'acme/a?b',
    ]) {
      expect(parseRepo(text)).toBeNull();
    }
    expect(parseRepo(42 as unknown as string)).toBeNull();
  });
});

describe('repoFromOrigin', () => {
  it('reads a github.com origin in https form, with or without .git', () => {
    expect(repoFromOrigin('https://github.com/acme/widgets')).toEqual({
      owner: 'acme',
      name: 'widgets',
    });
    expect(repoFromOrigin('https://github.com/acme/widgets.git')).toEqual({
      owner: 'acme',
      name: 'widgets',
    });
    expect(repoFromOrigin('https://GitHub.com/acme/widgets')).toEqual({
      owner: 'acme',
      name: 'widgets',
    });
  });

  it('reads the ssh forms with the git user', () => {
    expect(repoFromOrigin('git@github.com:acme/widgets.git')).toEqual({
      owner: 'acme',
      name: 'widgets',
    });
    expect(repoFromOrigin('ssh://git@github.com/acme/widgets')).toEqual({
      owner: 'acme',
      name: 'widgets',
    });
  });

  it('refuses any other host, scheme or shape', () => {
    const others = [
      'https://gitlab.com/acme/widgets',
      'https://github.com.evil.example/acme/widgets',
      'https://github.com:8443/acme/widgets',
      'http://github.com/acme/widgets',
      'git@gitlab.com:acme/widgets.git',
      'ssh://git@github.com:22/acme/widgets',
      'https://github.com/acme',
      'https://github.com/acme/widgets/tree/main',
      'https://github.com/acme/widgets?tab=issues',
      '/local/path/to/repo',
      'file:///repo',
      '',
    ];
    for (const url of others) {
      expect(repoFromOrigin(url)).toBeNull();
    }
  });

  it('never returns user information or a token from the URL', () => {
    expect(repoFromOrigin('https://ghp_secretToken123@github.com/acme/widgets')).toBeNull();
    expect(repoFromOrigin('https://user:pass@github.com/acme/widgets')).toBeNull();
    expect(repoFromOrigin('ssh://ghp_secretToken123@github.com/acme/widgets')).toBeNull();
  });
});

describe('parseTicketId', () => {
  it('reads 123 and #123 after trimming', () => {
    expect(parseTicketId('123')).toBe(123);
    expect(parseTicketId('#7')).toBe(7);
    expect(parseTicketId('  #42 ')).toBe(42);
  });

  it('accepts the largest id below 2^31', () => {
    expect(parseTicketId('2147483647')).toBe(2147483647);
    expect(parseTicketId('2147483648')).toBeNull();
  });

  it('refuses zero, leading zeros, signs, words and other shapes', () => {
    for (const text of [
      '0',
      '#0',
      '007',
      '#007',
      '-3',
      '+3',
      '12a',
      'ABC-12',
      '#',
      '',
      '1 2',
      '1.5',
      'owner/repo#1',
    ]) {
      expect(parseTicketId(text)).toBeNull();
    }
    expect(parseTicketId(7 as unknown as string)).toBeNull();
  });
});

describe('tracker texts and limits', () => {
  it('has the fourteen fixed texts, none with a token-like or URL text', () => {
    expect(Object.keys(TRACKER_TEXTS)).toHaveLength(14);
    for (const text of Object.values(TRACKER_TEXTS)) {
      expect(text.length).toBeGreaterThan(0);
      expect(text).not.toMatch(/https?:\/\//);
      expect(text).not.toMatch(/Bearer|authorization|ghp_|github_pat_|x-api-key/i);
    }
  });

  it('keeps the design limits', () => {
    expect(MAX_ISSUES).toBe(50);
    expect(MAX_BODY_CHARS).toBe(20000);
    expect(MAX_TOKEN_LENGTH).toBe(255);
    expect(REQUEST_TIMEOUT_MS).toBe(15000);
  });
});
