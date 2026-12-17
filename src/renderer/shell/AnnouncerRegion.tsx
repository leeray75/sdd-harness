import { useSyncExternalStore } from 'react';
import { announcements, subscribeAnnouncements } from './announcer';

// The one polite region of the app (p9-accessibility, G5). It is drawn once, from the app's start, and stays empty until a
// message is announced. Each message is its own element, keyed by its id, so only the new one is read. Visually hidden.
// The file is AnnouncerRegion.tsx, not Announcer.tsx: on Windows and macOS the two names are one file to the resolver, next to
// announcer.ts.

export function AnnouncerRegion() {
  const items = useSyncExternalStore(subscribeAnnouncements, announcements, announcements);
  return (
    <div className="sr-only" aria-live="polite" aria-atomic="false" data-testid="announcer">
      {items.map((item) => (
        <p key={item.id}>{item.text}</p>
      ))}
    </div>
  );
}
