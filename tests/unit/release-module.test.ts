import { describe, expect, it } from 'vitest';
import {
  LINUX_STATE,
  MAC_SIGNED,
  MAC_SIGNED_NOTARIZED,
  MAC_UNSIGNED,
  SIGNING_BLOCK_END,
  SIGNING_BLOCK_START,
  WINDOWS_SIGNED,
  WINDOWS_UNSIGNED,
  expectedTag,
  isInstallerName,
  mergeReleaseBody,
  parseSigningRecords,
  releaseNotesLines,
  sha256SumsText,
  signingRecordText,
  signingState,
  signingStates,
  tagMatchesVersion,
  versionFromPackageJson,
} from '../../scripts/release/release';

const names = (...set: string[]): ReadonlySet<string> => new Set(set);
const ALL_MAC = ['CSC_LINK', 'APPLE_API_KEY', 'APPLE_API_KEY_ID', 'APPLE_API_ISSUER'];

describe('signingState: macOS', () => {
  it('is signed and notarized only with the certificate and all three Apple API values', () => {
    expect(signingState('macos', names(...ALL_MAC))).toBe(MAC_SIGNED_NOTARIZED);
  });

  it('is signed, not notarized, with the certificate alone', () => {
    expect(signingState('macos', names('CSC_LINK'))).toBe(MAC_SIGNED);
    expect(signingState('macos', names('CSC_LINK', 'CSC_KEY_PASSWORD'))).toBe(MAC_SIGNED);
  });

  it('is signed, not notarized, when the certificate is set and only some Apple API values are', () => {
    expect(signingState('macos', names('CSC_LINK', 'APPLE_API_KEY'))).toBe(MAC_SIGNED);
    expect(signingState('macos', names('CSC_LINK', 'APPLE_API_KEY', 'APPLE_API_KEY_ID'))).toBe(
      MAC_SIGNED,
    );
    expect(signingState('macos', names('CSC_LINK', 'APPLE_API_KEY_ID', 'APPLE_API_ISSUER'))).toBe(
      MAC_SIGNED,
    );
  });

  it('is unsigned with no certificate, even when every Apple API value is set', () => {
    expect(
      signingState('macos', names('APPLE_API_KEY', 'APPLE_API_KEY_ID', 'APPLE_API_ISSUER')),
    ).toBe(MAC_UNSIGNED);
  });

  it('is unsigned when no secret is set', () => {
    expect(signingState('macos', names())).toBe(MAC_UNSIGNED);
  });
});

describe('signingState: Windows and Linux', () => {
  it('is signed on Windows only with WIN_CSC_LINK', () => {
    expect(signingState('windows', names('WIN_CSC_LINK', 'WIN_CSC_KEY_PASSWORD'))).toBe(
      WINDOWS_SIGNED,
    );
    expect(signingState('windows', names('CSC_LINK', 'APPLE_API_KEY'))).toBe(WINDOWS_UNSIGNED);
    expect(signingState('windows', names())).toBe(WINDOWS_UNSIGNED);
  });

  it('is always unsigned on Linux, whatever is set', () => {
    expect(signingState('linux', names())).toBe(LINUX_STATE);
    expect(signingState('linux', names(...ALL_MAC, 'WIN_CSC_LINK'))).toBe(LINUX_STATE);
  });

  it('gives every OS its state', () => {
    expect(signingStates(names(...ALL_MAC))).toEqual({
      windows: WINDOWS_UNSIGNED,
      macos: MAC_SIGNED_NOTARIZED,
      linux: LINUX_STATE,
    });
  });
});

describe('releaseNotesLines', () => {
  it('states each OS build from its state, with no secret names or values', () => {
    const lines = releaseNotesLines(signingStates(names('CSC_LINK')));
    expect(lines).toContain('- Windows (x64 installer): unsigned');
    expect(lines).toContain('- macOS (Apple silicon and Intel): signed, not notarized');
    expect(lines).toContain('- Linux (x64 AppImage and deb): unsigned, check the SHA-256 sum');
    expect(lines.join('\n')).not.toMatch(/CSC_LINK|APPLE_API|secret/i);
  });
});

describe('mergeReleaseBody', () => {
  const lines = ['## Signing', '', '- Windows (x64 installer): signed'];

  it('writes the block alone when the body is empty', () => {
    expect(mergeReleaseBody('', lines)).toBe(
      `${SIGNING_BLOCK_START}\n## Signing\n\n- Windows (x64 installer): signed\n${SIGNING_BLOCK_END}\n`,
    );
  });

  it('appends the block after the existing text', () => {
    const merged = mergeReleaseBody('Pilot build.\n', lines);
    expect(merged.startsWith('Pilot build.\n\n' + SIGNING_BLOCK_START)).toBe(true);
    expect(merged.endsWith(SIGNING_BLOCK_END + '\n')).toBe(true);
  });

  it('replaces an earlier block and keeps the text around it', () => {
    const first = mergeReleaseBody('Notes.', ['old line']);
    const again = mergeReleaseBody(first + '\nMore.\n', lines);
    expect(again.split(SIGNING_BLOCK_START)).toHaveLength(2);
    expect(again).not.toContain('old line');
    expect(again).toContain('Notes.');
    expect(again).toContain('More.');
    expect(again).toContain('- Windows (x64 installer): signed');
  });
});

