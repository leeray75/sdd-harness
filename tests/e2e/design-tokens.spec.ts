import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  _electron as electron,
  expect,
  test,
  type ElectronApplication,
  type Page,
} from '@playwright/test';
import { tokens } from '../../src/shared/tokens';

const root = join(__dirname, '..', '..');

// The e2e project has no DOM lib, so browser globals used inside page.evaluate callbacks are
// described here. Each callback casts globalThis to this shape itself.
type ElementLike = { tagName: string; textContent: string | null; focus(): void };
type StyleLike = {
  backgroundColor: string;
  borderRightColor: string;
  borderTopColor: string;
  color: string;
  fontFamily: string;
  margin: string;
  outlineStyle: string;
  outlineWidth: string;
  outlineColor: string;
  outlineOffset: string;
};
type DomLike = {
  document: {
    body: ElementLike;
    activeElement: ElementLike | null;
    fonts: { ready: Promise<unknown>; check(font: string): boolean };
  };
  getComputedStyle(el: ElementLike): StyleLike;
  performance: { getEntriesByType(type: string): Array<{ name: string }> };
};

/**
 * Launches the built app. Only the flags passed in are set, so a developer's shell cannot change them. A `userData`
 * folder (p5-chat-sessions) is the app data the run reads, instead of the developer's own.
 */
async function launch(gallery: boolean, userData?: string): Promise<ElectronApplication> {
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined && key !== 'ELECTRON_RENDERER_URL' && key !== 'HARNESS_GALLERY') {
      env[key] = value;
    }
  }
  if (gallery) {
    env['HARNESS_GALLERY'] = '1';
  }
  if (userData !== undefined) {
    env['HARNESS_USER_DATA'] = userData;
  }
  // A model is set (D52) so the message box is enabled, as in a run with a model. Nothing is sent to this
  // address unless a test sends. The no-model banner is covered by planner-chat.spec.ts.
  env['HARNESS_SPIKE_PRESET'] = 'vllm';
  env['HARNESS_SPIKE_BASE_URL'] = 'http://127.0.0.1:9';
  env['HARNESS_SPIKE_MODEL'] = 'fake';
  return electron.launch({ args: [root], cwd: root, env });
}

/** `#RRGGBB` as the `rgb(r, g, b)` string that getComputedStyle returns. */
function rgbOf(hex: string): string {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  return `rgb(${r}, ${g}, ${b})`;
}

