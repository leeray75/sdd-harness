// The Markdown subset of the documents pane (p6-documents-pane, D57, Design §2). It turns a document's text into blocks
// and inline runs, which the renderer draws as React elements. It never emits HTML: raw HTML, scripts, links, autolinks
// and images are text here, so the pane has no navigation and no remote load by construction. Pure: it imports nothing,
// and no Node, Electron or DOM API. The parser never throws, and it is linear in the input (the bounds below keep the
// nesting and the link scans constant per character).

/** Plain text, kept as written (escapes already taken out). */
export interface MdText {
  kind: 'text';
  text: string;
}

/** Bold: `**text**` or `__text__`. */
export interface MdStrong {
  kind: 'strong';
  children: MdInline[];
}

/** Italic: `*text*` or `_text_`. */
export interface MdEm {
  kind: 'em';
  children: MdInline[];
}

/** A code span, its backticks taken off. */
export interface MdCode {
  kind: 'code';
  text: string;
}

export type MdInline = MdText | MdStrong | MdEm | MdCode;

interface BlockSpan {
  /** The zero-based index of the first source line the block covers. */
  startLine: number;
  /** The zero-based index of the last source line the block covers. */
  endLine: number;
}

export interface MdHeading extends BlockSpan {
  kind: 'heading';
  level: 1 | 2 | 3 | 4 | 5 | 6;
  content: MdInline[];
}

export interface MdParagraph extends BlockSpan {
  kind: 'paragraph';
  content: MdInline[];
}

/** One list item: its nesting level (1 to 4) and its task box, if it has one. */
export interface MdListItem extends BlockSpan {
  level: 1 | 2 | 3 | 4;
  checkbox: 'open' | 'done' | null;
  content: MdInline[];
}

export interface MdList extends BlockSpan {
  kind: 'list';
  ordered: boolean;
  items: MdListItem[];
}

/** A fenced code block, or an unclosed one that runs to the end of the text. */
export interface MdCodeBlock extends BlockSpan {
  kind: 'code';
  text: string;
}

/** The YAML front matter at the very start of the text. It is shown as a code block. */
export interface MdFrontmatter extends BlockSpan {
  kind: 'frontmatter';
  text: string;
}

export interface MdTable extends BlockSpan {
  kind: 'table';
  /** The header row's cells. */
  header: MdInline[][];
  /** The body rows, each cut or padded to the header's cell count. */
  rows: MdInline[][][];
}

export interface MdRule extends BlockSpan {
  kind: 'rule';
}

/** A quote: its lines, parsed as paragraphs. */
export interface MdQuote extends BlockSpan {
  kind: 'quote';
  blocks: MdParagraph[];
}

export type MdBlock =
  MdHeading | MdParagraph | MdList | MdCodeBlock | MdFrontmatter | MdTable | MdRule | MdQuote;

/** The deepest nesting of emphasis kept. Deeper openers are plain text, which keeps the parse linear. */
const MAX_NEST = 64;

/** The most characters of a link's label and of its target that are scanned. */
const LINK = /\[([^\]\n]{0,500})\]\(([^)\n]{0,2000})\)/y;
const IMAGE = /!\[([^\]\n]{0,500})\]\(([^)\n]{0,2000})\)/y;

