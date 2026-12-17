import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  type DocFiles,
  type DocId,
  type DocTab,
  DOC_TEXTS,
  DOCS_LOADING_TEXT,
  docsLoadingOf,
  PANE_MIN_BODY,
  type PaneBody,
  STORY_NOTE,
  type StorySource,
  capInForce,
  changedLinesOf,
  criteriaRowsOf,
  docTabsOf,
  docsBodyCap,
  specChecksOf,
  stageDocOf,
} from '../../shared/documents-pane';
import { buildTasksOfDocs } from '../../shared/build-tasks';
import { parseSummary, type SummaryFile } from '../../shared/spec-docs';
import { Chip } from '../components/Chip';
import { Skeleton } from '../components/Skeleton';
import { StatusLine } from '../shell/StatusLine';
import type { FeatureDocName, FeatureDocs, FeatureStory } from '../../shared/bridge';
import type { PathId } from '../../shared/workflow';
import { DocReader } from './DocReader';
import { MarkdownView } from './MarkdownView';
import { TasksRows } from './TasksRows';
import './DocumentsPane.css';

// The documents pane (p6-documents-pane, D57, Design §5; docs/design-notes.md §6). It sits under the stepper and above the
// chat. It shows the six tabs with their statuses (docTabsOf), the stage's document (stageDocOf) or the one the user picked,
// a preview of it, and a facts column. It reads the feature's documents and the Story through main, and re-reads them when
// main's watch pushes a change (D57). The highlight is the text this run last showed for each document. The height and the
// collapsed state are kept in localStorage.

/** What the pane shows: the New item, a chat-only session, a feature (with its node and linked session), or nothing. */
export type DocsSelection =
  | { kind: 'none' }
  | { kind: 'new' }
  | { kind: 'session'; projectId: string; session: string }
  | {
      kind: 'feature';
      projectId: string;
      feature: string;
      node: PathId;
      session: string | null;
    };

export interface DocumentsPaneProps {
  selection: DocsSelection;
  /** Moves when the sessions change, so the Story is read again. */
  sessionsVersion: number;
  /**
   * Moves when the review card asks for the Report tab (D60). Each new value selects the Report tab for the shown
   * feature; the first value does nothing.
   */
  reportRequest?: number;
}

const STORAGE_HEIGHT = 'harness.docsPane.height';
const STORAGE_COLLAPSED = 'harness.docsPane.collapsed';
const MIN_HEIGHT = PANE_MIN_BODY;
const DEFAULT_HEIGHT = 210;
/**
 * The pane's chrome when it has never been open in this run: the head, the tabs, the preview's head, the separator and
 * the padding (about 195 px measured). The measured value replaces it as soon as the pane is open once.
 */
const CHROME_FALLBACK = 200;
const KEY_STEP = 16;
/** Below this window height the pane starts collapsed (Design §11). */
const COLLAPSE_BELOW = 800;
const PULSE_MS = 600;
const COPIED_MS = 2000;

/** The file each file tab previews. The Story and the New item have none. */
const FILE_OF: Partial<Record<DocId, FeatureDocName>> = {
  plan: 'PLAN.md',
  spec: 'SPECS.md',
  tasks: 'tasks.md',
  ticket: 'SUBTASK.md',
  report: 'SUMMARY.md',
};

/** A document's last text and the lines that became new or changed with it. */
interface Mark {
  text: string;
  changed: Set<number>;
}

/** The marks by document key (`projectId/feature/file` or `story:project/session`). */
type Marks = Partial<Record<string, Mark>>;

const NO_LINES: ReadonlySet<number> = new Set<number>();

/** The text of the lines, split as parseMarkdown splits them. */
function linesOf(text: string): string[] {
  return text.split(/\r?\n/);
}

/**
 * Records each document's new text (D57). The first text of a document has no highlight; a text that is the same as the
 * last one changes nothing; a new text marks its new or changed lines until its next change.
 */
function recordTexts(prev: Marks, entries: readonly (readonly [string, string])[]): Marks {
  let next = prev;
  for (const [key, text] of entries) {
    const last = next[key];
    if (last !== undefined && last.text === text) continue;
    const changed =
      last === undefined ? new Set<number>() : changedLinesOf(linesOf(last.text), linesOf(text));
    if (next === prev) next = { ...prev };
    next[key] = { text, changed };
  }
  return next;
}

