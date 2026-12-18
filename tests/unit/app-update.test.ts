import { describe, expect, it } from 'vitest';
import {
  availableText,
  barOf,
  CHECK_INTERVAL_MS,
  checkResultText,
  ERROR_TEXT,
  FIRST_CHECK_DELAY_MS,
  installModeOf,
  isStrictSemver,
  NOTES_MAX_CHARS,
  NO_NOTES_TEXT,
  notesToText,
  offeredVersionOf,
  readyText,
  releasePageUrl,
  UNPACKAGED_TEXT,
  upToDateText,
  type UpdateSnapshot,
} from '../../src/shared/app-update';

const snapshot = (over: Partial<UpdateSnapshot> = {}): UpdateSnapshot => ({
  state: { kind: 'idle' },
  mode: 'notify',
  currentVersion: '0.1.0',
  unpackaged: false,
  autoCheck: true,
  lastCheckedAt: null,
  ...over,
});

describe('install mode (AC2)', () => {
  it('is in-place on Windows, on an AppImage, and on a signed macOS build', () => {
    expect(installModeOf({ platform: 'win32', appImage: false, signed: null })).toBe('in-place');
    expect(installModeOf({ platform: 'linux', appImage: true, signed: null })).toBe('in-place');
    expect(installModeOf({ platform: 'darwin', appImage: false, signed: true })).toBe('in-place');
  });

  it('is notify on unsigned macOS, a deb or any other Linux install, and unknown signing', () => {
    expect(installModeOf({ platform: 'darwin', appImage: false, signed: false })).toBe('notify');
    expect(installModeOf({ platform: 'darwin', appImage: false, signed: null })).toBe('notify');
    expect(installModeOf({ platform: 'linux', appImage: false, signed: null })).toBe('notify');
    expect(installModeOf({ platform: 'freebsd', appImage: false, signed: true })).toBe('notify');
  });
});

describe('fixed texts (AC2)', () => {
  it('reads exactly as the spec gives them', () => {
    expect(readyText('0.2.0')).toBe('Version 0.2.0 is ready. Restart to update.');
    expect(availableText('0.2.0')).toBe('Version 0.2.0 is available.');
    expect(upToDateText('0.1.0')).toBe('SDD Harness is up to date (0.1.0).');
    expect(ERROR_TEXT).toBe("Couldn't check for updates.");
    expect(UNPACKAGED_TEXT).toBe('Updates are checked in installed builds only.');
  });
});

describe('notes to plain text (AC2)', () => {
  it('strips tags and turns block ends into line breaks', () => {
    expect(notesToText('<h2>Fixes</h2><p>First <b>bold</b> line.</p><p>Second.</p>')).toBe(
      'Fixes\nFirst bold line.\nSecond.',
    );
    expect(notesToText('one<br>two<br/>three')).toBe('one\ntwo\nthree');
    expect(notesToText('<ul><li>alpha</li><li>beta</li></ul>')).toBe('- alpha\n- beta');
  });

  it('decodes entities after the tags are gone, so decoded markup stays text', () => {
    expect(notesToText('Tom &amp; Jerry &lt;3 &quot;hi&quot; &#39;x&#39; &#x41;&nbsp;B')).toBe(
      'Tom & Jerry <3 "hi" \'x\' A B',
    );
    expect(notesToText('&lt;script&gt;alert(1)&lt;/script&gt;')).toBe('<script>alert(1)</script>');
    expect(notesToText('kept &unknown; and &#xD800;')).toBe('kept &unknown; and &#xD800;');
  });

  it('drops script and style blocks with their text', () => {
    expect(notesToText('a<script>steal()</script>b<style>p{}</style>c')).toBe('abc');
  });

  it('caps the text at 20,000 characters', () => {
    const long = `<p>${'x'.repeat(NOTES_MAX_CHARS + 500)}</p>`;
    const text = notesToText(long);
    expect(text.length).toBe(NOTES_MAX_CHARS);
    expect(NOTES_MAX_CHARS).toBe(20_000);
  });

  it('gives "No release notes." for a missing, non-string or empty value', () => {
    expect(notesToText(undefined)).toBe(NO_NOTES_TEXT);
    expect(notesToText(null)).toBe(NO_NOTES_TEXT);
    expect(notesToText(42)).toBe(NO_NOTES_TEXT);
    expect(notesToText(['a', 'b'])).toBe(NO_NOTES_TEXT);
    expect(notesToText('   <p> </p> ')).toBe(NO_NOTES_TEXT);
    expect(NO_NOTES_TEXT).toBe('No release notes.');
  });
});

