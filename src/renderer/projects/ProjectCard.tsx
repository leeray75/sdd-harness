import { useRef, useState } from 'react';
import { Button } from '../components/Button';
import { Chip } from '../components/Chip';
import { cardView, ENVIRONMENT_LABELS, type ProjectOverview } from '../../shared/project-overview';
import { LaterAction } from './LaterAction';
import { ProjectMenu } from './ProjectMenu';
import { RemoveDialog } from './RemoveDialog';
import { RenameDialog } from './RenameDialog';
import { RulesDialog } from './RulesDialog';
import { StageBar } from './StageBar';
import { TrackerDialog } from './TrackerDialog';
import { ACTION_FAILED_TEXT, cardTone, type CardTone } from './view';
import './ProjectCard.css';

const STATE_TONE: Record<CardTone, string> = {
  red: 'project-card__state--red',
  amber: 'project-card__state--amber',
  running: 'project-card__state--running',
  neutral: 'project-card__state--neutral',
};

export interface ProjectCardProps {
  project: ProjectOverview;
  /** Opens the Workspace on the project: with the feature selected, or with the New feature item (null). */
  onOpenWorkspace: (projectId: string, feature: string | null) => void;
}

/** One project's card: its name and environment, its location, the stage bar, the state in words and one action. */
export function ProjectCard({ project, onOpenWorkspace }: ProjectCardProps) {
  const view = cardView(project);
  const tone = cardTone(project, view);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dialog, setDialog] = useState<'rules' | 'tracker' | 'rename' | 'remove' | null>(null);
  const [refusal, setRefusal] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const menuTriggerRef = useRef<HTMLButtonElement>(null);

  /** Reconnect (the one enabled action). A refusal is shown on the card; success arrives as a pushed change. */
  async function reconnect() {
    setRefusal(null);
    setBusy(true);
    try {
      const result = await window.harness.projects.action({
        action: 'reconnect',
        project: project.id,
      });
      if (!result.ok) setRefusal(result.reason);
    } catch {
      // The call itself failed: the busy flag still clears, and the card says so (R1-3).
      setRefusal(ACTION_FAILED_TEXT);
    } finally {
      setBusy(false);
    }
  }

  /** The enabled action of the card: Reconnect, or the Workspace on this project (p5-workspace-shell, Design §8). */
  function runAction() {
    const target = view.action.target;
    if (target.kind === 'workspace') onOpenWorkspace(project.id, target.feature);
    if (target.kind === 'reconnect') void reconnect();
  }

  /** Closes a dialog and gives focus back to the menu button. */
  function dialogDone() {
    setDialog(null);
    menuTriggerRef.current?.focus();
  }

  const action = view.action;

  return (
    <article className={`project-card project-card--${tone}`}>
      <div className="project-card__head">
        <h2 className="project-card__name">{project.name}</h2>
        <Chip tone="accent">{ENVIRONMENT_LABELS[project.kind]}</Chip>
        <ProjectMenu
          project={project}
          open={menuOpen}
          onOpenChange={setMenuOpen}
          triggerRef={menuTriggerRef}
          onRules={() => setDialog('rules')}
          onTracker={() => setDialog('tracker')}
          onRename={() => setDialog('rename')}
          onRemove={() => setDialog('remove')}
        />
      </div>
      <span className="project-card__location">{project.location}</span>
      <StageBar view={view.stage} />
      <div className="project-card__foot">
        <span className={`project-card__state ${STATE_TONE[tone]}`}>{view.stateText}</span>
        {action.enabled ? (
          <Button variant="secondary" size="small" onClick={runAction} busy={busy}>
            {action.label}
          </Button>
        ) : (
          <LaterAction label={action.label} tone={action.tone} reason={action.reason} />
        )}
      </div>
      {refusal !== null ? (
        <p role="alert" className="project-card__alert">
          {refusal}
        </p>
      ) : null}
      {dialog === 'rules' ? <RulesDialog project={project} onDone={dialogDone} /> : null}
      {dialog === 'tracker' ? (
        <TrackerDialog project={{ id: project.id, name: project.name }} onDone={dialogDone} />
      ) : null}
      {dialog === 'rename' ? <RenameDialog project={project} onDone={dialogDone} /> : null}
      {dialog === 'remove' ? <RemoveDialog project={project} onDone={dialogDone} /> : null}
    </article>
  );
}
