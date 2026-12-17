import { useId, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { Skeleton } from '../components/Skeleton';
import type { ProjectOverview } from '../../shared/project-overview';
import { PROJECTS_LOAD_TEXTS, type ProjectsLoad } from '../../shared/projects-load';
import {
  filterByName,
  NEW_FEATURE_READ_ONLY_REASON,
  type HistoryItem,
  type SidebarItem,
} from '../../shared/workspace-sidebar';
import { ProjectSwitcher } from './ProjectSwitcher';

// The Workspace sidebar (p5-workspace-shell, Design §5): the project switcher, New feature, search, In progress,
// History, and the foot link to Models. Flow0Empty's <aside>, with its values.

/** What the main column shows: the New feature item, or one feature by its slug. */
export type Selection =
  | { kind: 'new' }
  | { kind: 'feature'; feature: string }
  | { kind: 'session'; session: string }
  | null;

export interface SidebarProps {
  projects: readonly ProjectOverview[];
  /** The selected project, or null when there are no projects. */
  project: ProjectOverview | null;
  switcherOpen: boolean;
  onSwitcherOpenChange: (open: boolean) => void;
  onPickProject: (projectId: string) => void;
  onReconnect: () => void;
  /** A reconnect is running (p9-states, G5). */
  reconnecting?: boolean;
  /** The project list's first-load state (p9-states, G3). Read when the project is null. */
  projectsLoad?: ProjectsLoad;
  onAllProjects: () => void;
  onAddProject: () => void;
  onModels: () => void;
  /** The In progress items, the New feature item first when it exists. */
  inProgress: readonly SidebarItem[];
  history: readonly HistoryItem[];
  selection: Selection;
  onSelect: (selection: Selection) => void;
  /** True while the New feature item can be started (a reachable project). */
  newFeatureEnabled: boolean;
  onNewFeature: () => void;
  query: string;
  onQueryChange: (query: string) => void;
}

/** A section label: 11 px, 600 weight, uppercase, faint (Flow0Empty). */
function SectionLabel({ id, children }: { id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="ws-section-label">
      {children}
    </h2>
  );
}

/**
 * The text under a list, or null when it shows items. A list with no items and no query shows its own empty text;
 * a list the query leaves with no match shows "No features match".
 */
function emptyText(
  sourceCount: number,
  visibleCount: number,
  query: string,
  emptyMessage: string,
): string | null {
  if (visibleCount > 0) return null;
  if (sourceCount === 0 && query.trim() === '') return emptyMessage;
  return 'No features match';
}

/** The selection an In progress item makes: New feature, a chat-only session (D51), or a feature. */
function selectionOf(item: SidebarItem): Selection {
  if (item.isNew) return { kind: 'new' };
  if (item.session !== undefined) return { kind: 'session', session: item.session };
  return { kind: 'feature', feature: item.feature };
}

/** True when an In progress item is the selection. */
function isProgressActive(item: SidebarItem, selection: Selection): boolean {
  if (item.isNew) return selection?.kind === 'new';
  if (item.session !== undefined) {
    return selection?.kind === 'session' && selection.session === item.session;
  }
  return selection?.kind === 'feature' && selection.feature === item.feature;
}

export function Sidebar(props: SidebarProps) {
  const { projects, project, query, selection, onSelect, inProgress, history, newFeatureEnabled } =
    props;
  const newDescriptionId = useId();
  const progressId = useId();
  const historyId = useId();
  const visibleProgress = filterByName(inProgress, query);
  const visibleHistory = filterByName(history, query);
  const progressEmpty = emptyText(
    inProgress.length,
    visibleProgress.length,
    query,
    'No features in progress',
  );
  const historyEmpty = emptyText(
    history.length,
    visibleHistory.length,
    query,
    'Nothing shipped yet',
  );

  return (
    <aside className="workspace-sidebar" aria-label="Features">
      {project === null ? (
        // Not read yet: skeleton rows. A failed first read shows the alert in the main column, so nothing here (G3).
        props.projectsLoad === 'waiting' ? (
          <Skeleton label={PROJECTS_LOAD_TEXTS.waiting} shape="row" count={2} />
        ) : props.projectsLoad === 'failed' ? null : (
          <div className="ws-no-projects">
            <p className="ws-no-projects__text">No projects yet</p>
            <Button variant="secondary" onClick={props.onAddProject}>
              Add project
            </Button>
          </div>
        )
      ) : (
        <>
          <ProjectSwitcher
            projects={projects}
            current={project}
            open={props.switcherOpen}
            onOpenChange={props.onSwitcherOpenChange}
            onPick={props.onPickProject}
            onReconnect={props.onReconnect}
            reconnecting={props.reconnecting}
            onAllProjects={props.onAllProjects}
          />
          <Button
            variant="primary"
            className="ws-new-feature"
            disabled={!newFeatureEnabled}
            title={newFeatureEnabled ? undefined : NEW_FEATURE_READ_ONLY_REASON}
            aria-describedby={newFeatureEnabled ? undefined : newDescriptionId}
            onClick={props.onNewFeature}
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path d="M7 2v10M2 7h10" />
            </svg>
            New feature
          </Button>
          {newFeatureEnabled ? null : (
            <span id={newDescriptionId} className="sr-only">
              {NEW_FEATURE_READ_ONLY_REASON}
            </span>
          )}
          <label className="ws-search">
            <svg
              width="14"
              height="14"
              viewBox="0 0 14 14"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              aria-hidden="true"
            >
              <circle cx="6" cy="6" r="4" />
              <path d="M9 9l3 3" />
            </svg>
            <span className="sr-only">Search features and chats</span>
            <input
              type="search"
              className="ws-search__input"
              placeholder="Search features and chats"
              value={query}
              onChange={(event) => props.onQueryChange(event.target.value)}
            />
          </label>
          <section className="ws-group" aria-labelledby={progressId}>
            <SectionLabel id={progressId}>In progress</SectionLabel>
            {visibleProgress.map((item) => {
              const active = isProgressActive(item, selection);
              const nameClass = active ? 'ws-item__name ws-item__name--active' : 'ws-item__name';
              return (
                <button
                  key={item.isNew ? 'new-feature' : (item.session ?? item.feature)}
                  type="button"
                  className={active ? 'ws-item ws-item--active' : 'ws-item'}
                  aria-current={active ? 'true' : undefined}
                  onClick={() => onSelect(selectionOf(item))}
                >
                  <span className="ws-item__row">
                    <span className={nameClass}>{item.feature}</span>
                    <span
                      className={
                        item.tone === 'amber'
                          ? 'ws-item__word ws-item__word--amber'
                          : 'ws-item__word'
                      }
                    >
                      {item.word}
                    </span>
                  </span>
                  <span className="ws-item__next">{item.nextStep}</span>
                </button>
              );
            })}
            {progressEmpty === null ? null : <p className="ws-empty">{progressEmpty}</p>}
          </section>
          <section className="ws-group" aria-labelledby={historyId}>
            <SectionLabel id={historyId}>History</SectionLabel>
            {visibleHistory.map((item) => {
              const active = selection?.kind === 'feature' && selection.feature === item.feature;
              return (
                <button
                  key={item.feature}
                  type="button"
                  className={
                    active ? 'ws-history__item ws-history__item--active' : 'ws-history__item'
                  }
                  aria-current={active ? 'true' : undefined}
                  onClick={() => onSelect({ kind: 'feature', feature: item.feature })}
                >
                  <span className="ws-history__name">{item.feature}</span>
                  <span className="ws-history__meta">shipped · {item.date}</span>
                </button>
              );
            })}
            {historyEmpty === null ? null : <p className="ws-empty">{historyEmpty}</p>}
          </section>
        </>
      )}
      <button type="button" className="ws-foot" onClick={props.onModels}>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="3" />
          <path d="M19 12a7 7 0 0 0-.1-1.2l2-1.5-2-3.4-2.4 1a7 7 0 0 0-2-1.2L14 3h-4l-.5 2.7a7 7 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.5A7 7 0 0 0 5 12c0 .4 0 .8.1 1.2l-2 1.5 2 3.4 2.4-1a7 7 0 0 0 2 1.2L10 21h4l.5-2.7a7 7 0 0 0 2-1.2l2.4 1 2-3.4-2-1.5c.1-.4.1-.8.1-1.2z" />
        </svg>
        Models &amp; settings
      </button>
    </aside>
  );
}
