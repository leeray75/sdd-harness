import type { ReactNode } from 'react';
import type {
  AgentCard,
  AgentStatus,
  BuildMain,
  FileRow,
  FilesView,
  IssueRow,
  IssueStatusKind,
  RoundCard,
  RoundsView,
} from '../../shared/build-main';
import './BuildMain.css';

// The main column of the Builds page (p7-rounds-agents-issues, F5, G1 to G3, G5; Design Build.dc.html): the review round cards,
// "Who is working", the issues table and the files changed. Each one draws the derivation of src/shared/build-main.ts and
// nothing else. Every status is a text label; the colour only repeats it. The spinner of a live agent stops under
// prefers-reduced-motion. Tokens only (see BuildMain.css).

/** The fixed headings of the sections. */
export const BUILD_MAIN_HEADINGS = {
  rounds: 'Review rounds',
  agents: 'Who is working',
  agentsNote: 'each agent only has the tools its job needs',
  issues: 'Issues found',
  issuesEmpty: 'No issues found in this revision yet.',
  files: 'Files changed',
  /** The chip of an agent whose main model is offline (p8-backup-switch-over, G6). The word always shows with the red. */
  offline: 'offline',
} as const;

/** The chip class of an agent status: the live statuses blue, the others grey. Text carries the meaning. */
function agentChipClass(status: AgentStatus): string {
  return status === 'writing' || status === 'checking'
    ? 'build-main__chip build-main__chip--live'
    : 'build-main__chip build-main__chip--idle';
}

/** The chip class of an issue status: rejected red, fixed green, checking blue, open amber. */
function issueChipClass(kind: IssueStatusKind): string {
  return `build-main__chip build-main__chip--${kind}`;
}

/** One round card: a finished round, the live round (highlighted, with "now" and its phase) or a dashed later round. */
function RoundCardView({ card }: { card: RoundCard }): ReactNode {
  return (
    <li
      className={`build-main__round build-main__round--${card.state}`}
      aria-current={card.state === 'live' ? 'step' : undefined}
    >
      <div className="build-main__round-head">
        <span className="build-main__round-title">{card.title}</span>
        {card.phase === null ? null : <span className="build-main__meta">{card.phase}</span>}
      </div>
      <span className="build-main__round-line">
        {card.state === 'live' ? (
          <span className="build-main__dot build-main__dot--live" aria-hidden="true" />
        ) : null}
        {card.line}
      </span>
    </li>
  );
}

/** The review round cards of the current revision, with the limit as the heading's note. */
export function RoundCards({ rounds }: { rounds: RoundsView }): ReactNode {
  return (
    <section className="build-main__section" aria-labelledby="build-main-rounds">
      <div className="build-main__head">
        <h2 id="build-main-rounds" className="build-main__title">
          {BUILD_MAIN_HEADINGS.rounds}
        </h2>
        {rounds.heading === null ? null : (
          <span className="build-main__note">{rounds.heading}</span>
        )}
      </div>
      <ol className="build-main__rounds">
        {rounds.cards.map((card) => (
          <RoundCardView key={card.round} card={card} />
        ))}
      </ol>
    </section>
  );
}

/** One agent card: its job, its model, its status chip, its allowed tools (green) and what it may not do (grey). */
function AgentCardView({ agent }: { agent: AgentCard }): ReactNode {
  const live = agent.status === 'writing' || agent.status === 'checking';
  return (
    <article
      className={
        agent.offline ? 'build-main__agent build-main__agent--offline' : 'build-main__agent'
      }
      aria-label={agent.title}
    >
      <div className="build-main__agent-head">
        <h3 className="build-main__agent-title">{agent.title}</h3>
        <span className="build-main__agent-chips">
          {agent.offline ? (
            <span className="build-main__chip build-main__chip--rejected">
              {BUILD_MAIN_HEADINGS.offline}
            </span>
          ) : null}
          <span className={agentChipClass(agent.status)}>
            {live ? <span className="build-main__ring" aria-hidden="true" /> : null}
            {agent.status}
          </span>
        </span>
      </div>
      <span className="build-main__model">{agent.model}</span>
      <ul className="build-main__chips" aria-label={`Tools of ${agent.title}`}>
        {agent.allowed.map((tool) => (
          <li key={`allowed-${tool}`} className="build-main__chip build-main__chip--allowed">
            {tool}
          </li>
        ))}
        {agent.denied.map((text) => (
          <li key={`denied-${text}`} className="build-main__chip build-main__chip--denied">
            {text}
          </li>
        ))}
      </ul>
    </article>
  );
}

