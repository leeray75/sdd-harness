// The announcer (p9-accessibility, G5). One polite live region is on the page from the app's start (Announcer.tsx, drawn once in
// App.tsx). A screen reader reads a live region only when a change adds to it, so a message is not put into a region as its
// text: it is added to the region as its own element. Two messages that arrive together are both kept, and the same message
// twice is added twice. Each message is removed after KEEP_MS, so the region does not grow; by then it has been read.

/** How long a message stays in the region before it is removed. */
export const KEEP_MS = 10_000;

export interface Announcement {
  /** Unique for the app's run; the React key of the message's element. */
  readonly id: number;
  readonly text: string;
}

type Listener = () => void;

let items: readonly Announcement[] = [];
let nextId = 1;
const listeners = new Set<Listener>();

function publish(next: readonly Announcement[]): void {
  items = next;
  for (const listener of listeners) listener();
}

/** Adds a message to the region. Each call is a new message, even when its text is the same as one before. */
export function announce(text: string, keepMs: number = KEEP_MS): number {
  const id = nextId;
  nextId += 1;
  publish([...items, { id, text }]);
  setTimeout(() => dismissAnnouncement(id), keepMs);
  return id;
}

/**
 * Adds a message unless the same text is already in the region (O3). Several skeletons that show the same loading text at the
 * same time are read once. Every other message goes through `announce`, so the same message twice is read twice.
 */
export function announceOnce(text: string, keepMs: number = KEEP_MS): number | null {
  if (items.some((item) => item.text === text)) return null;
  return announce(text, keepMs);
}

/** Removes one message from the region. A message that is gone already is left alone. */
export function dismissAnnouncement(id: number): void {
  if (!items.some((item) => item.id === id)) return;
  publish(items.filter((item) => item.id !== id));
}

/** The messages now in the region, oldest first. The same array is returned until a message is added or removed. */
export function announcements(): readonly Announcement[] {
  return items;
}

/** Subscribes to changes of the region. Returns the function that unsubscribes. */
export function subscribeAnnouncements(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Empties the region and forgets the listeners' state. For the tests only. */
export function resetAnnouncements(): void {
  items = [];
  nextId = 1;
}
