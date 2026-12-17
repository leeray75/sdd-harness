import { useEffect } from 'react';
import { Button } from '../components/Button';
import { announce } from './announcer';
import './Shell.css';

// The "No providers" banner (p5-planner-chat, D52, Design §8): shown above every page while no chat model is connected.
// It says why the chat can't reply and links to Models and agents. It reads only what App passed in; it writes nothing.
// It has no live region of its own: its sentence goes to the announcer once, when the bar appears (p9-accessibility, G5).

const SENTENCE = "No model is connected. The chat can't reply until one is.";

export interface NoProvidersBannerProps {
  /** Opens the Models and agents page. */
  onOpenModels: () => void;
}

export function NoProvidersBanner({ onOpenModels }: NoProvidersBannerProps) {
  useEffect(() => {
    announce(SENTENCE);
  }, []);
  return (
    <div className="no-providers">
      <p className="no-providers__text">{SENTENCE}</p>
      <Button variant="secondary" size="small" onClick={onOpenModels}>
        Open Models and agents
      </Button>
    </div>
  );
}
