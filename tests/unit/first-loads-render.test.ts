import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import {
  BUILDS_TEXTS,
  BuildsView,
  type BuildsViewProps,
} from '../../src/renderer/builds/BuildsPage';
import {
  ChatView,
  CHAT_LOAD_TEXTS,
  type ChatViewProps,
} from '../../src/renderer/workspace/ChatView';
import { DocumentsPane } from '../../src/renderer/workspace/DocumentsPane';
import {
  FileListLoading,
  IssueListLoading,
  StartScreen,
  START_TEXTS,
  type StartScreenProps,
} from '../../src/renderer/workspace/StartScreen';
import { ModelsView, type ModelsViewProps } from '../../src/renderer/models/ModelsPage';
import { UsagePanel, type UsagePanelProps } from '../../src/renderer/models/UsagePage';
import { EMPTY_MODELS_STATE } from '../../src/renderer/models/view';
import { EMPTY_USAGE_STATE } from '../../src/renderer/models/usage-view';
import {
  TestAssignView,
  TEST_LISTING_TEXT,
  type TestAssignViewProps,
} from '../../src/renderer/models/TestAssign';
import { DOCS_LOADING_TEXT, docsLoadingOf } from '../../src/shared/documents-pane';

// The first loads (p9-states, T6, G4, AC4): before its first read ends, each screen draws a skeleton with its loading line
// for screen readers, and not its empty text. A failed chat read says so, with Try again.

const noop = (): void => undefined;

function chatProps(overrides: Partial<ChatViewProps> = {}): ChatViewProps {
  return {
    items: [],
    skipped: 0,
    readOnly: false,
    sessionKey: null,
    live: null,
    openCard: null,
    onAnswer: noop,
    ...overrides,
  };
}

describe('the chat (G4, AC4)', () => {
  it('draws a skeleton with the loading line, and not "No messages yet", until the session is read', () => {
    const html = renderToStaticMarkup(createElement(ChatView, chatProps({ loading: true })));
    expect(html).toContain('skeleton');
    expect(html).toContain(`>${CHAT_LOAD_TEXTS.loading}</p>`);
    expect(html).not.toContain('No messages yet');
  });

  it('says the chat could not be read, with Try again, after a failed read', () => {
    const html = renderToStaticMarkup(
      createElement(ChatView, chatProps({ failed: true, onTryAgain: noop })),
    );
    expect(html).toContain(CHAT_LOAD_TEXTS.failed);
    expect(html).toContain('>Try again</button>');
    expect(html).not.toContain('No messages yet');
  });

  it('keeps the real "no messages" text for a read with no messages, and for no session', () => {
    const html = renderToStaticMarkup(createElement(ChatView, chatProps()));
    expect(html).toContain('No messages yet. Describe what you want to build.');
    expect(html).not.toContain('skeleton');
  });
});