/** An ASCII punctuation character, the ones a backslash escapes. */
const ASCII_PUNCT = /^[!-/:-@[-`{-~]$/;

/** A fence opener: three or more backticks or tildes, indented up to three spaces. */
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
/** A thematic break: three or more of one of `-`, `*` or `_`. */
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
/** A table's delimiter row: cells of dashes, with optional colons, separated by pipes. */
const DELIMITER = /^[ \t]*\|?[ \t]*:?-+:?[ \t]*(\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
/** A list item: its indent, its marker (`-`, `*`, `+` or `1.`) and its text. */
const ITEM = /^([ \t]*)([-*+]|\d+\.)[ \t]+(.*)$/;
/** A task box at the start of an item's text. */
const CHECK = /^\[( |x|X)\](?:[ \t]+|$)(.*)$/;
const QUOTE = /^ {0,3}>/;
const HEADING = /^(#{1,6}) (.*)$/;

/** The fence on a line, or null when it does not open one (a backtick fence's info word has no backtick). */
function fenceOf(line: string): { char: string; length: number } | null {
  const match = FENCE.exec(line);
  if (match === null) return null;
  const fence = match[1] ?? '';
  if (fence.startsWith('`') && (match[2] ?? '').includes('`')) return null;
  return { char: fence.charAt(0), length: fence.length };
}

/** True when a line starts a block, so a paragraph ends before it. */
function startsBlock(line: string): boolean {
  return (
    fenceOf(line) !== null ||
    /^#{1,6} /.test(line) ||
    RULE.test(line) ||
    QUOTE.test(line) ||
    ITEM.test(line)
  );
}

/** The indent of a list item in columns: a tab counts as two, and the level is one more per two columns. */
function levelOf(indent: string): 1 | 2 | 3 | 4 {
  let columns = 0;
  for (const char of indent) columns += char === '\t' ? 2 : 1;
  return Math.min(4, Math.floor(columns / 2) + 1) as 1 | 2 | 3 | 4;
}

/** The lowest index in a sorted list whose value is at least `value`. */
function lowerBound(values: readonly number[], value: number): number {
  let low = 0;
  let high = values.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((values[middle] ?? 0) < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

/** The start of every backtick run of the text, by its length, with escapes taken out as the inline scan takes them. */
function backtickStarts(source: string): Map<number, number[]> {
  const starts = new Map<number, number[]>();
  let pos = 0;
  while (pos < source.length) {
    const char = source.charAt(pos);
    if (char === '\\' && ASCII_PUNCT.test(source.charAt(pos + 1))) {
      pos += 2;
    } else if (char === '`') {
      let end = pos;
      while (source.charAt(end) === '`') end += 1;
      const list = starts.get(end - pos) ?? [];
      list.push(pos);
      starts.set(end - pos, list);
      pos = end;
    } else {
      pos += 1;
    }
  }
  return starts;
}

/** True for a letter or a digit. */
function isWord(char: string): boolean {
  return char !== '' && /[\p{L}\p{N}]/u.test(char);
}

/** True for whitespace, and for the text's two ends. */
function isSpace(char: string): boolean {
  return char === '' || /\s/.test(char);
}

/** Appends text to a list of inline runs, merging it into a text run at the end. */
function pushText(target: MdInline[], text: string): void {
  if (text === '') return;
  const last = target[target.length - 1];
  if (last !== undefined && last.kind === 'text') last.text += text;
  else target.push({ kind: 'text', text });
}

/**
 * The inline runs of one text. Escapes, code spans (matched by their count of backticks), `**` and `__` for bold, `*`
 * and `_` for italic (a run closes only one of the same length and kind, and only the innermost open one), links and
 * images (their text only). Anything else is literal text.
 */
export function parseInline(source: string): MdInline[] {
  const starts = backtickStarts(source);
  const root: MdInline[] = [];
  // The open emphasis runs, innermost last. Each keeps its delimiter, its length and the children so far.
  const frames: { char: string; count: number; children: MdInline[] }[] = [];
  const current = (): MdInline[] => {
    const top = frames[frames.length - 1];
    return top === undefined ? root : top.children;
  };
  let pos = 0;
  while (pos < source.length) {
    const char = source.charAt(pos);

    if (char === '\\') {
      const next = source.charAt(pos + 1);
      if (ASCII_PUNCT.test(next)) {
        pushText(current(), next);
        pos += 2;
      } else {
        pushText(current(), '\\');
        pos += 1;
      }
      continue;
    }

    if (char === '`') {
      let end = pos;
      while (source.charAt(end) === '`') end += 1;
      const count = end - pos;
      const list = starts.get(count) ?? [];
      const at = lowerBound(list, end);
      const closing = list[at];
      if (closing !== undefined) {
        current().push({ kind: 'code', text: source.slice(end, closing) });
        pos = closing + count;
      } else {
        pushText(current(), source.slice(pos, end));
        pos = end;
      }
      continue;
    }

    if (char === '*' || char === '_') {
      let end = pos;
      while (source.charAt(end) === char) end += 1;
      const count = end - pos;
      const before = source.charAt(pos - 1);
      const after = source.charAt(end);
      const canOpen = !isSpace(after) && (char === '*' || !isWord(before));
      const canClose = !isSpace(before) && (char === '*' || !isWord(after));
      const top = frames[frames.length - 1];
      if (canClose && count <= 2 && top !== undefined && top.char === char && top.count === count) {
        frames.pop();
        current().push(
          count === 2
            ? { kind: 'strong', children: top.children }
            : { kind: 'em', children: top.children },
        );
      } else if (canOpen && count <= 2 && frames.length < MAX_NEST) {
        frames.push({ char, count, children: [] });
      } else {
        pushText(current(), source.slice(pos, end));
      }
      pos = end;
      continue;
    }

    if (char === '[' || (char === '!' && source.charAt(pos + 1) === '[')) {
      const image = char === '!';
      const pattern = image ? IMAGE : LINK;
      pattern.lastIndex = pos;
      const match = pattern.exec(source);
      if (match !== null) {
        const label = match[1] ?? '';
        const target = match[2] ?? '';
        pushText(current(), image ? label : `${label} (${target})`);
        pos += match[0].length;
        continue;
      }
    }

    pushText(current(), char);
    pos += 1;
  }

  // Openers that never closed are plain text: each one's delimiter, then its children.
  for (let frame = frames.pop(); frame !== undefined; frame = frames.pop()) {
    const target = current();
    pushText(target, frame.char.repeat(frame.count));
    for (const child of frame.children) {
      if (child.kind === 'text') pushText(target, child.text);
      else target.push(child);
    }
  }
  return root;
}

