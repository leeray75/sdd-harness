import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// AC7 (p9-accessibility, G7): every endless animation in src/renderer stops under prefers-reduced-motion. An animation with
// `infinite` passes when its rule sits inside a `prefers-reduced-motion: no-preference` query, or when a
// `prefers-reduced-motion: reduce` query sets `animation: none` on each of its classes in the same file.

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const rendererDir = join(root, 'src', 'renderer');

function walk(dir: string, out: string[]): string[] {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else out.push(path);
  }
  return out;
}

/** The index of the '}' that closes the '{' at `open`, counting nesting. */
function closeOf(css: string, open: number): number {
  let depth = 0;
  for (let index = open; index < css.length; index += 1) {
    if (css[index] === '{') depth += 1;
    else if (css[index] === '}') {
      depth -= 1;
      if (depth === 0) return index;
    }
  }
  return css.length;
}

/** The text of every block that starts with the given media query, as [start, end) ranges. */
function mediaRanges(css: string, query: string): Array<[number, number]> {
  const ranges: Array<[number, number]> = [];
  const pattern = new RegExp(`@media\\s*${query.replace(/[()]/g, '\\$&')}\\s*\\{`, 'g');
  // `query` is the literal text of the condition, such as "(prefers-reduced-motion: reduce)".
  for (const match of css.matchAll(pattern)) {
    const open = (match.index ?? 0) + match[0].length - 1;
    ranges.push([open, closeOf(css, open)]);
  }
  return ranges;
}

function insideAny(index: number, ranges: Array<[number, number]>): boolean {
  return ranges.some(([start, end]) => index > start && index < end);
}

interface Endless {
  file: string;
  selector: string;
  /** True when the rule sits inside a no-preference query, so reduced motion never runs it. */
  gated: boolean;
}

/** Every rule of a stylesheet whose animation is endless. */
function endlessRules(): Endless[] {
  const found: Endless[] = [];
  for (const file of walk(rendererDir, []).filter((path) => path.endsWith('.css'))) {
    const css = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, (comment) =>
      ' '.repeat(comment.length),
    );
    const gate = mediaRanges(css, '(prefers-reduced-motion: no-preference)');
    for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const body = match[2] ?? '';
      if (!/animation(-iteration-count)?:[^;]*\binfinite\b/.test(body)) continue;
      // A block that is a keyframe step (from, to, 50%) is not a rule of its own; the rule that uses it is found by its class.
      const selector = (match[1] ?? '').trim();
      if (/^(from|to|\d+(\.\d+)?%)(\s*,\s*(from|to|\d+(\.\d+)?%))*$/.test(selector)) continue;
      found.push({
        file: relative(root, file).replace(/\\/g, '/'),
        selector,
        gated: insideAny(match.index ?? 0, gate),
      });
    }
  }
  return found;
}

/** The classes that a reduced-motion query stops: the selectors of its rules that set `animation: none`, in one file. */
function stoppedClasses(file: string): Set<string> {
  const css = readFileSync(join(root, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, (comment) =>
    ' '.repeat(comment.length),
  );
  const stopped = new Set<string>();
  for (const [open, end] of mediaRanges(css, '(prefers-reduced-motion: reduce)')) {
    const inside = css.slice(open + 1, end);
    for (const match of inside.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      if (!/animation:\s*none\b/.test(match[2] ?? '')) continue;
      for (const [, name] of (match[1] ?? '').matchAll(/\.([\w-]+)/g)) {
        if (name) stopped.add(name);
      }
    }
  }
  return stopped;
}

const ENDLESS = endlessRules();

describe('G7: every endless animation stops under reduced motion (AC7)', () => {
  it('finds the endless animations it checks', () => {
    expect(ENDLESS.length).toBeGreaterThan(0);
    expect(ENDLESS.some((rule) => rule.selector.includes('progress-steps__spinner'))).toBe(true);
  });

  it.each(
    ENDLESS.filter((rule) => !rule.gated).map(
      (rule) => [`${rule.file} ${rule.selector}`, rule] as const,
    ),
  )('%s is stopped by a reduced-motion rule', (_name, rule) => {
    const classes = [...rule.selector.matchAll(/\.([\w-]+)/g)].map((m) => m[1] ?? '');
    const stopped = stoppedClasses(rule.file);
    const missing = classes.filter((cls) => !stopped.has(cls));
    expect(missing).toEqual([]);
  });
});
