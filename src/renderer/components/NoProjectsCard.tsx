import { useId } from 'react';
import { Button } from './Button';
import './NoProjectsCard.css';

/** The fixed texts of the No projects card (p9-states, G6). The Workspace's sidebar keeps its own short version. */
export const NO_PROJECTS_TEXTS = {
  heading: 'No projects yet',
  text: 'Add a repo folder on this computer, in WSL, on a server or in a container.',
  add: 'Add project',
} as const;

export interface NoProjectsCardProps {
  /** Opens the Add project wizard. */
  onAddProject: () => void;
  /** A hook class for the page that draws the card (its e2e and layout hooks); the card's own look is in NoProjectsCard.css. */
  className?: string;
}

/** The card for a read with no projects, shared by Projects and the Workspace's main column (p9-states, G6). It is centred in
   the free space of its column. */
export function NoProjectsCard({ onAddProject, className }: NoProjectsCardProps) {
  const titleId = useId();
  const classes = ['no-projects', className].filter(Boolean).join(' ');
  return (
    <section className={classes} aria-labelledby={titleId}>
      <h2 id={titleId} className="no-projects__title">
        {NO_PROJECTS_TEXTS.heading}
      </h2>
      <p className="no-projects__text">{NO_PROJECTS_TEXTS.text}</p>
      <Button variant="primary" onClick={onAddProject}>
        {NO_PROJECTS_TEXTS.add}
      </Button>
    </section>
  );
}