describe('the documents pane (G4, AC4)', () => {
  it('is loading only while a selected feature has not been read', () => {
    expect(docsLoadingOf('', null)).toBe(false);
    expect(docsLoadingOf('project/feature', null)).toBe(true);
    expect(docsLoadingOf('project/feature', { docs: null })).toBe(false);
  });

  it('draws the skeleton in its body, not "Nothing written yet", before the first read', () => {
    // The pane reads window while it draws, so a minimal stand-in is set for this render only.
    vi.stubGlobal('window', { innerHeight: 900, harness: {} });
    try {
      const html = renderToStaticMarkup(
        createElement(DocumentsPane, {
          selection: {
            kind: 'feature',
            projectId: 'project',
            feature: 'p9-demo',
            node: 'implementing',
            session: null,
          },
          sessionsVersion: 0,
        }),
      );
      expect(html).toContain(DOCS_LOADING_TEXT);
      expect(html).not.toContain('Nothing written yet');
      expect(html).toContain('role="tablist"');
      // Before the first read ends the head and the facts show no text (G4): no path, no fact label, no "Nothing yet".
      expect(html).not.toContain('docs-preview__path');
      expect(html).not.toContain('>Source<');
      expect(html).not.toContain('Nothing yet');
      expect(html).toMatch(
        /<button type="button" class="docs-button" disabled="">Open full<\/button>/,
      );
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('Builds (G4, AC4)', () => {
  const base: BuildsViewProps = {
    feature: 'p9-demo',
    node: null,
    ticket: '',
    opensIssue: false,
    branch: null,
    tasks: null,
    ledgerText: null,
    unreachable: false,
    loaded: false,
    refusal: null,
    ledgerOpen: false,
    onBackToChat: noop,
    onOpenTicket: noop,
    onOpenLedger: noop,
    onCloseLedger: noop,
  };

  it('draws a skeleton in its main column until the target is read, and no "No build yet"', () => {
    const html = renderToStaticMarkup(createElement(BuildsView, base));
    expect(html).toContain('skeleton');
    expect(html).toContain(BUILDS_TEXTS.loading);
    expect(html).not.toContain(BUILDS_TEXTS.noBuild.heading);
  });
});

describe('Models and agents, both tabs (G4, AC4)', () => {
  const models: ModelsViewProps = {
    state: EMPTY_MODELS_STATE,
    onAddServer: noop,
    onAddProvider: noop,
    onRemove: noop,
    onTest: noop,
    tab: 'providers',
    onTab: noop,
    usage: null,
  };

  it('draws the providers tab skeleton with its loading line before the first read', () => {
    const html = renderToStaticMarkup(createElement(ModelsView, models));
    expect(html).toContain('skeleton');
    expect(html).toContain('Loading the models…');
    expect(html).not.toContain('models__loading');
  });

  it('draws the usage tab skeleton before its first read', () => {
    const usage: UsagePanelProps = {
      state: EMPTY_USAGE_STATE,
      onPeriod: noop,
      onShowAll: noop,
      onRetry: noop,
      onBudget: noop,
      onRemoveBudget: noop,
      onEditPrice: noop,
      onAddPrice: noop,
      onUseList: noop,
      onRemovePrice: noop,
    };
    const html = renderToStaticMarkup(createElement(UsagePanel, usage));
    expect(html).toContain('skeleton');
    expect(html).toContain('Loading the usage…');
    expect(html).not.toContain('models__loading');
  });
});

describe('step 3 list (G4, AC4)', () => {
  it('draws a skeleton with the listing line while the models are listed', () => {
    const props: TestAssignViewProps = {
      name: 'Local server',
      fromWizard: false,
      listing: null,
      models: [],
      ticked: [],
      running: false,
      rows: [],
      anyTested: false,
      cards: [],
      saving: false,
      refusal: null,
      onToggle: noop,
      onTest: noop,
      onRetry: noop,
      onJobTick: noop,
      onSameTick: noop,
      onSave: noop,
      onBack: noop,
    };
    const html = renderToStaticMarkup(createElement(TestAssignView, props));
    expect(html).toContain('skeleton');
    expect(html).toContain(`>${TEST_LISTING_TEXT}</p>`);
  });
});

describe('the start screen (G4, AC4)', () => {
  it('draws skeletons for the GitHub check and the file list before their first read', () => {
    const props: StartScreenProps = {
      projectId: 'project',
      projectName: 'Alpha',
      modelReason: null,
      reachable: true,
      continueItems: [],
      onSelectFeature: noop,
      onStarted: noop,
      onIdea: noop,
      carry: null,
    };
    const html = renderToStaticMarkup(createElement(StartScreen, props));
    // The loading line is the screen reader's status line beside the skeleton. The file list and the ticket list are drawn
    // in their own modes, so the first render of the screen shows the GitHub check only.
    expect(html).toContain(`>${START_TEXTS.checkingGitHub}</p>`);
    expect(html).not.toContain('start__note">Checking GitHub');
    expect(START_TEXTS.readingFiles).toBe('Reading the files…');
  });

  it('draws the ticket list skeleton before its first read, and a note only while a refresh runs', () => {
    const first = renderToStaticMarkup(
      createElement(IssueListLoading, { loading: true, settled: false }),
    );
    expect(first).toContain('skeleton');
    expect(first).toContain(`>${START_TEXTS.readingIssues}</p>`);
    expect(first).not.toContain('start-view__note');

    const refresh = renderToStaticMarkup(
      createElement(IssueListLoading, { loading: true, settled: true }),
    );
    expect(refresh).toContain('start-view__note');
    expect(refresh).not.toContain('skeleton');

    const done = renderToStaticMarkup(
      createElement(IssueListLoading, { loading: false, settled: true }),
    );
    expect(done).toBe('');
  });

  it('draws the file list skeleton while the files are read, and nothing after', () => {
    const reading = renderToStaticMarkup(createElement(FileListLoading, { reading: true }));
    expect(reading).toContain('skeleton');
    expect(reading).toContain(`>${START_TEXTS.readingFiles}</p>`);
    const read = renderToStaticMarkup(createElement(FileListLoading, { reading: false }));
    expect(read).toBe('');
  });
});