/** "Who is working": the three agent cards. */
export function AgentCards({ agents }: { agents: AgentCard[] }): ReactNode {
  return (
    <section className="build-main__section" aria-labelledby="build-main-agents">
      <div className="build-main__head">
        <h2 id="build-main-agents" className="build-main__title">
          {BUILD_MAIN_HEADINGS.agents}
        </h2>
        <span className="build-main__note">{BUILD_MAIN_HEADINGS.agentsNote}</span>
      </div>
      <div className="build-main__agents">
        {agents.map((agent) => (
          <AgentCardView key={agent.job} agent={agent} />
        ))}
      </div>
    </section>
  );
}

/** The issues table: a real table with header cells, one row per finding of the current revision. */
export function IssuesTable({ issues }: { issues: IssueRow[] }): ReactNode {
  return (
    <section className="build-main__section" aria-labelledby="build-main-issues">
      <div className="build-main__head">
        <h2 id="build-main-issues" className="build-main__title">
          {BUILD_MAIN_HEADINGS.issues}
        </h2>
      </div>
      <div className="build-main__table-wrap" tabIndex={0} role="region" aria-label="Issues found">
        <table className="build-main__table">
          <thead>
            <tr>
              <th scope="col">Issue</th>
              <th scope="col">Criterion</th>
              <th scope="col">Where</th>
              <th scope="col">Status</th>
            </tr>
          </thead>
          <tbody>
            {issues.length === 0 ? (
              <tr>
                <td colSpan={4} className="build-main__empty">
                  {BUILD_MAIN_HEADINGS.issuesEmpty}
                </td>
              </tr>
            ) : (
              issues.map((row) => (
                <tr key={row.id}>
                  <td>{row.issue}</td>
                  <td>{row.criterion}</td>
                  <td className="build-main__mono">{row.where}</td>
                  <td>
                    <span className={issueChipClass(row.statusKind)}>{row.status}</span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

/** The counts of one file: "binary", "+38", "+22 −3", or the dash when git gives no count. */
function countsOf(row: FileRow): ReactNode {
  if (row.binary) return <span className="build-main__meta">binary</span>;
  if (row.added === null || row.removed === null) {
    return <span className="build-main__meta">—</span>;
  }
  return (
    <span className="build-main__counts">
      <span className="build-main__added">+{row.added}</span>
      {row.removed > 0 ? <span className="build-main__removed"> −{row.removed}</span> : null}
    </span>
  );
}

/** The files changed: the summary, then one row per path with its counts and any disagreement with git, in words. */
export function FilesChanged({ files }: { files: FilesView }): ReactNode {
  return (
    <section className="build-main__section" aria-labelledby="build-main-files">
      <div className="build-main__head">
        <h2 id="build-main-files" className="build-main__title">
          {BUILD_MAIN_HEADINGS.files}
        </h2>
        <span className="build-main__note">{files.summary}</span>
      </div>
      <ul className="build-main__files">
        {files.rows.map((row) => (
          <li key={row.path} className="build-main__file">
            <span className="build-main__mono build-main__path">{row.path}</span>
            <span className="build-main__file-end">
              {row.flag === null ? null : (
                <span className="build-main__chip build-main__chip--open">{row.flag}</span>
              )}
              {countsOf(row)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The main column's four sections, in the design's order. The Next bar is drawn by the caller, below them. */
export function BuildMainColumn({ main }: { main: BuildMain }): ReactNode {
  return (
    <>
      <RoundCards rounds={main.rounds} />
      <AgentCards agents={main.agents} />
      <IssuesTable issues={main.issues} />
      <FilesChanged files={main.files} />
    </>
  );
}