/** The highest height the pane may take, in pixels: half the window, and never under the minimum. */
function maxHeight(): number {
  return Math.max(MIN_HEIGHT, Math.floor(window.innerHeight / 2));
}

/** A height kept inside the range. */
function clampHeight(value: number): number {
  return Math.min(maxHeight(), Math.max(MIN_HEIGHT, Math.round(value)));
}

/** A CSS length as a number, 0 when it is not one. */
function px(value: string): number {
  const number = Number.parseFloat(value);
  return Number.isFinite(number) ? number : 0;
}

/**
 * The free height of the pane (docsBodyCap, Design §6 "The chat keeps room"): the main column less its padding, the other
 * regions and their gaps, the pane's chrome, and the chat's own bar and message box. The chat's flexible child (the chat
 * or the start screen) is the one part not counted. `body` is the rendered preview body, or null when collapsed; the
 * chrome is then the last measured value. Returns null when the pane is not laid out.
 */
function measurePane(
  pane: HTMLElement,
  body: HTMLElement | null,
  chromeLast: number,
): { free: number; chrome: number } | null {
  const main = pane.parentElement;
  if (main === null) return null;
  const chrome = body === null ? chromeLast : pane.offsetHeight - body.offsetHeight;
  const mainStyle = window.getComputedStyle(main);
  const inner = main.clientHeight - px(mainStyle.paddingTop) - px(mainStyle.paddingBottom);
  const siblings = Array.from(main.children) as HTMLElement[];
  let others = px(mainStyle.rowGap) * Math.max(0, siblings.length - 1);
  for (const sibling of siblings) {
    if (sibling === pane) continue;
    if (!sibling.classList.contains('workspace__chat')) {
      others += sibling.offsetHeight;
      continue;
    }
    // The chat region: its bar and message box stay, and its flexible child is left out.
    const parts = Array.from(sibling.children) as HTMLElement[];
    const flexible = parts.find(
      (part) => part.classList.contains('chat') || part.classList.contains('start-view'),
    );
    for (const part of parts) {
      if (part !== flexible) others += part.offsetHeight;
    }
    others += px(window.getComputedStyle(sibling).rowGap) * Math.max(0, parts.length - 1);
  }
  return { free: inner - others - chrome, chrome };
}

/** The saved height, or the default. A bad value is ignored. */
function readHeight(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_HEIGHT);
    // A blank string is not a height: Number('') is 0, so it is ignored before the conversion.
    const value = raw === null || raw.trim() === '' ? Number.NaN : Number(raw);
    if (Number.isFinite(value)) return clampHeight(value);
  } catch {
    // Storage is not available: the default applies.
  }
  return DEFAULT_HEIGHT;
}

/** The saved collapsed state, or collapsed under the small window height. A bad value is ignored. */
function readCollapsed(): boolean {
  try {
    const raw = window.localStorage.getItem(STORAGE_COLLAPSED);
    if (raw === '1') return true;
    if (raw === '0') return false;
  } catch {
    // Storage is not available: the default applies.
  }
  return window.innerHeight < COLLAPSE_BELOW;
}

/** Saves one value; a failing store is ignored. */
function saveItem(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage is not available: the value lasts for this run only.
  }
}

/** A local time as h:mm AM/PM, with the date when it is not today. A missing time is a dash. */
function timeText(ms: number, now: Date = new Date()): string {
  if (!(ms > 0)) return '—';
  const when = new Date(ms);
  const time = when.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  const sameDay =
    when.getFullYear() === now.getFullYear() &&
    when.getMonth() === now.getMonth() &&
    when.getDate() === now.getDate();
  if (sameDay) return time;
  return `${when.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ${time}`;
}

/** The Story's source label, as the preview's title and the facts show it. */
function storyLabelOf(story: FeatureStory): string {
  switch (story.kind) {
    case 'ticket':
      return `GitHub · ${story.title.split(' ')[0] ?? ''}`;
    case 'file':
      return 'File';
    case 'paste':
      return 'Pasted';
    case 'message':
      return 'Your message';
    case 'none':
      return 'Nothing yet';
  }
}

/** The files of one feature: present or absent, from its read. */
function filesOf(docs: FeatureDocs | null): DocFiles {
  const present = (name: FeatureDocName): boolean => docs?.files[name].state === 'present';
  return {
    plan: present('PLAN.md'),
    specs: present('SPECS.md'),
    tasks: present('tasks.md'),
    subtask: present('SUBTASK.md'),
    summary: present('SUMMARY.md'),
  };
}

