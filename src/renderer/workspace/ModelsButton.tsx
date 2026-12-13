import type { ReactNode } from 'react';
import { modelsButtonOf } from '../../shared/models-button';
import type { ModelState } from '../../shared/chat-run';

// The Models button of the Workspace header (p8-backup-switch-over, G7, D68; design Main.dc.html). It shows the model in
// use and opens Models and agents. It has no list and no picker, so it has no arrow and no popup. While any of the three
// jobs' main models is offline, the dot and the button turn red and the text ends with " · offline": the word always shows
// with the colour. It is a real button with an accessible name that says which jobs are offline. The focus ring is the
// global one (styles/base.css). Tokens only (see Workspace.css).

export interface ModelsButtonProps {
  modelState: ModelState | null;
  /** Opens Models and agents. */
  onOpen: () => void;
}

export function ModelsButton({ modelState, onOpen }: ModelsButtonProps): ReactNode {
  const view = modelsButtonOf(modelState);
  const tone = view.offline ? 'offline' : view.notSet ? 'unset' : 'ok';
  return (
    <button
      type="button"
      className={`models-button models-button--${tone}`}
      aria-label={view.label}
      onClick={onOpen}
    >
      <span className="models-button__dot" aria-hidden="true" />
      {view.text}
    </button>
  );
}