/** Parses `rgb(r, g, b)` back into channels. */
function parseRgb(value: string): [number, number, number] {
  const m = /^rgb\((\d+), (\d+), (\d+)\)$/.exec(value);
  if (!m) {
    throw new Error(`not an rgb() colour: ${value}`);
  }
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

/** WCAG 2.2 contrast ratio of two rgb() colours. */
function contrastOf(a: string, b: string): number {
  const lum = (value: string) => {
    const [r, g, bl] = parseRgb(value).map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const la = lum(a);
  const lb = lum(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** Presses Tab until the focused element's text is `name`. */
async function tabTo(page: Page, name: string): Promise<void> {
  for (let i = 0; i < 40; i += 1) {
    const active = await page.evaluate(() => {
      const d = globalThis as unknown as DomLike;
      return d.document.activeElement?.textContent ?? null;
    });
    if (active === name) {
      return;
    }
    await page.keyboard.press('Tab');
  }
  throw new Error(`could not Tab to "${name}"`);
}

test('shell: body uses bg/app and text/primary in Inter, with no margin', async () => {
  const app = await launch(false);
  try {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await expect(
      page.getByRole('heading', { name: 'Projects', level: 1, exact: true }),
    ).toBeVisible();

    const style = await page.evaluate(() => {
      const d = globalThis as unknown as DomLike;
      const s = d.getComputedStyle(d.document.body);
      return {
        backgroundColor: s.backgroundColor,
        color: s.color,
        fontFamily: s.fontFamily,
        margin: s.margin,
      };
    });

    expect(style.backgroundColor).toBe(rgbOf(tokens.color['bg/app']));
    expect(style.color).toBe(rgbOf(tokens.color['text/primary']));
    expect(contrastOf(style.color, style.backgroundColor)).toBeGreaterThanOrEqual(4.5);
    expect(style.fontFamily.startsWith('Inter')).toBe(true);
    expect(style.margin).toBe('0px');
  } finally {
    await app.close();
  }
});

test('workspace: the sidebar background, its edge and its foot use the tokens (p5-workspace-shell, AC3)', async () => {
  const app = await launch(false);
  try {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('button', { name: 'Workspace', exact: true })
      .click();
    const aside = page.getByRole('complementary', { name: 'Features' });
    await expect(aside).toBeVisible();

    const styles = await page.evaluate(() => {
      const d = globalThis as unknown as DomLike & {
        document: DomLike['document'] & { querySelector(sel: string): ElementLike | null };
      };
      const sidebarEl = d.document.querySelector('aside[aria-label="Features"]');
      const footEl = d.document.querySelector('.ws-foot');
      if (sidebarEl === null || footEl === null) {
        throw new Error('the Workspace sidebar is not in the page');
      }
      const s = d.getComputedStyle(sidebarEl);
      return {
        background: s.backgroundColor,
        borderRight: s.borderRightColor,
        footColor: d.getComputedStyle(footEl).color,
      };
    });

    expect(styles.background).toBe(rgbOf(tokens.color['bg/rail']));
    expect(styles.borderRight).toBe(rgbOf(tokens.color['border/subtle']));
    expect(styles.footColor).toBe(rgbOf(tokens.color['text/muted']));
    expect(contrastOf(styles.footColor, styles.background)).toBeGreaterThanOrEqual(4.5);
  } finally {
    await app.close();
  }
});

test('chat: the bubble, the card, the labels, the avatar, the separator and the message box use the tokens (p5-chat-sessions, AC5)', async () => {
  const base = realpathSync.native(mkdtempSync(join(tmpdir(), 'sdd-e2e-tokens-chat-')));
  const userData = join(base, 'user-data');
  const alpha = join(base, 'alpha');
  mkdirSync(userData, { recursive: true });
  mkdirSync(alpha, { recursive: true });
  const id = '5a3e4b6c-7d8f-4a91-8b1c-2d3e4f5a6b7c';
  const session = '9e7c8f0a-1b2d-4e3f-8a4b-5c6d7e8f9a0b';
  const rules = { roundLimit: 3, modelPolicy: 'defaults', commitFormat: '{ticket}: {summary}' };
  writeFileSync(
    join(userData, 'projects.json'),
    JSON.stringify({
      version: 1,
      projects: [{ id, name: 'Alpha', environment: { kind: 'local' }, root: alpha, rules }],
    }),
  );
  const at = Date.now() - 60_000;
  const lines = [
    JSON.stringify({
      v: 1,
      kind: 'session',
      id: session,
      project: id,
      feature: null,
      title: 'Token chat',
      created: at,
    }),
    JSON.stringify({
      kind: 'message',
      id: '00000000-0000-4000-8000-000000000001',
      role: 'user',
      text: 'a question',
      at,
    }),
    JSON.stringify({
      kind: 'message',
      id: '00000000-0000-4000-8000-000000000002',
      role: 'assistant',
      text: 'an answer',
      at: at + 1000,
    }),
  ];
  mkdirSync(join(userData, 'sessions', id), { recursive: true });
  writeFileSync(join(userData, 'sessions', id, `${session}.jsonl`), `${lines.join('\n')}\n`);

  const app = await launch(false, userData);
  try {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    // AC5 is checked at 1440 by 900, the design's capture size. The default window can be narrower on a CI runner,
    // which would shrink the 800 px column below its cap.
    await app.evaluate(({ BrowserWindow }) => {
      BrowserWindow.getAllWindows()[0]?.setContentSize(1440, 900);
    });
    await expect
      .poll(() => page.evaluate(() => (globalThis as unknown as { innerWidth: number }).innerWidth))
      .toBe(1440);
    await page
      .getByRole('navigation', { name: 'Main' })
      .getByRole('button', { name: 'Workspace', exact: true })
      .click();
    await page
      .getByRole('complementary', { name: 'Features' })
      .locator('.ws-item', { hasText: 'Token chat' })
      .click();
    await expect(page.locator('.chat-msg--assistant', { hasText: 'an answer' })).toBeVisible();

    const read = () =>
      page.evaluate(() => {
        const d = globalThis as unknown as DomLike & {
          document: DomLike['document'] & { querySelector(sel: string): ElementLike | null };
        };
        const pick = (sel: string): ElementLike => {
          const el = d.document.querySelector(sel);
          if (el === null) throw new Error(`the chat is missing ${sel}`);
          return el;
        };
        const style = (sel: string) => d.getComputedStyle(pick(sel));
        const rectOf = (sel: string) =>
          (
            pick(sel) as unknown as { getBoundingClientRect(): { left: number; width: number } }
          ).getBoundingClientRect();
        const column = rectOf('.chat__column');
        // The centre of the scroll box's visible width: a scrollbar that the documents pane above the chat brings in is
        // not part of the chat's width (p6-documents-pane).
        const scroll = pick('.chat__scroll') as unknown as {
          getBoundingClientRect(): { left: number };
          clientLeft: number;
          clientWidth: number;
        };
        const scrollLeft = scroll.getBoundingClientRect().left + scroll.clientLeft;
        return {
          bubbleBg: style('.chat-msg--user .chat-msg__bubble').backgroundColor,
          bubbleText: style('.chat-msg--user .chat-msg__bubble').color,
          userLabel: style('.chat-msg--user .chat-msg__label').color,
          cardBg: style('.chat-msg--assistant .chat-msg__card').backgroundColor,
          cardBorder: style('.chat-msg--assistant .chat-msg__card').borderTopColor,
          cardText: style('.chat-msg--assistant .chat-msg__card').color,
          avatarBg: style('.chat-msg__avatar').backgroundColor,
          separator: style('.chat__separator').color,
          composerBg: style('.message-box__composer').backgroundColor,
          composerBorder: style('.message-box__composer').borderTopColor,
          sendBg: style('.message-box__send').backgroundColor,
          sendText: style('.message-box__send').color,
          columnWidth: column.width,
          columnCentre: column.left + column.width / 2 - (scrollLeft + scroll.clientWidth / 2),
        };
      });

    const before = await read();
    expect(before.bubbleBg).toBe(rgbOf(tokens.color['accent/soft']));
    expect(before.bubbleText).toBe(rgbOf(tokens.color['text/primary']));
    expect(contrastOf(before.bubbleText, before.bubbleBg)).toBeGreaterThanOrEqual(4.5);
    expect(before.userLabel).toBe(rgbOf(tokens.color['text/faint']));
    expect(contrastOf(before.userLabel, rgbOf(tokens.color['bg/app']))).toBeGreaterThanOrEqual(4.5);
    expect(before.cardBg).toBe(rgbOf(tokens.color['bg/surface']));
    expect(before.cardBorder).toBe(rgbOf(tokens.color['border/subtle']));
    expect(before.cardText).toBe(rgbOf(tokens.color['text/primary']));
    expect(contrastOf(before.cardText, before.cardBg)).toBeGreaterThanOrEqual(4.5);
    expect(before.avatarBg).toBe(rgbOf(tokens.color['accent/selected']));
    expect(before.separator).toBe(rgbOf(tokens.color['text/faint']));
    expect(before.composerBg).toBe(rgbOf(tokens.color['bg/surface']));
    // The message box is a field, so its border is border/field (p9-accessibility, G8).
    expect(before.composerBorder).toBe(rgbOf(tokens.color['border/field']));
    // The send button is disabled while the box is empty (accent/selected with faint text).
    expect(before.sendBg).toBe(rgbOf(tokens.color['accent/selected']));

    // Typing enables Send: it takes the accent with the on-accent text.
    await page.getByRole('textbox', { name: 'Message' }).fill('a draft');
    const typed = await read();
    expect(typed.sendBg).toBe(rgbOf(tokens.color.accent));
    expect(typed.sendText).toBe(rgbOf(tokens.color['accent/on']));
    expect(contrastOf(typed.sendText, typed.sendBg)).toBeGreaterThanOrEqual(4.5);

    // The list is the 800 px column, centred in the chat.
    expect(Math.round(before.columnWidth)).toBe(800);
    expect(Math.abs(before.columnCentre)).toBeLessThan(1);
  } finally {
    await app.close();
    rmSync(base, { recursive: true, force: true });
  }
});

test('gallery: every Button variant in both sizes, disabled, and every Chip tone', async () => {
  const app = await launch(true);
  try {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.getByRole('heading', { name: 'Design tokens gallery' })).toBeVisible();

    const variants = ['Primary', 'Gate', 'Secondary', 'Ghost', 'Danger'];
    for (const label of variants) {
      await expect(page.getByRole('button', { name: label, exact: true })).toBeEnabled();
      await expect(page.getByRole('button', { name: `${label} small`, exact: true })).toBeEnabled();
      await expect(
        page.getByRole('button', { name: `${label} disabled`, exact: true }),
      ).toBeDisabled();
    }

    for (const tone of ['Neutral', 'Accent', 'Amber', 'Green', 'Red']) {
      // A Chip without onClick is a span; with onClick it is a real button.
      await expect(page.locator('span.chip', { hasText: tone }).first()).toBeVisible();
      await expect(page.getByRole('button', { name: `${tone} button`, exact: true })).toBeVisible();
    }
  } finally {
    await app.close();
  }
});

test('gallery: Inter and JetBrains Mono are bundled and loaded from the app', async () => {
  const app = await launch(true);
  // Playwright reports each finished request. The listener is attached to each window as
  // soon as Playwright sees it, so requests made while the page loads are recorded too.
  const fontUrls: string[] = [];
  app.on('window', (win: Page) => {
    win.on('requestfinished', (request) => {
      const url = request.url();
      if (request.resourceType() === 'font' || /\.woff2?$/.test(url)) {
        fontUrls.push(url);
      }
    });
  });
  try {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.getByRole('heading', { name: 'Design tokens gallery' })).toBeVisible();

    const checks = await page.evaluate(async () => {
      const d = globalThis as unknown as DomLike;
      await d.document.fonts.ready;
      return {
        inter: d.document.fonts.check('600 14px Inter'),
        mono: d.document.fonts.check('400 13px "JetBrains Mono"'),
      };
    });
    expect(checks).toEqual({ inter: true, mono: true });

    // The built renderer folder. Every font must come from there, not from any other location.
    const rendererDir = `${pathToFileURL(join(root, 'out', 'renderer')).href}/`;
    expect(fontUrls.length).toBeGreaterThan(0);
    expect(fontUrls.every((url) => url.startsWith(rendererDir))).toBe(true);

    const bundledWoff2 = fontUrls.filter((url) => url.endsWith('.woff2'));
    expect(bundledWoff2.some((url) => url.includes('/inter-'))).toBe(true);
    expect(bundledWoff2.some((url) => url.includes('/jetbrains-mono-'))).toBe(true);
  } finally {
    await app.close();
  }
});

test('focus: keyboard focus on a Button and on a button Chip shows a 2px accent outline', async () => {
  const app = await launch(true);
  try {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    await expect(page.getByRole('heading', { name: 'Design tokens gallery' })).toBeVisible();

    const outlineOf = () =>
      page.evaluate(() => {
        const d = globalThis as unknown as DomLike;
        const el = d.document.activeElement;
        if (!el) {
          return null;
        }
        const s = d.getComputedStyle(el);
        return {
          outlineStyle: s.outlineStyle,
          outlineWidth: s.outlineWidth,
          outlineColor: s.outlineColor,
        };
      });

    for (const name of ['Primary', 'Neutral button']) {
      await tabTo(page, name);
      expect(await outlineOf(), name).toEqual({
        outlineStyle: 'solid',
        outlineWidth: '2px',
        outlineColor: rgbOf(tokens.color.accent),
      });
    }
  } finally {
    await app.close();
  }
});

test('hover: hovering a primary button changes its background', async () => {
  const app = await launch(true);
  try {
    const page = await app.firstWindow();
    await page.waitForLoadState('domcontentloaded');
    const primary = page.getByRole('button', { name: 'Primary', exact: true });
    await expect(primary).toBeVisible();

    const background = () =>
      primary.evaluate((el: unknown) => {
        const d = globalThis as unknown as DomLike;
        return d.getComputedStyle(el as ElementLike).backgroundColor;
      });

    const rest = await background();
    expect(rest).toBe(rgbOf(tokens.color.accent));

    await primary.hover();
    await expect.poll(background).not.toBe(rest);
  } finally {
    await app.close();
  }
});