/** The cells of a table row: split on the pipes that are not escaped, with the outer pipes taken off. */
function splitCells(line: string): string[] {
  let text = line.trim();
  if (text.startsWith('|')) text = text.slice(1);
  if (text.endsWith('|') && !text.endsWith('\\|')) text = text.slice(0, -1);
  const cells: string[] = [];
  let cell = '';
  for (let index = 0; index < text.length; index += 1) {
    const char = text.charAt(index);
    if (char === '\\' && index + 1 < text.length) {
      cell += char + text.charAt(index + 1);
      index += 1;
    } else if (char === '|') {
      cells.push(cell.trim());
      cell = '';
    } else {
      cell += char;
    }
  }
  cells.push(cell.trim());
  return cells;
}

/** The inline cells of a row, cut or padded to the header's count. */
function rowOf(line: string, width: number): MdInline[][] {
  const cells = splitCells(line).slice(0, width);
  while (cells.length < width) cells.push('');
  return cells.map((cell) => parseInline(cell));
}

/** A parsed list item before its text is parsed: its lines are kept and joined when the list is built. */
interface RawItem {
  level: 1 | 2 | 3 | 4;
  checkbox: 'open' | 'done' | null;
  lines: string[];
  startLine: number;
  endLine: number;
}

/** The text without a leading byte order mark (written from its character code, so the source has none). */
function withoutByteOrderMark(text: string): string {
  const mark = String.fromCharCode(0xfeff);
  return text.startsWith(mark) ? text.slice(mark.length) : text;
}

/**
 * Parses a document into blocks. Each block carries the zero-based source lines it covers. The text is split on LF,
 * with CRLF accepted, and a leading byte order mark is dropped. Never throws.
 */
export function parseMarkdown(text: string): MdBlock[] {
  const lines = withoutByteOrderMark(text).split(/\r?\n/);
  const blocks: MdBlock[] = [];
  let index = 0;

  if (lines.length > 1 && (lines[0] ?? '').trimEnd() === '---') {
    for (let close = 1; close < lines.length; close += 1) {
      if ((lines[close] ?? '').trimEnd() === '---') {
        blocks.push({
          kind: 'frontmatter',
          text: lines.slice(1, close).join('\n'),
          startLine: 0,
          endLine: close,
        });
        index = close + 1;
        break;
      }
    }
  }

  while (index < lines.length) {
    const line = lines[index] ?? '';
    if (line.trim() === '') {
      index += 1;
      continue;
    }

    const fence = fenceOf(line);
    if (fence !== null) {
      index = codeBlock(lines, index, fence, blocks);
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading !== null) {
      const level = (heading[1] ?? '#').length as 1 | 2 | 3 | 4 | 5 | 6;
      blocks.push({
        kind: 'heading',
        level,
        content: parseInline(heading[2] ?? ''),
        startLine: index,
        endLine: index,
      });
      index += 1;
      continue;
    }

    if (RULE.test(line)) {
      blocks.push({ kind: 'rule', startLine: index, endLine: index });
      index += 1;
      continue;
    }

    const next = lines[index + 1] ?? '';
    if (line.includes('|') && next.includes('|') && DELIMITER.test(next)) {
      index = tableBlock(lines, index, blocks);
      continue;
    }

    if (QUOTE.test(line)) {
      index = quoteBlock(lines, index, blocks);
      continue;
    }

    if (ITEM.test(line)) {
      index = listBlock(lines, index, blocks);
      continue;
    }

    // A paragraph: the first line, then the lines that do not start another block.
    let end = index + 1;
    while (
      end < lines.length &&
      (lines[end] ?? '').trim() !== '' &&
      !startsBlock(lines[end] ?? '')
    ) {
      end += 1;
    }
    const body = lines
      .slice(index, end)
      .map((item) => item.trim())
      .join('\n');
    blocks.push({
      kind: 'paragraph',
      content: parseInline(body),
      startLine: index,
      endLine: end - 1,
    });
    index = end;
  }
  return blocks;
}

