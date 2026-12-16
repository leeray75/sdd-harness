import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { NO_PROJECTS_TEXTS, NoProjectsCard } from '../../src/renderer/components/NoProjectsCard';
import { UnreachableBanner } from '../../src/renderer/components/UnreachableBanner';
import {
  BUILDS_TEXTS,
  BuildsView,
  type BuildsViewProps,
} from '../../src/renderer/builds/BuildsPage';
import { DOC_TEXTS } from '../../src/shared/documents-pane';
import { READ_ONLY_TEXT } from '../../src/shared/workspace-sidebar';

// The shared No projects card and the unreachable banner (p9-states, T4, G6, G7; AC7 and the render part of AC8). The card is
// the same on Projects and the Workspace; the banner is the Workspace's, and Builds draws it with Reconnect.

/** The sentence as renderToStaticMarkup writes it: its apostrophe is escaped. */
const READ_ONLY_HTML = READ_ONLY_TEXT.replace(/'/g, '&#x27;');

describe('the No projects card (G6, AC7)', () => {
  const html = renderToStaticMarkup(
    createElement(NoProjectsCard, { onAddProject: () => undefined, className: 'projects__empty' }),
  );

  it('has the heading, the environments line and the primary Add project button', () => {
    expect(html).toContain(NO_PROJECTS_TEXTS.heading);
    expect(html).toContain(
      'Add a repo folder on this computer, in WSL, on a server or in a container.',
    );
    expect(html).toMatch(
      /<button type="button" class="button button--primary button--default">Add project<\/button>/,
    );
  });

  it('keeps a page hook class beside the card class', () => {
    expect(html).toMatch(/class="no-projects projects__empty"/);
  });

  it('has a heading element, so the page outline holds', () => {
    expect(html).toMatch(/<h2 id="[^"]+" class="no-projects__title">No projects yet<\/h2>/);
  });
});

describe('the unreachable banner (G7)', () => {
  it('shows the read-only text, Reconnect, and no reason when none was refused', () => {
    const html = renderToStaticMarkup(
      createElement(UnreachableBanner, {
        text: READ_ONLY_TEXT,
        busy: false,
        refusal: null,
        onReconnect: () => undefined,
      }),
    );
    expect(html).toContain(READ_ONLY_HTML);
    expect(html).toContain('>Reconnect</button>');
    expect(html).not.toMatch(/role="alert"/);
  });

  it('shows a refused Reconnect in an alert, and the spinner while it runs', () => {
    const html = renderToStaticMarkup(
      createElement(UnreachableBanner, {
        text: READ_ONLY_TEXT,
        busy: true,
        refusal: 'The folder is still missing.',
        onReconnect: () => undefined,
      }),
    );
    expect(html).toMatch(
      /role="alert" class="unreachable-banner__alert">The folder is still missing\.</,
    );
    expect(html).toMatch(/aria-busy="true"/);
  });
});

describe('Builds draws the banner for an unreachable project and its own text for other reads (G7, AC8)', () => {
  const base: BuildsViewProps = {
    feature: 'p9-demo',
    node: null,
    ticket: '',
    opensIssue: false,
    branch: null,
    tasks: null,
    ledgerText: null,
    unreachable: true,
    loaded: true,
    refusal: null,
    ledgerOpen: false,
    onBackToChat: () => undefined,
    onOpenTicket: () => undefined,
    onOpenLedger: () => undefined,
    onCloseLedger: () => undefined,
  };

  it('replaces the grey line with the red banner and Reconnect when the project is unreachable', () => {
    const html = renderToStaticMarkup(
      createElement(BuildsView, {
        ...base,
        failure: DOC_TEXTS.unreachable,
        onReconnect: () => undefined,
      }),
    );
    expect(html).toContain('unreachable-banner');
    expect(html).toContain(READ_ONLY_HTML);
    expect(html).toContain('>Reconnect</button>');
    expect(html).not.toContain(DOC_TEXTS.unreachable);
  });

  it('shows a refused Reconnect reason in the banner', () => {
    const html = renderToStaticMarkup(
      createElement(BuildsView, {
        ...base,
        failure: DOC_TEXTS.unreachable,
        reconnectRefusal: 'The folder is still missing.',
        onReconnect: () => undefined,
      }),
    );
    expect(html).toContain('The folder is still missing.');
  });

  it('does not say "No build yet" after a read that failed, since the app has not read the feature (L2)', () => {
    const html = renderToStaticMarkup(
      createElement(BuildsView, { ...base, failure: BUILDS_TEXTS.readFailed }),
    );
    expect(html).not.toContain(BUILDS_TEXTS.noBuild.heading);
    expect(html).toContain(BUILDS_TEXTS.readFailed);
  });

  it('keeps "No build yet" after a good read with no build (L2)', () => {
    const html = renderToStaticMarkup(
      createElement(BuildsView, { ...base, failure: null, unreachable: false }),
    );
    expect(html).toContain(BUILDS_TEXTS.noBuild.heading);
  });

  it('shows a read that failed with no reason as "The build could not be read.", with no Reconnect (G7, AC8)', () => {
    const html = renderToStaticMarkup(
      createElement(BuildsView, { ...base, failure: BUILDS_TEXTS.readFailed }),
    );
    expect(html).toContain(BUILDS_TEXTS.readFailed);
    expect(html).not.toContain('unreachable-banner');
    expect(html).not.toContain('>Reconnect</button>');
  });

  it('shows another failure as its own text, with no Reconnect', () => {
    const html = renderToStaticMarkup(
      createElement(BuildsView, { ...base, failure: DOC_TEXTS.request }),
    );
    expect(html).toContain(DOC_TEXTS.request);
    expect(html).not.toContain('unreachable-banner');
    expect(html).not.toContain('>Reconnect</button>');
  });
});
