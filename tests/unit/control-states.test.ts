import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Every control in the renderer reacts to the pointer (p9-states, T7, G1, AC1). The test finds each button, select, text input,
// textarea and label row in src/renderer/**/*.tsx, reads its class names (literal, template, ternary or a helper's strings), and
// checks that the stylesheets give it a hover rule, and a pressed rule for buttons and rows. A rule that can change a disabled
// control fails the test. The exceptions are a short list below, each with its reason.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const rendererDir = join(root, 'src', 'renderer');

/** A control that has no class of its own, with the reason it is allowed to. */
const EXCEPTIONS: Readonly<Record<string, string>> = {
  // The shared Button renders the native button whose classes are its variant and size (Button.css checks those rules).
  'src/renderer/components/Button.tsx <button>':
    'shared Button: its classes are button, button--<variant> and button--<size>, all in Button.css',
};

function walk(dir: string, out: string[]): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

const tsxFiles = walk(rendererDir, []).filter((path) => path.endsWith('.tsx'));
const cssText = walk(rendererDir, [])
  .filter((path) => path.endsWith('.css'))
  .map((path) => readFileSync(path, 'utf8'))
  .join('\n');
const tsxText = new Map(tsxFiles.map((path) => [path, readFileSync(path, 'utf8')]));

/** Every selector that has a pseudo-class, split on commas, from the stylesheets (comments removed). */
function selectorsWith(pseudo: string): string[] {
  const css = cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: string[] = [];
  for (const match of css.matchAll(/([^{}]+)\{/g)) {
    const head = match[1] ?? '';
    if (head.includes('@')) continue;
    for (const selector of head.split(',')) {
      const trimmed = selector.trim();
      if (trimmed.includes(pseudo)) out.push(trimmed);
    }
  }
  return out;
}

const HOVER = selectorsWith(':hover');
const PRESSED = selectorsWith(':active');

/** The closing brace of the block opened at `open`, counting nesting. */
function closeOf(text: string, open: number): number {
  let depth = 0;
  let quote: string | null = null;
  for (let index = open; index < text.length; index += 1) {
    const char = text.charAt(index);
    if (quote !== null) {
      if (char === '\\') index += 1;
      else if (char === quote) quote = null;
      continue;
    }
    if (char === '"' || char === "'" || char === '`') quote = char;
    else if (char === '{') depth += 1;
    else if (char === '}') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return text.length;
}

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

/** The className attribute: its quoted text (literal), or its braced expression without the braces; null when there is none. */
function classValueOf(attrs: string): { literal: boolean; text: string } | null {
  const at = attrs.search(/\bclassName=/);
  if (at === -1) return null;
  const rest = attrs.slice(at + 'className='.length);
  if (rest.startsWith('"')) return { literal: true, text: rest.slice(1, rest.indexOf('"', 1)) };
  if (rest.startsWith('{')) return { literal: false, text: rest.slice(1, closeOf(rest, 0)) };
  return null;
}

/** The string pieces of an expression: quoted and template text, and the bodies of the helpers it calls, in this file. */
function stringsIn(expression: string, fileText: string, depth = 0): string[] {
  const out: string[] = [];
  for (const match of expression.matchAll(/'([^']*)'|"([^"]*)"|`([^`]*)`/g)) {
    const text = match[1] ?? match[2] ?? match[3] ?? '';
    out.push(text.replace(/\$\{[^}]*\}/g, ' '));
  }
  if (depth > 1) return out;
  // Identifiers named in the expression (a helper's call, or a constant): the strings of their bodies in this file count too.
  for (const match of expression.matchAll(/\b([a-zA-Z_]\w*)\b/g)) {
    const name = match[1] ?? '';
    const body = new RegExp(`(function ${name}\\b|const ${name}\\s*=)[\\s\\S]*?(\\n\\}|;\\n)`).exec(
      fileText,
    );
    if (body !== null) out.push(...stringsIn(body[0], fileText, depth + 1));
  }
  return out;
}

