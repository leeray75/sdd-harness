import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../components/Button';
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
import { LaterAction } from './LaterAction';
import { ProjectCard } from './ProjectCard';
import { createLatestGate, filterLabel, formatShippedDate, sectionHeading } from './view';
import './ProjectsScreen.css';

const FILTERS: readonly ProjectFilter[] = ['all', 'local', 'wsl', 'ssh', 'container'];

const NO_COUNTS = { all: 0, local: 0, wsl: 0, ssh: 0, container: 0 } as const;

export interface ProjectsScreenProps {
  /** Opens the Add project wizard (p4-add-project-wizard). The header and the empty state both call it. */
  onAddProject: () => void;
  /** Opens the Workspace on a project, from Continue planning or New feature (p5-workspace-shell). */
  onOpenWorkspace: (projectId: string, feature: string | null) => void;
}

/**
 * The Projects screen (design/screens/Projects.dc.html, p4-projects-design-match): the main column with the header,
 * the filters and the cards, and the full-height side panel flush right.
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

  const counts = overview === null ? NO_COUNTS : filterCounts(overview);
  const visible = overview === null ? [] : filterProjects(overview, filter);
  const decisions = overview === null ? [] : needsYou(overview);
  const building = overview === null ? [] : running(overview);
  const shipped = overview === null ? [] : shippedThisWeek(overview);
  const noProjects = overview !== null && overview.projects.length === 0;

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

        {failed ? (
          <p role="alert" className="projects__alert">
            The projects could not be loaded.
          </p>
        ) : null}

        <div className="projects__filters" role="group" aria-label="Where">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              className="projects__filter"
              aria-pressed={filter === item}
              onClick={() => setFilter(item)}
            >
              {filterLabel(item, counts[item])}
            </button>
          ))}
        </div>

        {noProjects ? (
          <div className="projects__empty">
            <h2 className="projects__empty-title">No projects yet</h2>
            <p className="projects__empty-text">
              Add a repo folder on this computer, in WSL, on a server or in a container.
            </p>
            <Button variant="primary" onClick={onAddProject}>
              Add project
            </Button>
          </div>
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
          <h2 className="side-section__title">{sectionHeading('Needs you', decisions.length)}</h2>
          <p className="side-section__text">
            Decisions waiting across all projects. Only you can make these.
          </p>
          {decisions.length === 0 ? (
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
