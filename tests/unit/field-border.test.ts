import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { tokens } from '../../src/shared/tokens';

// The field border and the contrast of the text pairs of design-notes section 2 (p9-accessibility, G8, AC8). The contrast is worked
// out from the tokens with the WCAG 2.2 formula, so a token change that breaks a pair fails here.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const rendererDir = join(root, 'src', 'renderer');
const c: Record<string, string> = tokens.color;

/** The hex of a colour token, by its design-notes name (`text/muted`). */
function colour(name: string): string {
  const hex = c[name];
  if (hex === undefined) throw new Error(`no colour token ${name}`);
  return hex;
}

function walk(dir: string, out: string[]): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

// ---- WCAG contrast (sRGB hex) ----

function channels(hex: string): [number, number, number] {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16)) as [number, number, number];
}

function relativeLuminance(hex: string): number {
  const [r, g, b] = channels(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

const AA_TEXT = 4.5;
const AA_NON_TEXT = 3;

/** Each text colour of section 2 with a surface the app draws it on. */
const TEXT_PAIRS: Array<[string, string]> = [
  ['text/primary', 'bg/app'],
  ['text/primary', 'bg/surface'],
  ['text/primary', 'bg/raised'],
  ['text/primary', 'bg/chip'],
  ['text/secondary', 'bg/app'],
  ['text/secondary', 'bg/chip'],
  ['text/muted', 'bg/app'],
  ['text/muted', 'bg/surface'],
  ['text/muted', 'bg/raised'],
  ['text/muted', 'bg/chip'],
  ['text/muted', 'bg/rail'],
  ['text/muted', 'accent/soft'],
  ['text/muted', 'accent/active-card'],
  ['text/faint', 'bg/app'],
  ['text/faint', 'bg/surface'],
  ['text/faint', 'bg/raised'],
  ['text/faint', 'bg/chip'],
  ['text/faint', 'bg/rail'],
  ['text/faint', 'accent/soft'],
  ['accent/selected-text', 'accent/selected'],
  ['accent/soft-text', 'accent/soft'],
  ['amber/text', 'amber/chip'],
  ['amber/muted-text', 'amber/panel'],
  ['amber/muted-text', 'amber/inner'],
  ['green/text', 'green/chip'],
  ['red/text', 'red/chip'],
  ['link', 'bg/app'],
  ['link', 'bg/surface'],
  ['link', 'bg/raised'],
  ['link/hover', 'bg/app'],
];

/** The surfaces a field sits on (bg/app, bg/surface and bg/chip in the renderer; bg/raised for safety). */
const FIELD_SURFACES = ['bg/app', 'bg/surface', 'bg/chip', 'bg/raised'];

describe('G8: text contrast on the surfaces of section 2 (AC8)', () => {
  it.each(TEXT_PAIRS)('%s on %s passes 4.5:1', (text, bg) => {
    expect(contrast(colour(text), colour(bg))).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it('does not use faint text on accent/selected (4.15:1) or amber/chip (4.45:1) in any rule', () => {
    const css = walk(rendererDir, [])
      .filter((path) => path.endsWith('.css'))
      .map((path) => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''))
      .join('\n');
    const blocks = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
    const bad = blocks
      .filter(([, , body]) => /color:\s*var\(--text-faint\)/.test(body ?? ''))
      .filter(([, , body]) => /var\(--(accent-selected|amber-chip)\)/.test(body ?? ''))
      .map(([, selector]) => selector?.trim());
    expect(bad).toEqual([]);
  });
});

describe('G8: the field border and the accent ring at 3:1 (AC8)', () => {
  it.each(FIELD_SURFACES)('border/field is at least 3:1 on %s', (bg) => {
    expect(contrast(colour('border/field'), colour(bg))).toBeGreaterThanOrEqual(AA_NON_TEXT);
  });

  it.each(FIELD_SURFACES)('the accent ring is at least 3:1 on %s', (bg) => {
    expect(contrast(colour('accent'), colour(bg))).toBeGreaterThanOrEqual(AA_NON_TEXT);
  });
});

// ---- Every field has the field border ----

/** Input types that are not text fields (a checkbox, a radio and the like are drawn by the browser or by their own rule). */
const NOT_A_FIELD =
  /type=["'](checkbox|radio|hidden|range|file|button|submit|reset|image|color)["']/;

/**
 * Fields whose border is drawn by a wrapper that holds them: the sidebar's search and the message box. The wrapper's rule has
 * border-field, checked below through the wrapper's class.
 */
const DRAWN_BY_WRAPPER: Readonly<Record<string, string>> = {
  'ws-search__input': 'ws-search',
  'message-box__input': 'message-box__composer',
};

/** The end of a JSX opening tag that starts at `start`: the '>' outside any braces or quotes. */
function tagEnd(text: string, start: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let index = start; index < text.length; index += 1) {
    const char = text.charAt(index);
    if (quote !== null) {
      if (char === quote) quote = null;
      continue;
    }
    if (depth === 0 && (char === '"' || char === "'")) quote = char;
    else if (char === '{') depth += 1;
    else if (char === '}') depth -= 1;
    else if (char === '>' && depth === 0) return index;
  }
  return text.length;
}

/** The class words of a tag's attributes: the words of every quoted string (literal or inside a braced expression). */
function classWordsOf(attrs: string): string[] {
  const at = attrs.search(/\bclassName=/);
  if (at === -1) return [];
  const rest = attrs.slice(at);
  const strings = [...rest.matchAll(/'([^']*)'|"([^"]*)"|`([^`]*)`/g)].map(
    (m) => m[1] ?? m[2] ?? m[3] ?? '',
  );
  return strings
    .flatMap((text) => text.replace(/\$\{[^}]*\}/g, ' ').split(/\s+/))
    .filter((word) => /^[a-z][\w-]*$/.test(word));
}

/** The classes whose CSS rule sets the border to border/field. */
function fieldBorderClasses(): Set<string> {
  const css = walk(rendererDir, [])
    .filter((path) => path.endsWith('.css'))
    .map((path) => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''))
    .join('\n');
  const classes = new Set<string>();
  for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!/border(-color)?:[^;]*var\(--border-field\)/.test(body ?? '')) continue;
    for (const [, name] of (selector ?? '').matchAll(/\.([\w-]+)/g)) {
      if (name) classes.add(name);
    }
  }
  return classes;
}