describe('tag check', () => {
  it('matches only v plus the package.json version, exactly', () => {
    expect(expectedTag('0.1.0')).toBe('v0.1.0');
    expect(tagMatchesVersion('v0.1.0', '0.1.0')).toBe(true);
  });

  it('does not match a tag with a suffix such as v0.1.0-rc1', () => {
    expect(tagMatchesVersion('v0.1.0-rc1', '0.1.0')).toBe(false);
    expect(tagMatchesVersion('v0.1.0.1', '0.1.0')).toBe(false);
  });

  it('does not match a missing tag, a branch or the bare version', () => {
    expect(tagMatchesVersion('', '0.1.0')).toBe(false);
    expect(tagMatchesVersion('main', '0.1.0')).toBe(false);
    expect(tagMatchesVersion('0.1.0', '0.1.0')).toBe(false);
  });

  it('reads the version from package.json text', () => {
    expect(versionFromPackageJson('{"name":"x","version":"0.1.0"}')).toBe('0.1.0');
    expect(() => versionFromPackageJson('{"name":"x"}')).toThrow(/no version/);
    expect(() => versionFromPackageJson('{"version":""}')).toThrow(/non-empty/);
  });
});

describe('isInstallerName', () => {
  it('accepts the five installer kinds', () => {
    for (const name of [
      'SDD Harness-0.1.0-x64.exe',
      'SDD Harness-0.1.0-arm64.dmg',
      'SDD Harness-0.1.0-x64.zip',
      'SDD Harness-0.1.0-x64.AppImage',
      'sdd-harness_0.1.0_amd64.deb',
    ]) {
      expect(isInstallerName(name)).toBe(true);
    }
  });

  it('rejects blockmaps, update files and the sums file itself', () => {
    expect(isInstallerName('SDD Harness-0.1.0-x64.exe.blockmap')).toBe(false);
    expect(isInstallerName('latest.yml')).toBe(false);
    expect(isInstallerName('SHA256SUMS.txt')).toBe(false);
  });
});

describe('sha256SumsText', () => {
  const a = 'a'.repeat(64);
  const b = 'b'.repeat(64);

  it('writes one sha256sum line per file, sorted by file name', () => {
    const text = sha256SumsText([
      { name: 'SDD Harness-0.1.0-x64.exe', sha256: b },
      { name: 'SDD Harness-0.1.0-arm64.dmg', sha256: a },
    ]);
    expect(text).toBe(`${a}  SDD Harness-0.1.0-arm64.dmg\n${b}  SDD Harness-0.1.0-x64.exe\n`);
  });

  it('gives an empty text for no files', () => {
    expect(sha256SumsText([])).toBe('');
  });

  it('refuses a digest that is not 64 lower-case hex characters', () => {
    expect(() => sha256SumsText([{ name: 'a.deb', sha256: 'ABC' }])).toThrow(/SHA-256/);
    expect(() => sha256SumsText([{ name: 'a.deb', sha256: 'A'.repeat(64) }])).toThrow(/SHA-256/);
  });

  it('refuses a name with a path separator or a line break, and a duplicate name', () => {
    expect(() => sha256SumsText([{ name: 'dir/a.deb', sha256: a }])).toThrow(/plain file name/);
    expect(() => sha256SumsText([{ name: 'a\nb.deb', sha256: a }])).toThrow(/plain file name/);
    expect(() =>
      sha256SumsText([
        { name: 'a.deb', sha256: a },
        { name: 'a.deb', sha256: b },
      ]),
    ).toThrow(/duplicate/);
  });
});

describe('signing records', () => {
  it('round-trips one record per OS', () => {
    const texts = [
      signingRecordText('windows', WINDOWS_UNSIGNED),
      signingRecordText('macos', MAC_UNSIGNED),
      signingRecordText('linux', LINUX_STATE),
    ];
    expect(parseSigningRecords(texts)).toEqual({
      windows: WINDOWS_UNSIGNED,
      macos: MAC_UNSIGNED,
      linux: LINUX_STATE,
    });
  });

  it('refuses a missing OS and a repeated OS', () => {
    expect(() => parseSigningRecords([signingRecordText('linux', LINUX_STATE)])).toThrow(
      /no signing record/,
    );
    const twice = [
      signingRecordText('windows', WINDOWS_UNSIGNED),
      signingRecordText('windows', WINDOWS_SIGNED),
      signingRecordText('macos', MAC_UNSIGNED),
      signingRecordText('linux', LINUX_STATE),
    ];
    expect(() => parseSigningRecords(twice)).toThrow(/two signing records/);
  });

  it('refuses an unknown OS', () => {
    expect(() => parseSigningRecords([signingRecordText('plan9' as 'linux', LINUX_STATE)])).toThrow(
      /unknown OS/,
    );
  });
});