describe('release page URL (AC2)', () => {
  it('builds the tag URL only for a strict semver version', () => {
    expect(releasePageUrl('0.2.0')).toBe(
      'https://github.com/leeray75/sdd-harness/releases/tag/v0.2.0',
    );
    expect(releasePageUrl('1.0.0-rc.1')).toBe(
      'https://github.com/leeray75/sdd-harness/releases/tag/v1.0.0-rc.1',
    );
  });

  it('gives no URL for anything that is not strict semver', () => {
    for (const bad of [
      'v0.2.0',
      '0.2',
      '01.2.0',
      '1.2.3+build',
      '1.2.3/../../x',
      '1.2.3?x=1',
      '1.2.3 ',
      '',
      undefined,
      null,
      3,
    ]) {
      expect(releasePageUrl(bad), String(bad)).toBeNull();
    }
    expect(isStrictSemver('1.2.3')).toBe(true);
  });
});

describe('the bar and the status line (AC6, AC7)', () => {
  it('offers a ready or available version and hides the bar for a dismissed one', () => {
    const ready = snapshot({
      state: { kind: 'ready', version: '0.2.0', notes: 'n' },
      mode: 'in-place',
    });
    expect(barOf(ready, null)).toEqual({
      kind: 'ready',
      version: '0.2.0',
      text: 'Version 0.2.0 is ready. Restart to update.',
    });
    expect(barOf(ready, '0.2.0')).toBeNull();
    expect(barOf(ready, '0.1.9')?.kind).toBe('ready');

    const available = snapshot({ state: { kind: 'available', version: '0.3.0', notes: 'n' } });
    expect(barOf(available, null)?.text).toBe('Version 0.3.0 is available.');
    expect(barOf(available, '0.3.0')).toBeNull();
  });

  it('shows no bar in the other states', () => {
    expect(barOf(snapshot(), null)).toBeNull();
    expect(barOf(snapshot({ state: { kind: 'checking' } }), null)).toBeNull();
    expect(
      barOf(snapshot({ state: { kind: 'downloading', version: '0.2.0', percent: 40 } }), null),
    ).toBeNull();
    expect(offeredVersionOf({ kind: 'error' })).toBeNull();
    expect(offeredVersionOf({ kind: 'ready', version: '0.2.0', notes: '' })).toBe('0.2.0');
  });

  it('gives the status line text for each finished check', () => {
    expect(checkResultText(snapshot({ state: { kind: 'none' } }))).toBe(
      'SDD Harness is up to date (0.1.0).',
    );
    expect(checkResultText(snapshot({ state: { kind: 'error' } }))).toBe(
      "Couldn't check for updates.",
    );
    expect(
      checkResultText(snapshot({ state: { kind: 'available', version: '0.2.0', notes: '' } })),
    ).toBe('Version 0.2.0 is available.');
    expect(checkResultText(snapshot({ state: { kind: 'checking' } }))).toBeNull();
    expect(checkResultText(snapshot({ unpackaged: true }))).toBe(UNPACKAGED_TEXT);
  });
});

describe('timing (AC2)', () => {
  it('checks 10 seconds after start and then every 6 hours', () => {
    expect(FIRST_CHECK_DELAY_MS).toBe(10_000);
    expect(CHECK_INTERVAL_MS).toBe(6 * 60 * 60 * 1000);
  });
});
