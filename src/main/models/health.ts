// The offline record (p8-backup-switch-over, G4, D68). It keeps which saved providers are offline, in memory only: nothing
// is written to a file, and an app restart clears it. A provider becomes offline when a job's request to it still fails
// with `network` or `server` after the retry (failover.ts). It is cleared by a request to it that works, by Test models'
// listing or tests on the saved provider, by an edit or a removal of the provider, and by a restart.
//
// A change calls `onChange` once, so the window is pushed on a change only: marking an offline provider again, or
// clearing one that is not offline, pushes nothing. The record never stops a start: a job whose main model is offline
// still tries it first. Main only. It holds provider ids and nothing else: no address, no key, no failure text.

export interface Health {
  /** Records the provider as offline. Calls onChange when it was not offline. An empty id is ignored. */
  markOffline(providerId: string): void;
  /** Clears the provider. Calls onChange when it was offline. */
  clear(providerId: string): void;
  /** True while the provider is offline. */
  isOffline(providerId: string): boolean;
  /** The ids of the offline providers, in the order they went offline. */
  offline(): string[];
}

export interface HealthOptions {
  /** Called after each change of the record (the models change push). A throw is caught. */
  onChange?: () => void;
}

/** Creates an empty offline record. */
export function createHealth(options: HealthOptions = {}): Health {
  const offline = new Set<string>();
  const changed = (): void => {
    try {
      options.onChange?.();
    } catch {
      // A window that cannot take the push does not undo the record.
    }
  };
  return {
    markOffline(providerId) {
      if (providerId === '' || offline.has(providerId)) return;
      offline.add(providerId);
      changed();
    },
    clear(providerId) {
      if (!offline.delete(providerId)) return;
      changed();
    },
    isOffline: (providerId) => offline.has(providerId),
    offline: () => [...offline],
  };
}
