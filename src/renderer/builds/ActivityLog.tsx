import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ACTIVITY_FILTERS,
  ACTIVITY_FILTER_LABELS,
  ACTIVITY_TEXTS,
  activityLinesOf,
  type ActivityFilter,
  type ActivityRecord,
} from '../../shared/build-activity';
import './ActivityLog.css';

// The Activity log of the Builds page's side panel (p7-activity-log, G7, Design Build.dc.html aside). It draws the build's
// records as lines, newest at the bottom, under one of four filters. Each filter is a real button with aria-pressed, the
// group is labelled "Filter", and every line carries its actor word and its text, so a rule line is not told by colour
// alone. The view stays at the end while lines arrive, unless the user has scrolled up. The page reads the records and
// reads them again on the push (G5); this component draws what it is given.

/** How close, in pixels, to the end the view counts as at the end (the view follows new lines there). */
const AT_END_PX = 8;

export interface ActivityLogProps {
  /** The feature's records, oldest first. */
  records: readonly ActivityRecord[];
  /** The filter the panel opens with. Unset means All. Only the first render uses it; the buttons change it after. */
  initialFilter?: ActivityFilter;
}

/** The text of the empty state: none at all, or none in the filter in view. */
export function activityEmptyText(recordCount: number): string {
  return recordCount === 0 ? ACTIVITY_TEXTS.empty : ACTIVITY_TEXTS.emptyFilter;
}

export function ActivityLog({ records, initialFilter = 'all' }: ActivityLogProps): ReactNode {
  const [filter, setFilter] = useState<ActivityFilter>(initialFilter);
  const listRef = useRef<HTMLOListElement | null>(null);
  // True while the view is at the end. A scroll up turns it off; a return to the end turns it on again.
  const followRef = useRef(true);
  const lines = activityLinesOf(records, filter);

  // Keep the view at the end while lines arrive, unless the user has scrolled up (G7).
  useEffect(() => {
    const list = listRef.current;
    if (list !== null && followRef.current) {
      list.scrollTop = list.scrollHeight;
    }
  });

  function onScroll(): void {
    const list = listRef.current;
    if (list === null) return;
    followRef.current = list.scrollHeight - list.scrollTop - list.clientHeight <= AT_END_PX;
  }

  return (
    <section className="activity-log" aria-labelledby="activity-log-heading">
      <div className="activity-log__head">
        <h2 id="activity-log-heading" className="activity-log__heading">
          {ACTIVITY_TEXTS.heading}
        </h2>
        <div role="group" aria-label={ACTIVITY_TEXTS.filterLabel} className="activity-log__filters">
          {ACTIVITY_FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={filter === item}
              className="activity-log__filter"
              onClick={() => setFilter(item)}
            >
              {ACTIVITY_FILTER_LABELS[item]}
            </button>
          ))}
        </div>
      </div>
      {lines.length === 0 ? (
        <p className="activity-log__empty">{activityEmptyText(records.length)}</p>
      ) : (
        <ol
          ref={listRef}
          className="activity-log__list"
          aria-label={ACTIVITY_TEXTS.heading}
          tabIndex={0}
          onScroll={onScroll}
        >
          {lines.map((line, index) => (
            <li key={index} className={`activity-log__line activity-log__line--${line.tone}`}>
              <span className="activity-log__time">{line.time}</span>
              <span className="activity-log__body">
                <span className="activity-log__actor">{line.actor}</span>{' '}
                <span className="activity-log__text">{line.text}</span>
              </span>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
