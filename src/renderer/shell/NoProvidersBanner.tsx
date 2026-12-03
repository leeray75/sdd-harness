import { Button } from '../components/Button';
import './Shell.css';

// The "No providers" banner (p5-planner-chat, D52, Design §8): shown above every page while no chat model is connected.
// It says why the chat can't reply and links to Models and agents. It reads only what App passed in; it writes nothing.

export interface NoProvidersBannerProps {
  /** Opens the Models and agents page. */
  onOpenModels: () => void;
}

export function NoProvidersBanner({ onOpenModels }: NoProvidersBannerProps) {
  return (
    <div role="status" className="no-providers">
      <p className="no-providers__text">
        No model is connected. The chat can&apos;t reply until one is.
      </p>
      <Button variant="secondary" size="small" onClick={onOpenModels}>
        Open Models and agents
      </Button>
    </div>
  );
}
