// The models calls in main (p8-providers-overview, G3): the read of the overview and the push that follows each store
// write. Main only, and no Electron import: the sender check and the push are passed in. The read follows the projects
// pattern (D46): an untrusted sender rejects with a fixed error, and nothing is read for it. The snapshot is the store's
// providers and assignments, which hold no key and no secret name: a key lives only in the secret store (D64).

import type { HumanActionSender } from '../human/channel';
import type { ModelsSnapshot } from '../../shared/models-overview';
import type { ModelStore } from './store';

/** The reason an untrusted sender is refused. Fixed text. */
export const MODELS_UNTRUSTED_REASON = 'the call did not come from the app window';

export interface ModelsCallsDeps {
  /** True only for the app's own window and top-level page. */
  isTrustedSender: (sender: HumanActionSender) => boolean;
  /** The store the snapshot is read from. */
  store: Pick<ModelStore, 'list' | 'assignments'>;
  /** Sends the snapshot to the main window, when it is open. A throw from it is caught. */
  push: (snapshot: ModelsSnapshot) => void;
}

export interface ModelsCalls {
  /** The overview: the providers and the assignments. Rejects for a sender that is not the app window. */
  overview(sender: HumanActionSender): Promise<ModelsSnapshot>;
  /** Pushes the current snapshot. Called by the store after each successful write. Never throws. */
  changed(): void;
}

/** The snapshot the call and the push carry: the store's providers (with no key) and its assignments. */
export function snapshotOf(store: Pick<ModelStore, 'list' | 'assignments'>): ModelsSnapshot {
  return { providers: store.list(), assignments: store.assignments() };
}

export function createModelsCalls(deps: ModelsCallsDeps): ModelsCalls {
  const { isTrustedSender, store, push } = deps;
  return {
    async overview(sender) {
      if (!isTrustedSender(sender)) throw new Error(MODELS_UNTRUSTED_REASON);
      return snapshotOf(store);
    },
    changed() {
      try {
        push(snapshotOf(store));
      } catch {
        // A window that cannot take the push does not undo the write.
      }
    },
  };
}