/** The class names of a control: every class word its className can produce. */
function classesOf(attrs: string, fileText: string): string[] {
  const value = classValueOf(attrs);
  if (value === null) return [];
  const pieces = value.literal ? [value.text] : stringsIn(value.text, fileText);
  const words = pieces.flatMap((piece) => piece.split(/\s+/));
  // A word that ends in a dash is the start of a class built from a variable (button--${variant}); its rules are checked by name.
  return words.filter((word) => /^[a-z][\w-]*$/.test(word) && !word.endsWith('-'));
}

interface Control {
  file: string;
  tag: string;
  classes: string[];
  /** True for a label row (a label that holds a radio or a checkbox). */
  row: boolean;
  /** True for a list option (li role="option"), a row that is pressed like a button. */
  option: boolean;
  /** True when the control's attributes can disable it. */
  disableable: boolean;
}

/** Every control the test checks, in the renderer's files. */
function controlsOf(): Control[] {
  const out: Control[] = [];
  for (const [file, text] of tsxText) {
    const pattern = /<(button|select|textarea|input|label|li)(?=[\s>/])/g;
    for (const match of text.matchAll(pattern)) {
      const tag = match[1] ?? '';
      const start = match.index ?? 0;
      const end = tagEnd(text, start);
      const attrs = text.slice(start + tag.length + 1, end);
      // A list option (the switcher's rows) is a row too; other list items are not controls.
      if (tag === 'li' && !/role=["']option["']/.test(attrs)) continue;
      if (tag === 'input' && /type=["'](hidden|checkbox|radio)["']/.test(attrs)) continue;
      if (tag === 'label') {
        const closing = text.indexOf('</label>', end);
        const body = closing === -1 ? '' : text.slice(end, closing);
        if (!/type=["'](radio|checkbox)["']/.test(body)) continue;
      }
      out.push({
        file: relative(root, file).replace(/\\/g, '/'),
        tag,
        classes: classesOf(attrs, text),
        row: tag === 'label',
        option: tag === 'li',
        disableable: /\bdisabled=/.test(attrs),
      });
    }
  }
  return out;
}

/** True when some selector gives `cls` the pseudo-class rule. */
function hasRule(list: readonly string[], cls: string): boolean {
  return list.some((selector) => new RegExp(`\\.${cls}(?![\\w-])`).test(selector));
}

describe('every control reacts to the pointer (G1, AC1)', () => {
  const controls = controlsOf();
  // The controls the pointer tests check: every control but the listed exceptions.
  const checked = controls.filter((control) => !(`${control.file} <${control.tag}>` in EXCEPTIONS));

  it('finds the controls it checks', () => {
    expect(controls.length).toBeGreaterThan(50);
  });

  it('gives every control a class', () => {
    const bare = controls.filter((control) => control.classes.length === 0);
    const missing = bare.map((control) => `${control.file} <${control.tag}>`);
    expect(missing.filter((where) => !(where in EXCEPTIONS)).join('\n')).toBe('');
  });

  it('gives every button, select, input, textarea and row a hover rule', () => {
    const missing = checked
      .filter((control) => control.classes.length > 0)
      .filter((control) => !control.classes.some((cls) => hasRule(HOVER, cls)))
      .map((control) => `${control.file} <${control.tag}> ${control.classes.join(' ')}`);
    expect(missing.join('\n')).toBe('');
  });

  it('gives every button and row a pressed rule', () => {
    const missing = checked
      .filter((control) => control.tag === 'button' || control.row || control.option)
      .filter((control) => control.classes.length > 0)
      .filter((control) => !control.classes.some((cls) => hasRule(PRESSED, cls)))
      .map((control) => `${control.file} <${control.tag}> ${control.classes.join(' ')}`);
    expect(missing.join('\n')).toBe('');
  });

  it('keeps the hover and pressed rules of a control that can be disabled off its disabled state', () => {
    // A rule for a control with a disabled attribute must say it is live: :not(:disabled) and :not([aria-disabled='true']).
    const disableable = new Set(
      checked.filter((control) => control.disableable).flatMap((control) => control.classes),
    );
    const risky = [...HOVER, ...PRESSED].filter((selector) => {
      const named = [...disableable].some((cls) =>
        new RegExp(`\\.${cls}(?![\\w-])`).test(selector),
      );
      return named && !/:not\(:disabled\)/.test(selector);
    });
    expect(risky.join('\n')).toBe('');
  });
});

// The overlaps that the single controls file must not create (O1 of revision 2). Each check reads controls.css, so a rule taken out
// of it, or a :not that is dropped, fails the test by name.
describe('the controls file does not override a state (O1)', () => {
  const controlsCss = readFileSync(join(rendererDir, 'styles', 'controls.css'), 'utf8').replace(
    /\/\*[\s\S]*?\*\//g,
    '',
  );

  it('keeps an offline Models button red on hover and darker on press (a)', () => {
    expect(controlsCss).toMatch(/\.models-button:not\(\.models-button--offline\):hover/);
    expect(controlsCss).toMatch(
      /\.models-button--offline:hover:not\(:disabled\):not\(\[aria-disabled='true'\]\) \{\s*background: var\(--red-chip\);/,
    );
    expect(controlsCss).toMatch(
      /\.models-button--offline:active:not\(:disabled\):not\(\[aria-disabled='true'\]\) \{\s*background: color-mix\(in srgb, var\(--red-chip\) 94%, black\);/,
    );
  });

  it('keeps a selected card its selected fill on hover and press (b)', () => {
    for (const cls of ['add-card--selected', 'add-server__card--chosen']) {
      expect(controlsCss).toMatch(
        new RegExp(
          `\\.${cls}:hover[^{]*\\{\\s*background: color-mix\\(in srgb, var\\(--accent-soft\\) 94%, white\\)`,
        ),
      );
      expect(controlsCss).toMatch(
        new RegExp(
          `\\.${cls}:active[^{]*\\{\\s*background: color-mix\\(in srgb, var\\(--accent-soft\\) 94%, black\\)`,
        ),
      );
    }
    // The plain card rules leave the selected card alone.
    expect(controlsCss).toMatch(/\.add-card:not\(\.add-card--selected\)/);
    expect(controlsCss).toMatch(/\.add-server__card:not\(\.add-server__card--chosen\)/);
  });

  it('keeps the selected switcher option its fill on hover and press (R1-1)', () => {
    expect(controlsCss).toMatch(
      /\.ws-switcher__option--active:hover \{\s*background: color-mix\(in srgb, var\(--bg-chip\) 94%, white\);/,
    );
    expect(controlsCss).toMatch(
      /\.ws-switcher__option--active:active \{\s*background: color-mix\(in srgb, var\(--bg-chip\) 94%, black\);/,
    );
  });

  it('gives the open tab its own colours, and the other tab its own (c)', () => {
    expect(controlsCss).toMatch(/\.models__tab:not\(\.models__tab--other\):hover/);
    expect(controlsCss).toMatch(/\.models__tab:not\(\.models__tab--other\):active/);
    expect(controlsCss).not.toMatch(/(^|\n)\.models__tab:hover/);
    expect(controlsCss).not.toMatch(/(^|\n)\.models__tab:active/);
  });

  it('keeps every label row still while its radio or checkbox is disabled, and an unavailable card still (d)', () => {
    const rows = controlsOf()
      .filter((control) => control.row)
      .flatMap((control) => control.classes);
    const pressedOrHovered = selectorsIn(controlsCss, ':hover').concat(
      selectorsIn(controlsCss, ':active'),
    );
    const missing = [...new Set(rows)].flatMap((cls) =>
      pressedOrHovered
        .filter((selector) => new RegExp(`\\.${cls}(?![\\w-])`).test(selector))
        .filter((selector) => !selector.includes(':has(:disabled)'))
        .map((selector) => `.${cls}: ${selector}`),
    );
    expect(missing.join('\n')).toBe('');
    // The unavailable card is not a row that changes.
    for (const selector of pressedOrHovered.filter((s) => /\.add-card(?![\w-])/.test(s))) {
      expect(selector).toMatch(/add-card--unavailable|add-card--selected/);
    }
  });
});

/** The selectors of a stylesheet text that have the given pseudo-class, split on commas. */
function selectorsIn(css: string, pseudo: string): string[] {
  const out: string[] = [];
  for (const match of css.matchAll(/([^{}]+)\{/g)) {
    const head = match[1] ?? '';
    if (head.includes('@')) continue;
    for (const selector of head.split(',')) {
      if (selector.trim().includes(pseudo)) out.push(selector.trim());
    }
  }
  return out;
}
