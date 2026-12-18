import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ACTIVITY_FILTERS,
  ACTIVITY_FILTER_LABELS,
  ACTIVITY_TEXTS,
  activityLinesOf,
  type ActivityFilter,
  type ActivityLine,
  type ActivityRecord,
} from '../../shared/build-activity';
import { Button } from '../components/Button';
import { PILOT_MARK_TEXTS, type PilotMarks } from './pilot-marks';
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
  /**
   * True once the page has read the log for the first time (O4). Until then the region waits; when this turns true, the region
   * is drawn anew with what it holds, so that history is not read, and lines added after it are read once. Unset means true.
   */
  read?: boolean;
  /**
   * The pilot marks (p9-pilot-metrics, AC7): each refused line gets a "Mark as wrongly blocked" button, or its marked state
   * with Undo. Unset: no marks are drawn.
   */
  marks?: PilotMarks;
}

/** The text of the empty state: none at all, or none in the filter in view. */
export function activityEmptyText(recordCount: number): string {
  return recordCount === 0 ? ACTIVITY_TEXTS.empty : ACTIVITY_TEXTS.emptyFilter;
}

/**
 * The lines in view, each with a key from its record (p9-accessibility, G6): the record's JSON, and the count of the same
 * record before it. A line keeps its key when lines before it drop off, so only a new line is new to the list.
 */
export function keyedLines(
  records: readonly ActivityRecord[],
  filter: ActivityFilter,
): Array<{ key: string; line: ActivityLine; refusedAt: string | null }> {
  const seen = new Map<string, number>();
  const out: Array<{ key: string; line: ActivityLine; refusedAt: string | null }> = [];
  for (const record of records) {
    const base = JSON.stringify(record);
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    // A refused call's time is the mark's key (p9-pilot-metrics, AC7); an allowed call has none.
    const refusedAt = record.kind === 'tool' && !record.allowed ? record.at : null;
    for (const line of activityLinesOf([record], filter)) {
      out.push({ key: `${base}#${count}`, line, refusedAt });
    }
  }
  return out;
}

/** The mark of a refused call: the button to mark it, or its marked state with the Undo button (AC7). */
function MarkControl({
  refusedAt,
  time,
  marks,
}: {
  refusedAt: string;
  time: string;
  marks: PilotMarks;
}): ReactNode {
  if (marks.marked.has(refusedAt)) {
    return (
      <span className="activity-log__mark-row">
        <span className="activity-log__mark-state">{PILOT_MARK_TEXTS.marked}</span>
        <Button size="small" variant="ghost" onClick={() => marks.setMark(refusedAt, false)}>
          {PILOT_MARK_TEXTS.undo}
          <span className="sr-only"> the mark of the call at {time}</span>
        </Button>
      </span>
    );
  }
  return (
    <span className="activity-log__mark-row">
      <Button size="small" variant="ghost" onClick={() => marks.setMark(refusedAt, true)}>
        {PILOT_MARK_TEXTS.mark}
        <span className="sr-only"> for the call at {time}</span>
      </Button>
    </span>
  );
}

export function ActivityLog({
  records,
  initialFilter = 'all',
  read = true,
  marks,
}: ActivityLogProps): ReactNode {
  const [filter, setFilter] = useState<ActivityFilter>(initialFilter);
  const listRef = useRef<HTMLOListElement | null>(null);
  // True while the view is at the end. A scroll up turns it off; a return to the end turns it on again.
  const followRef = useRef(true);
  // The region (p9-accessibility, G6, O4). A live region reads only what is added to it, so the history is drawn in a region
  // that is new when the first read ends (the `read` key), and not read. The region is new again on a filter change. Lines added
  // after that go into the same region and are read once, the first of them too.
  const shown = keyedLines(records, filter);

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
      {/* The log region is there before its lines, and holds the empty text or the list (G6). Its key is the filter and the read
          state, so a new filter or the end of the first read draws a new region; lines added to it are read once. */}
      <div
        key={`${filter}|${read ? 'read' : 'waiting'}`}
        role="log"
        aria-label={ACTIVITY_TEXTS.heading}
        className="activity-log__region"
      >
        {shown.length === 0 ? (
          <p className="activity-log__empty">{activityEmptyText(records.length)}</p>
        ) : (
          <ol
            ref={listRef}
            className="activity-log__list"
            aria-label={ACTIVITY_TEXTS.heading}
            tabIndex={0}
            onScroll={onScroll}
          >
            {shown.map(({ key, line, refusedAt }) => (
              <li key={key} className={`activity-log__line activity-log__line--${line.tone}`}>
                <span className="activity-log__time">{line.time}</span>
                <span className="activity-log__body">
                  <span className="activity-log__actor">{line.actor}</span>{' '}
                  <span className="activity-log__text">{line.text}</span>
                  {marks !== undefined && refusedAt !== null ? (
                    <MarkControl refusedAt={refusedAt} time={line.time} marks={marks} />
                  ) : null}
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
