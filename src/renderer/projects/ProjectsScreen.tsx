import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../components/Button';
import { LoadFailed } from '../components/LoadFailed';
import { NoProjectsCard } from '../components/NoProjectsCard';
import { Skeleton } from '../components/Skeleton';
import {
  filterCounts,
  filterProjects,
  LATER_REASON,
  needsYou,
  running,
  shippedThisWeek,
  type ProjectFilter,
  type ProjectsOverview,
} from '../../shared/project-overview';
import {
  keptAfterFailure,
  noProjectsShown,
  PROJECTS_LOAD_TEXTS,
  projectsLoadOf,
} from '../../shared/projects-load';
import { LaterAction } from './LaterAction';
import { ProjectCard } from './ProjectCard';
import { createLatestGate, filterLabel, formatShippedDate, sectionHeading } from './view';
import './ProjectsScreen.css';

const FILTERS: readonly ProjectFilter[] = ['all', 'local', 'wsl', 'ssh', 'container'];

export interface ProjectsScreenProps {
  /** Opens the Add project wizard (p4-add-project-wizard). The header and the empty state both call it. */
  onAddProject: () => void;
  /** Opens the Workspace on a project, from Continue planning or New feature (p5-workspace-shell). */
  onOpenWorkspace: (projectId: string, feature: string | null) => void;
}

/**
 * The Projects screen (design/screens/Projects.dc.html, p4-projects-design-match): the main column with the header,
 * the filters and the cards, and the full-height side panel flush right. This container reads the overview; the view
 * draws it (p9-states, G3).
 */
export function ProjectsScreen({ onAddProject, onOpenWorkspace }: ProjectsScreenProps) {
  const [overview, setOverview] = useState<ProjectsOverview | null>(null);
  const [failed, setFailed] = useState(false);
  const [filter, setFilter] = useState<ProjectFilter>('all');
  const gate = useRef(createLatestGate());

  /** Asks for the overview. Only the newest request may write the screen, so an older answer never wins. */
  const load = useCallback(() => {
    const request = gate.current.next();
    window.harness.projects.list().then(
      (next) => {
        if (gate.current.isLatest(request)) {
          setOverview(next);
          setFailed(false);
        }
      },
      () => {
        if (gate.current.isLatest(request)) setFailed(true);
      },
    );
  }, []);

  useEffect(() => {
    load();
    return window.harness.projects.onChanged(load);
  }, [load]);

  return (
    <ProjectsView
      overview={overview}
      failed={failed}
      filter={filter}
      onFilter={setFilter}
      onTryAgain={load}
      onAddProject={onAddProject}
      onOpenWorkspace={onOpenWorkspace}
    />
  );
}

export interface ProjectsViewProps {
  /** The last overview read, or null until a read succeeds. */
  overview: ProjectsOverview | null;
  /** The latest read failed. With an overview it is a later failure; without one it is the first read. */
  failed: boolean;
  filter: ProjectFilter;
  onFilter: (filter: ProjectFilter) => void;
  onTryAgain: () => void;
  onAddProject: () => void;
  onOpenWorkspace: (projectId: string, feature: string | null) => void;
}

/**
 * The page as drawn from its read. Not read yet: skeletons, filters with no counts, no "Nothing needs you right now.". A
 * first read that failed: the alert with Try again. A later failure: the kept list under the alert. A good read with no
 * projects: the card. Pure, so the render tests reach each state.
 */
export function ProjectsView({
  overview,
  failed,
  filter,
  onFilter,
  onTryAgain,
  onAddProject,
  onOpenWorkspace,
}: ProjectsViewProps) {
  const load = projectsLoadOf(overview, failed);
  const counts = overview === null ? null : filterCounts(overview);
  const visible = overview === null ? [] : filterProjects(overview, filter);
  const decisions = overview === null ? [] : needsYou(overview);
  const building = overview === null ? [] : running(overview);
  const shipped = overview === null ? [] : shippedThisWeek(overview);
  const showAlert = load === 'failed' || keptAfterFailure(overview, failed);

  return (
    <div className="projects">
      <section className="projects__main" aria-label="Project list">
        <header className="projects__header">
          <div className="projects__intro">
            <h1 className="projects__title">Projects</h1>
            <p className="projects__subtitle">
              Each project is a repo folder on this computer, in WSL, on a server or in a container.
            </p>
          </div>
          <Button variant="primary" className="projects__add" onClick={onAddProject}>
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              aria-hidden="true"
            >
              <path d="M12 5v14M5 12h14" />
            </svg>
            Add project
          </Button>
        </header>

        {showAlert ? (
          <LoadFailed
            className="projects__alert"
            text={PROJECTS_LOAD_TEXTS.failed}
            onTryAgain={onTryAgain}
          />
        ) : null}

        <div className="projects__filters" role="group" aria-label="Where">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              className="projects__filter"
              aria-pressed={filter === item}
              onClick={() => onFilter(item)}
            >
              {filterLabel(item, counts === null ? null : counts[item])}
            </button>
          ))}
        </div>

        {load === 'waiting' ? (
          <Skeleton label={PROJECTS_LOAD_TEXTS.waiting} shape="card" count={3} />
        ) : load === 'failed' ? null : noProjectsShown(overview) ? (
          <NoProjectsCard className="projects__empty" onAddProject={onAddProject} />
        ) : (
          <div className="projects__grid">
            {visible.map((project) => (
              <ProjectCard key={project.id} project={project} onOpenWorkspace={onOpenWorkspace} />
            ))}
          </div>
        )}
      </section>

      <aside className="projects__side" aria-label="Needs you, running and shipped">
        <section className="side-section">
          <h2 className="side-section__title">
            {load === 'read' ? sectionHeading('Needs you', decisions.length) : 'Needs you'}
          </h2>
          <p className="side-section__text">
            Decisions waiting across all projects. Only you can make these.
          </p>
          {load === 'waiting' ? (
            <Skeleton label={PROJECTS_LOAD_TEXTS.waiting} shape="line" count={2} />
          ) : load === 'failed' ? null : decisions.length === 0 ? (
            <p className="side-section__text">Nothing needs you right now.</p>
          ) : (
            decisions.map((item) => (
              <div
                key={`${item.projectId}-${item.title}`}
                className="side-item side-item--decision"
              >
                <span className="side-item__text">
                  <span className="side-item__title">{item.title}</span>
                  <span className="side-item__line">{item.line}</span>
                </span>
                <LaterAction label={item.actionLabel} tone="decision" reason={LATER_REASON} />
              </div>
            ))
          )}
        </section>

        {building.length > 0 ? (
          <section className="side-section">
            <h2 className="side-section__title">{sectionHeading('Running', building.length)}</h2>
            {building.map((item) => (
              <div key={item.title} className="side-item side-item--running">
                <span className="side-item__title">{item.title}</span>
                <span className="side-item__line side-item__line--running">{item.line}</span>
              </div>
            ))}
          </section>
        ) : null}

        {shipped.length > 0 ? (
          <section className="side-section">
            <h2 className="side-section__title">
              {sectionHeading('Shipped this week', shipped.length)}
            </h2>
            <ul className="side-list">
              {shipped.map((item) => (
                <li
                  key={`${item.projectName}-${item.title}-${item.closedAt}`}
                  title={item.projectName}
                >
                  {`${item.title} · ${formatShippedDate(item.closedAt)}`}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </aside>
    </div>
  );
}