/** Adds a fenced code block from its opener, and returns the index after it. */
function codeBlock(
  lines: string[],
  start: number,
  fence: { char: string; length: number },
  blocks: MdBlock[],
): number {
  const closing = new RegExp(`^ {0,3}${fence.char}{${fence.length},}[ \\t]*$`);
  const body: string[] = [];
  let end = start + 1;
  let closed = false;
  while (end < lines.length) {
    if (closing.test(lines[end] ?? '')) {
      closed = true;
      break;
    }
    body.push(lines[end] ?? '');
    end += 1;
  }
  blocks.push({
    kind: 'code',
    text: body.join('\n'),
    startLine: start,
    endLine: closed ? end : lines.length - 1,
  });
  return closed ? end + 1 : lines.length;
}

/** Adds a table from its header row and delimiter row, and returns the index after its body rows. */
function tableBlock(lines: string[], start: number, blocks: MdBlock[]): number {
  const header = splitCells(lines[start] ?? '');
  const width = header.length;
  let end = start + 2;
  while (
    end < lines.length &&
    (lines[end] ?? '').trim() !== '' &&
    (lines[end] ?? '').includes('|')
  ) {
    end += 1;
  }
  const rows: MdInline[][][] = [];
  for (let row = start + 2; row < end; row += 1) rows.push(rowOf(lines[row] ?? '', width));
  blocks.push({
    kind: 'table',
    header: header.map((cell) => parseInline(cell)),
    rows,
    startLine: start,
    endLine: end - 1,
  });
  return end;
}

/** Adds a quote of consecutive `>` lines, parsed as paragraphs, and returns the index after it. */
function quoteBlock(lines: string[], start: number, blocks: MdBlock[]): number {
  let end = start;
  while (end < lines.length && QUOTE.test(lines[end] ?? '')) end += 1;
  const paragraphs: MdParagraph[] = [];
  let group: number[] = [];
  const flush = (): void => {
    if (group.length === 0) return;
    const first = group[0] ?? start;
    const last = group[group.length - 1] ?? start;
    const body = group.map((at) => (lines[at] ?? '').replace(/^ {0,3}> ?/, '').trim());
    paragraphs.push({
      kind: 'paragraph',
      content: parseInline(body.join('\n')),
      startLine: first,
      endLine: last,
    });
    group = [];
  };
  for (let at = start; at < end; at += 1) {
    const body = (lines[at] ?? '').replace(/^ {0,3}> ?/, '');
    if (body.trim() === '') flush();
    else group.push(at);
  }
  flush();
  blocks.push({ kind: 'quote', blocks: paragraphs, startLine: start, endLine: end - 1 });
  return end;
}

/**
 * Adds a list of one kind (bullet or ordered) from its first item, and returns the index after it. An item's indented
 * line that is not an item continues it. A blank line, a rule or another kind of list ends the list.
 */
function listBlock(lines: string[], start: number, blocks: MdBlock[]): number {
  const first = ITEM.exec(lines[start] ?? '');
  const ordered = /^\d/.test(first?.[2] ?? '');
  const items: RawItem[] = [];
  let end = start;
  while (end < lines.length) {
    const line = lines[end] ?? '';
    if (RULE.test(line)) break;
    const match = ITEM.exec(line);
    if (match !== null) {
      if (/^\d/.test(match[2] ?? '') !== ordered) break;
      const text = match[3] ?? '';
      const box = CHECK.exec(text);
      items.push({
        level: levelOf(match[1] ?? ''),
        checkbox: box === null ? null : box[1] === ' ' ? 'open' : 'done',
        lines: [box === null ? text : (box[2] ?? '')],
        startLine: end,
        endLine: end,
      });
      end += 1;
      continue;
    }
    const last = items[items.length - 1];
    if (last !== undefined && line.trim() !== '' && /^[ \t]/.test(line)) {
      last.lines.push(line.trim());
      last.endLine = end;
      end += 1;
      continue;
    }
    break;
  }
  blocks.push({
    kind: 'list',
    ordered,
    items: items.map((item) => ({
      level: item.level,
      checkbox: item.checkbox,
      content: parseInline(item.lines.join('\n')),
      startLine: item.startLine,
      endLine: item.endLine,
    })),
    startLine: start,
    endLine: end - 1,
  });
  return end;
}
