import { type ReactNode, createElement, useMemo } from 'react';
import { type MdBlock, type MdInline, parseMarkdown } from '../../shared/markdown-lite';

// The documents pane's preview (p6-documents-pane, D57, AC2). The text is parsed by parseMarkdown and drawn as React
// elements: text is a child, never HTML. There is no dangerouslySetInnerHTML, no innerHTML and no link element here, so
// a link, an image or a script in a document is shown as its text. A block whose lines are new or changed (changed) gets
// the highlight and a "new" label (Design §5, "The highlight").

export interface MarkdownViewProps {
  /** The document's text. */
  text: string;
  /** The zero-based lines that are new or changed; a block that holds one is highlighted. */
  changed?: ReadonlySet<number>;
}

/** The inline runs as React nodes: text as text, and bold, italic and code as their own elements. */
function inlineNodes(runs: readonly MdInline[]): ReactNode[] {
  return runs.map((run, index) => {
    switch (run.kind) {
      case 'text':
        return run.text;
      case 'strong':
        return <strong key={index}>{inlineNodes(run.children)}</strong>;
      case 'em':
        return <em key={index}>{inlineNodes(run.children)}</em>;
      case 'code':
        return (
          <code key={index} className="md-code-inline">
            {run.text}
          </code>
        );
    }
  });
}

/** The checkbox of a task item: a box, and its state in words for a screen reader. */
function Box({ state }: { state: 'open' | 'done' }): ReactNode {
  return (
    <span
      role="img"
      aria-label={state === 'done' ? 'done' : 'to do'}
      className={`md-box md-box--${state}`}
    />
  );
}

/** One block drawn as its elements. Its children are keyed by their index. */
function blockBody(block: MdBlock): ReactNode {
  switch (block.kind) {
    case 'heading':
      return createElement(
        `h${block.level}`,
        { className: `md-heading md-heading--${block.level}` },
        inlineNodes(block.content),
      );
    case 'paragraph':
      return <p className="md-paragraph">{inlineNodes(block.content)}</p>;
    case 'list': {
      const items = block.items.map((item, index) => (
        <li key={index} className={`md-item md-item--level${item.level}`}>
          {item.checkbox === null ? null : <Box state={item.checkbox} />}
          <span>{inlineNodes(item.content)}</span>
        </li>
      ));
      return createElement(block.ordered ? 'ol' : 'ul', { className: 'md-list' }, items);
    }
    case 'code':
    case 'frontmatter':
      return (
        <pre className="md-code">
          <code>{block.text}</code>
        </pre>
      );
    case 'table':
      return (
        <table className="md-table">
          <thead>
            <tr>
              {block.header.map((cell, index) => (
                <th key={index} scope="col">
                  {inlineNodes(cell)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, index) => (
                  <td key={index}>{inlineNodes(cell)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      );
    case 'rule':
      return <hr className="md-rule" />;
    case 'quote':
      return (
        <blockquote className="md-quote">
          {block.blocks.map((paragraph, index) => (
            <p key={index} className="md-paragraph">
              {inlineNodes(paragraph.content)}
            </p>
          ))}
        </blockquote>
      );
  }
}

/** True when a block's lines hold a new or changed line. */
function isChanged(block: MdBlock, changed: ReadonlySet<number>): boolean {
  for (let line = block.startLine; line <= block.endLine; line += 1) {
    if (changed.has(line)) return true;
  }
  return false;
}

/** The document's text as elements. Never HTML: see the file's note. */
export function MarkdownView({ text, changed }: MarkdownViewProps): ReactNode {
  const blocks = useMemo(() => parseMarkdown(text), [text]);
  const marks: ReadonlySet<number> = changed ?? new Set<number>();
  return (
    <div className="md-view">
      {blocks.map((block, index) => {
        const mark = isChanged(block, marks);
        return (
          <div
            key={index}
            className={mark ? 'md-block md-block--changed' : 'md-block'}
            data-changed={mark ? 'true' : undefined}
          >
            {blockBody(block)}
            {mark ? (
              <span className="md-new" role="img" aria-label="new or changed">
                new
              </span>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
