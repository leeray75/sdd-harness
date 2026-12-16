import { LoadFailed } from '../components/LoadFailed';
import { NoProjectsCard } from '../components/NoProjectsCard';
import { Skeleton } from '../components/Skeleton';
import { PROJECTS_LOAD_TEXTS, type ProjectsLoad } from '../../shared/projects-load';

export interface ProjectlessMainProps {
  /** The project list's first-load state (p9-states, G3). Read means the list is read and holds no project. */
  projectsLoad: ProjectsLoad;
  onAddProject: () => void;
  /** Reads the project list again (Try again after a failed first read). */
  onTryAgain: () => void;
}

/**
 * The Workspace's main column when no project is shown: skeleton while the list is not read yet, the alert with Try again
 * after a failed first read, and the No projects card only after a good read with no projects (p9-states, G3, G6).
 */
export function ProjectlessMain({ projectsLoad, onAddProject, onTryAgain }: ProjectlessMainProps) {
  if (projectsLoad === 'waiting') {
    return <Skeleton label={PROJECTS_LOAD_TEXTS.waiting} shape="card" />;
  }
  if (projectsLoad === 'failed') {
    return <LoadFailed text={PROJECTS_LOAD_TEXTS.failed} onTryAgain={onTryAgain} />;
  }
  return <NoProjectsCard className="workspace__empty" onAddProject={onAddProject} />;
}