describe('G8: every text field, text area and select has the field border (AC8)', () => {
  const tsxFiles = walk(rendererDir, []).filter((path) => path.endsWith('.tsx'));
  const fieldBorder = fieldBorderClasses();

  it('finds the fields it checks', () => {
    expect(tsxFiles.length).toBeGreaterThan(0);
    expect(fieldBorder.has('add-input')).toBe(true);
  });

  it('gives each field a class that draws border/field, or a wrapper that does', () => {
    const missing: string[] = [];
    for (const file of tsxFiles) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/<(input|textarea|select)(?=[\s>/])/g)) {
        const start = match.index ?? 0;
        const end = tagEnd(text, start);
        const attrs = text.slice(start + match[1].length + 1, end);
        if (NOT_A_FIELD.test(attrs)) continue;
        const words = classWordsOf(attrs);
        const drawn = words.some(
          (word) =>
            fieldBorder.has(word) ||
            (DRAWN_BY_WRAPPER[word] !== undefined && fieldBorder.has(DRAWN_BY_WRAPPER[word])),
        );
        if (!drawn) {
          const line = text.slice(0, start).split('\n').length;
          missing.push(
            `${relative(root, file).replace(/\\/g, '/')}:${line} <${match[1]}> ${words.join(' ')}`,
          );
        }
      }
    }
    expect(missing.join('\n')).toBe('');
  });

  it('gives the field hover the muted text colour, not a stronger border (G8)', () => {
    const css = walk(rendererDir, [])
      .filter((path) => path.endsWith('.css'))
      .map((path) => readFileSync(path, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''))
      .join('\n');
    expect(css).toMatch(/\.add-input:hover:not\(:disabled\):not\(\[aria-disabled='true'\]\)/);
    expect(css).not.toMatch(/border-color:\s*var\(--border-strong\);/);
  });
});