/** The same ids in the same order. */
function sameIds(a: readonly DocId[], b: readonly DocId[]): boolean {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

/** The status icon: decorative, the status text carries the meaning. */
function StatusIcon({ status }: { status: DocTab['status'] }): ReactNode {
  switch (status) {
    case 'check':
      return (
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          aria-hidden="true"
          focusable="false"
          className="docs-status-icon docs-status-icon--check"
        >
          <path d="M5 12l5 5 9-10" />
        </svg>
      );
    case 'lock':
      return (
        <svg
          width="12"
          height="12"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          focusable="false"
          className="docs-status-icon docs-status-icon--lock"
        >
          <rect x="4" y="10" width="16" height="11" rx="2" />
          <path d="M8 10V7a4 4 0 0 1 8 0v3" />
        </svg>
      );
    case 'spinner':
      return <span className="docs-spinner" aria-hidden="true" />;
    case 'amber':
      return <span className="docs-dot docs-dot--amber" aria-hidden="true" />;
    case 'grey':
      return <span className="docs-dot docs-dot--grey" aria-hidden="true" />;
    case 'dashed':
      return <span className="docs-dot docs-dot--dashed" aria-hidden="true" />;
  }
}

/** The status words of the Spec facts (Design §5). */
function specStatusOf(tab: DocTab): string {
  switch (tab.status) {
    case 'amber':
      return 'Waiting for your approval';
    case 'lock':
      return 'Approved and locked';
    case 'check':
      return 'Closed';
    case 'grey':
      return 'Draft';
    default:
      return 'Not written yet';
  }
}

interface Fact {
  label: string;
  value: string;
}

export function DocumentsPane({
  selection,
  sessionsVersion,
  reportRequest = 0,
}: DocumentsPaneProps): ReactNode {
  const panelId = useId();
  const baseId = useId();

  // The feature and the project the documents are read for, and the Story's session.
  const featureProject = selection.kind === 'feature' ? selection.projectId : null;
  const featureName = selection.kind === 'feature' ? selection.feature : null;
  const storyProject =
    selection.kind === 'feature' || selection.kind === 'session' ? selection.projectId : null;
  const storySession =
    selection.kind === 'feature' || selection.kind === 'session' ? selection.session : null;
  const node: PathId | null = selection.kind === 'feature' ? selection.node : null;
  const pairKey =
    featureProject !== null && featureName !== null ? `${featureProject}/${featureName}` : '';
  const storyKey =
    storyProject !== null && storySession !== null ? `${storyProject}/${storySession}` : '';
  const selectionKey =
    selection.kind === 'feature'
      ? `feature:${pairKey}:${storySession ?? ''}`
      : selection.kind === 'session'
        ? `session:${storyKey}`
        : selection.kind;

  const [docsVersion, setDocsVersion] = useState(0);
  const [docsState, setDocsState] = useState<{
    key: string;
    docs: FeatureDocs | null;
    error: string | null;
  } | null>(null);
  const [storyState, setStoryState] = useState<{
    key: string;
    story: FeatureStory;
    error: string | null;
  } | null>(null);
  const [marks, setMarks] = useState<Marks>({});
  const [picked, setPicked] = useState<{ key: string; tab: DocId; stage: DocId } | null>(null);
  const [pulse, setPulse] = useState<{ token: number; ids: DocId[] } | null>(null);
  const [seenAmber, setSeenAmber] = useState<{ key: string; ids: DocId[] } | null>(null);
  const [copied, setCopied] = useState(false);
  const [reading, setReading] = useState(false);
  const [height, setHeight] = useState<number>(readHeight);
  const [collapsed, setCollapsed] = useState<boolean>(readCollapsed);
  // The user opened the pane in this window (an Expand or a drag). It is not stored: after a reload the automatic cap
  // decides again (Design §6 "The chat keeps room").
  const [userOpened, setUserOpened] = useState(false);
  // The free height, measured after each render and on each window resize; null until the first measure.
  const [free, setFree] = useState<number | null>(null);
  const paneRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const chromeRef = useRef(CHROME_FALLBACK);
  const measure = useCallback(() => {
    const pane = paneRef.current;
    if (pane === null) return;
    const measured = measurePane(pane, bodyRef.current, chromeRef.current);
    if (measured === null) return;
    chromeRef.current = measured.chrome;
    setFree((prev) => (prev === measured.free ? prev : measured.free));
  }, []);
  // Measured before each paint, so the first frame already has the cap (no polling: resize is the only other trigger).
  useLayoutEffect(() => {
    measure();
  });
  useEffect(() => {
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [measure]);
  // The body the pane shows now: the automatic cap until the user opens it, then the user's cap. Only the app's own
  // choice collapses the pane, and that never changes the saved collapsed state or the saved height.
  const choice: PaneBody =
    free === null ? { kind: 'body', height } : docsBodyCap({ free, chosen: height, userOpened });
  const shownCollapsed = collapsed || choice.kind === 'collapsed';
  const bodyHeight = choice.kind === 'body' ? choice.height : height;
  // The highest body the separator may take now (its aria-valuemax).
  const cap = free === null ? maxHeight() : capInForce({ free, userOpened });
  const dragStart = useRef<{ y: number; height: number } | null>(null);
  const tabRefs = useRef<Partial<Record<DocId, HTMLButtonElement | null>>>({});
  const openRef = useRef<HTMLButtonElement | null>(null);
  const currentPair = useRef<{ projectId: string; feature: string } | null>(null);

  // The watch of the selected feature's folder (D57): the pair when there is one, else none.
  useEffect(() => {
    if (featureProject === null || featureName === null) {
      void window.harness.featureDocs.watch(null, null).catch(() => undefined);
      return;
    }
    void window.harness.featureDocs.watch(featureProject, featureName).catch(() => undefined);
  }, [featureProject, featureName]);

  // The watch stops when the pane leaves the page.
  useEffect(
    () => () => {
      void window.harness.featureDocs.watch(null, null).catch(() => undefined);
    },
    [],
  );

  // A push for the watched pair reads the documents again.
  useEffect(() => {
    currentPair.current =
      featureProject !== null && featureName !== null
        ? { projectId: featureProject, feature: featureName }
        : null;
  }, [featureProject, featureName]);
  useEffect(
    () =>
      window.harness.featureDocs.onChanged((event) => {
        const pair = currentPair.current;
        if (pair !== null && pair.projectId === event.projectId && pair.feature === event.feature) {
          setDocsVersion((version) => version + 1);
        }
      }),
    [],
  );

  // The documents of the feature are read on a selection and on each push.
  useEffect(() => {
    if (featureProject === null || featureName === null) return;
    let live = true;
    const key = `${featureProject}/${featureName}`;
    window.harness.featureDocs.read(featureProject, featureName).then(
      (result) => {
        if (!live) return;
        if (result.ok) {
          setDocsState({ key, docs: result.docs, error: null });
          if (result.docs !== null) {
            const entries: [string, string][] = [];
            for (const name of [
              'PLAN.md',
              'SPECS.md',
              'tasks.md',
              'SUBTASK.md',
              'SUMMARY.md',
            ] as const) {
              const text = result.docs.files[name].text;
              if (text !== null) entries.push([`${key}/${name}`, text]);
            }
            setMarks((prev) => recordTexts(prev, entries));
          }
        } else {
          setDocsState((prev) => ({
            key,
            docs: prev?.key === key ? prev.docs : null,
            error: result.reason,
          }));
        }
      },
      () => {
        if (live)
          setDocsState((prev) => ({
            key,
            docs: prev?.key === key ? prev.docs : null,
            error: DOC_TEXTS.request,
          }));
      },
    );
    return () => {
      live = false;
    };
  }, [featureProject, featureName, docsVersion]);

  // The Story is read from the linked session, and again when the sessions change.
  useEffect(() => {
    if (storyProject === null || storySession === null) return;
    let live = true;
    const key = `${storyProject}/${storySession}`;
    window.harness.featureDocs.storySource(storyProject, storySession).then(
      (result) => {
        if (!live) return;
        if (result.ok) {
          setStoryState({ key, story: result.story, error: null });
          if (result.story.kind !== 'none') {
            const text = result.story.text;
            setMarks((prev) => recordTexts(prev, [[`story:${key}`, text]]));
          }
        } else {
          setStoryState((prev) => ({
            key,
            story: prev?.key === key ? prev.story : { kind: 'none' },
            error: result.reason,
          }));
        }
      },
      () => {
        if (live)
          setStoryState((prev) => ({
            key,
            story: prev?.key === key ? prev.story : { kind: 'none' },
            error: DOC_TEXTS.request,
          }));
      },
    );
    return () => {
      live = false;
    };
  }, [storyProject, storySession, sessionsVersion]);

  // The derived state: the files, the Story and the six tabs.
  const docsCurrent = pairKey !== '' && docsState?.key === pairKey ? docsState : null;
  const docs = docsCurrent?.docs ?? null;
  const readError = docsCurrent?.error ?? null;
  // The feature's documents are not read yet (p9-states, G4): a skeleton, not the empty text. The tab row keeps its place.
  const docsLoading = docsLoadingOf(pairKey, docsCurrent);
  const storyNow: FeatureStory =
    storyKey !== '' && storyState?.key === storyKey ? storyState.story : { kind: 'none' };
  const storyError = storyKey !== '' && storyState?.key === storyKey ? storyState.error : null;
  const files = filesOf(docs);
  const storySource: StorySource = storyNow.kind;
  // The Tasks tab's rows and count (p7-tasks-panel, F5): the same derivation as the Builds page, so only reviewer-confirmed
  // tasks count as done.
  const taskView = docs === null ? null : buildTasksOfDocs(docs);
  const tabs = docTabsOf({
    node,
    files,
    planApproved: docs?.planApproved ?? false,
    tasks:
      taskView === null
        ? { checked: 0, open: 0 }
        : { checked: taskView.done, open: taskView.total - taskView.done },
    ledgerRunning: docs?.ledgerRunning ?? false,
    story: storySource,
  });
  const stage = stageDocOf(node, files);

  // The review card's Report button (D60) picks the Report tab, once per new request.
  const seenReport = useRef(reportRequest);
  useEffect(() => {
    if (reportRequest === seenReport.current) return;
    seenReport.current = reportRequest;
    setPicked({ key: selectionKey, tab: 'report', stage });
  }, [reportRequest, selectionKey, stage]);

  // The auto-pick (AC5): a tab the user picked stays until the stage's tab changes, and a new selection resets it. The
  // stale pick is dropped while rendering, so a return to the same stage does not bring it back.
  if (picked !== null && (picked.key !== selectionKey || picked.stage !== stage)) {
    setPicked(null);
  }
  const selected: DocId = picked !== null && picked.key === selectionKey ? picked.tab : stage;
  const tab: DocTab = tabs.find((candidate) => candidate.id === selected) ??
    tabs[0] ?? {
      id: 'story',
      name: 'Story',
      status: 'dashed',
      text: DOC_TEXTS.noDocs,
      enabled: false,
    };

  // The pulse (AC6): a tab that becomes amber pulses once; the pulse is per selection and comes from the render.
  const amberIds = tabs
    .filter((candidate) => candidate.status === 'amber')
    .map((candidate) => candidate.id);
  if (seenAmber === null || seenAmber.key !== selectionKey || !sameIds(seenAmber.ids, amberIds)) {
    const fresh =
      seenAmber !== null && seenAmber.key === selectionKey
        ? amberIds.filter((id) => !seenAmber.ids.includes(id))
        : [];
    setSeenAmber({ key: selectionKey, ids: amberIds });
    if (fresh.length > 0) setPulse((prev) => ({ token: (prev?.token ?? 0) + 1, ids: fresh }));
  }
  useEffect(() => {
    if (pulse === null) return;
    const timer = window.setTimeout(() => setPulse(null), PULSE_MS);
    return () => window.clearTimeout(timer);
  }, [pulse]);

  // The text of the shown tab, and its key for the highlight.
  const storyText = storyNow.kind === 'none' ? null : storyNow.text;
  const fileName = FILE_OF[tab.id];
  const shownText =
    tab.id === 'story'
      ? storyText
      : fileName === undefined
        ? null
        : (docs?.files[fileName].text ?? null);
  const markKey = tab.id === 'story' ? `story:${storyKey}` : `${pairKey}/${fileName ?? ''}`;
  const changed = marks[markKey]?.changed ?? NO_LINES;
  const shownFile = fileName === undefined || docs === null ? null : docs.files[fileName];

  // Before the first read ends (G4) the head and the facts show no text. Their lines keep their height, so nothing jumps.
  const BLANK = ' ';
  const title = docsLoading ? BLANK : tab.id === 'story' ? storyLabelOf(storyNow) : tab.name;
  const path =
    !docsLoading && tab.id !== 'story' && featureName !== null && fileName !== undefined
      ? `docs/specs/${featureName}/${fileName}`
      : '';

  // The facts column (Design §5).
  const facts: Fact[] = docsLoading
    ? factsOf(tab, storyNow, docs, shownText).map(() => ({ label: BLANK, value: BLANK }))
    : factsOf(tab, storyNow, docs, shownText);

  /** Chooses a tab: it is kept until the stage's tab changes. */
  function choose(id: DocId): void {
    setPicked({ key: selectionKey, tab: id, stage });
  }

  function onTabKey(event: KeyboardEvent<HTMLDivElement>): void {
    const enabled = tabs.filter((candidate) => candidate.enabled).map((candidate) => candidate.id);
    if (enabled.length === 0) return;
    const at = enabled.indexOf(tab.id);
    let next: DocId | null = null;
    if (event.key === 'ArrowRight') next = enabled[(at + 1) % enabled.length] ?? null;
    else if (event.key === 'ArrowLeft')
      next = enabled[(at - 1 + enabled.length) % enabled.length] ?? null;
    else if (event.key === 'Home') next = enabled[0] ?? null;
    else if (event.key === 'End') next = enabled[enabled.length - 1] ?? null;
    if (next === null) return;
    event.preventDefault();
    choose(next);
    tabRefs.current[next]?.focus();
  }

  /** Expand is an explicit action: the pane is user-opened from now on. Collapse ends that. Both save the state. */
  function toggleCollapsed(): void {
    const next = !shownCollapsed;
    setUserOpened(next ? false : true);
    setCollapsed(next);
    saveItem(STORAGE_COLLAPSED, next ? '1' : '0');
  }

  /** Saves the chosen height, kept in range and not above `limit`. A cap never changes what is saved. */
  function setSavedHeight(value: number, limit: number = maxHeight()): void {
    const next = Math.min(clampHeight(value), Math.max(MIN_HEIGHT, limit));
    setHeight(next);
    saveItem(STORAGE_HEIGHT, String(next));
  }

  function onSeparatorDown(event: PointerEvent<HTMLDivElement>): void {
    if (event.button !== 0) return;
    // A drag is an explicit action: the pane is user-opened, and its drag stops at the cap in force.
    setUserOpened(true);
    // The drag starts from the body the user sees under the pointer, not the saved height (a cap may show less).
    dragStart.current = { y: event.clientY, height: bodyHeight };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onSeparatorMove(event: PointerEvent<HTMLDivElement>): void {
    const start = dragStart.current;
    if (start === null) return;
    setSavedHeight(start.height + (event.clientY - start.y), cap);
  }

  function onSeparatorUp(event: PointerEvent<HTMLDivElement>): void {
    dragStart.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function onSeparatorKey(event: KeyboardEvent<HTMLDivElement>): void {
    if (event.key === 'ArrowUp') setSavedHeight(height - KEY_STEP);
    else if (event.key === 'ArrowDown') setSavedHeight(height + KEY_STEP);
    else if (event.key === 'Home') setSavedHeight(MIN_HEIGHT);
    else if (event.key === 'End') setSavedHeight(maxHeight());
    else return;
    event.preventDefault();
  }

  function copyText(): void {
    if (shownText === null) return;
    const text = shownText;
    void navigator.clipboard.writeText(text).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), COPIED_MS);
      },
      () => undefined,
    );
  }

  const banners: string[] = [];
  if (readError === DOC_TEXTS.unreachable) banners.push(DOC_TEXTS.unreachable);
  else if (readError !== null) banners.push(readError);
  if (storyError !== null && tab.id === 'story') banners.push(storyError);
  // The Story's fixed note: a ticket or file that could not be read says why, in main's own text.
  if (tab.id === 'story' && storyNow.kind !== 'none' && storyNow.note !== undefined) {
    banners.push(storyNow.note);
  }
  if (shownFile !== null && shownFile.truncated) banners.push(DOC_TEXTS.truncated);
  if (shownFile !== null && shownFile.state === 'unreadable') banners.push(DOC_TEXTS.unreadable);
  // An empty text (a Story whose source could not be read) shows the empty state, not a blank preview.
  const noText = shownText === null || shownText === '' || !tab.enabled;
  const taskPanel = tab.id === 'tasks' && shownText !== null && tab.enabled ? taskView : null;
  // The Report tab's summary line and criteria rows (D60, Design §8), from SUMMARY.md and SPECS.md.
  const reportSummary: SummaryFile | null =
    tab.id === 'report' && shownText !== null ? parseSummary(shownText) : null;
  const reportCriteria =
    reportSummary === null
      ? []
      : criteriaRowsOf(reportSummary, docs?.files['SPECS.md'].text ?? null);

  return (
    <section ref={paneRef} aria-label="Feature documents" className="docs-pane">
      <div className="docs-head">
        <h2 className="docs-head__label">Documents</h2>
        <span className="docs-head__note">always here · updates live</span>
        <span className="docs-head__spacer" />
        <button
          type="button"
          className="docs-button"
          aria-expanded={!shownCollapsed}
          aria-controls={shownCollapsed ? undefined : panelId}
          onClick={toggleCollapsed}
        >
          {shownCollapsed ? 'Expand' : 'Collapse'}
        </button>
      </div>

      <div role="tablist" aria-label="Documents" className="docs-tabs" onKeyDown={onTabKey}>
        {tabs.map((candidate) => {
          const isSelected = candidate.id === tab.id;
          const pulsing = pulse !== null && pulse.ids.includes(candidate.id);
          const classes = [
            'docs-tab',
            isSelected ? 'docs-tab--selected' : '',
            candidate.enabled ? '' : 'docs-tab--dashed',
            pulsing ? 'docs-tab--pulse' : '',
          ]
            .filter((name) => name !== '')
            .join(' ');
          return (
            <button
              key={candidate.id}
              ref={(element) => {
                tabRefs.current[candidate.id] = element;
              }}
              id={`${baseId}-tab-${candidate.id}`}
              type="button"
              role="tab"
              className={classes}
              aria-selected={isSelected}
              aria-controls={shownCollapsed ? undefined : panelId}
              aria-disabled={candidate.enabled ? undefined : true}
              disabled={!candidate.enabled}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => choose(candidate.id)}
            >
              <span className="docs-tab__name">{candidate.name}</span>
              <span className={`docs-tab__status docs-tab__status--${candidate.status}`}>
                <StatusIcon status={candidate.status} />
                <span>{candidate.text}</span>
              </span>
            </button>
          );
        })}
      </div>

      {shownCollapsed ? null : (
        <div
          id={panelId}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${tab.id}`}
          className="docs-panel"
        >
          <div className="docs-preview">
            <div className="docs-preview__head">
              <span className="docs-preview__title">{title}</span>
              {path === '' ? null : <span className="docs-preview__path">{path}</span>}
              <span className="docs-preview__spacer" />
              {tab.id === 'ticket' && shownText !== null ? (
                <>
                  <button type="button" className="docs-button" onClick={copyText}>
                    Copy
                  </button>
                  <span role="status" className="docs-copied">
                    {copied ? 'Copied' : ''}
                  </span>
                </>
              ) : null}
              <button
                ref={openRef}
                type="button"
                className="docs-button"
                disabled={docsLoading || shownText === null}
                onClick={() => setReading(true)}
              >
                Open full
              </button>
            </div>
            <div
              ref={bodyRef}
              className="docs-preview__body"
              role="region"
              style={{ height: bodyHeight }}
              tabIndex={0}
              aria-label={`${tab.name} preview`}
            >
              {banners.map((text) => (
                <StatusLine key={text} text={text} className="docs-banner" />
              ))}
              {docsLoading ? (
                <Skeleton label={DOCS_LOADING_TEXT} shape="line" count={3} />
              ) : taskPanel !== null ? (
                <TasksRows tasks={taskPanel} />
              ) : noText ? (
                <p className="docs-empty">{DOC_TEXTS.noDocs}</p>
              ) : (
                <>
                  {reportSummary === null ? null : (
                    <div className="docs-report">
                      <p className="docs-report__line">{reportLineOf(reportSummary)}</p>
                      {reportCriteria.length === 0 ? null : (
                        <ul className="docs-report__criteria" aria-label="Acceptance criteria">
                          {reportCriteria.map((row) => (
                            <li key={row.id} className="docs-report__row">
                              <span className="docs-report__id">{row.id}</span>
                              <span className="docs-report__title">{row.title}</span>
                              <Chip tone={row.result === 'pass' ? 'green' : 'red'}>
                                {row.result}
                              </Chip>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  <MarkdownView text={shownText} changed={changed} />
                  {tab.id === 'story' && storyNow.kind === 'ticket' ? (
                    <p className="docs-note">{STORY_NOTE}</p>
                  ) : null}
                </>
              )}
            </div>
          </div>
          <dl className="docs-facts">
            {facts.map((fact, index) => (
              // The key holds the position too: the placeholder rows share one label, and their keys must still differ (L1).
              <div key={`${index}-${fact.label}`} className="docs-fact">
                <dt className="docs-fact__label">{fact.label}</dt>
                <dd className="docs-fact__value">{fact.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {shownCollapsed ? null : (
        <div
          role="separator"
          aria-orientation="horizontal"
          aria-label="Resize documents"
          aria-valuenow={height}
          aria-valuemin={MIN_HEIGHT}
          aria-valuemax={cap}
          tabIndex={0}
          className="docs-separator"
          onPointerDown={onSeparatorDown}
          onPointerMove={onSeparatorMove}
          onPointerUp={onSeparatorUp}
          onPointerCancel={onSeparatorUp}
          onKeyDown={onSeparatorKey}
        >
          <span className="docs-separator__grip" aria-hidden="true" />
        </div>
      )}

      {reading && shownText !== null ? (
        <DocReader
          title={title}
          path={path}
          text={shownText}
          changed={changed}
          onClose={() => {
            setReading(false);
            openRef.current?.focus();
          }}
        />
      ) : null}
    </section>
  );
}

/** The facts column of the shown tab (Design §5). */
function factsOf(
  tab: DocTab,
  story: FeatureStory,
  docs: FeatureDocs | null,
  text: string | null,
): Fact[] {
  const updated = (name: FeatureDocName): Fact => ({
    label: 'Updated',
    value: timeText(docs?.files[name].mtimeMs ?? -1),
  });
  switch (tab.id) {
    case 'story':
      return [
        { label: 'Source', value: storyLabelOf(story) },
        { label: 'Read', value: story.kind === 'none' ? '—' : timeText(story.at) },
      ];
    case 'plan':
      return [{ label: 'Status', value: tab.text }, updated('PLAN.md')];
    case 'spec': {
      const checks = text === null ? null : specChecksOf(text);
      const checkText =
        checks === null
          ? '—'
          : `Goals ${checks.goals ? '✓' : '✗'} · ${checks.criteria} acceptance criteria ${checks.criteria > 0 ? '✓' : '✗'}`;
      return [
        { label: 'Status', value: specStatusOf(tab) },
        { label: 'Checks', value: checkText },
        updated('SPECS.md'),
      ];
    }
    case 'tasks':
      return [
        { label: 'Progress', value: tab.text },
        { label: 'Child ticket', value: 'Draft · Copy in the Ticket tab' },
      ];
    case 'ticket':
      return [{ label: 'Status', value: 'Draft · not in GitHub yet' }];
    case 'report':
      return reportFactsOf(tab, docs, updated('SUMMARY.md'));
  }
}

/** The one-line summary of the Report tab (D60): the rounds, the criteria that pass, and the files changed. */
function reportLineOf(summary: SummaryFile): string {
  const criteria = summary.criteria;
  const rounds = summary.reviewRounds === null ? '—' : String(summary.reviewRounds);
  const passing =
    criteria === null ? '—' : String(criteria.filter((row) => row.result === 'pass').length);
  const total = criteria === null ? '—' : String(criteria.length);
  const files = summary.files === null ? '—' : String(summary.files.length);
  return `Built in ${rounds} review rounds. ${passing} of ${total} acceptance criteria pass. ${files} files changed.`;
}

/** The facts of the Report tab (D60, Design §8): the status, the branch, and the commit once it is made. */
function reportFactsOf(tab: DocTab, docs: FeatureDocs | null, updatedFact: Fact): Fact[] {
  const ship = docs?.ship ?? null;
  if (ship === null) return [{ label: 'Status', value: tab.text }, updatedFact];
  let status: string;
  if (!ship.approved) status = 'Waiting for your approval';
  else if (docs?.node === 'closed') status = 'Shipped';
  else if (ship.pushed === true) status = 'Committed and pushed';
  else status = 'Approved · push failed';
  const facts: Fact[] = [
    { label: 'Status', value: status },
    { label: 'Branch', value: ship.branch ?? '—' },
  ];
  if (ship.approved && ship.commit !== null) facts.push({ label: 'Commit', value: ship.commit });
  facts.push(updatedFact);
  return facts;
}
