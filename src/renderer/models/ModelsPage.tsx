import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Button } from '../components/Button';
import { Skeleton } from '../components/Skeleton';
import { createLatestGate } from '../projects/view';
import { AddServerWizard } from './AddServerWizard';
import { UsagePage } from './UsagePage';
import { USAGE_TEXTS } from './usage-view';
import { TestAssign } from './TestAssign';
import { AddProviderDialog } from './AddProviderDialog';
import { RemoveProviderDialog } from './RemoveProviderDialog';
import {
  connectedCount,
  providerCards,
  toolRows,
  whoDoesWhat,
  type ProviderCardView,
  type ToolCell,
  type ToolRow,
  type WhoRow,
} from '../../shared/models-overview';
import {
  applyFailure,
  applySnapshot,
  connectedText,
  EMPTY_MODELS_STATE,
  MODELS_TEXTS,
  type ModelsState,
} from './view';
import './ModelsPage.css';

// The Models and agents page (p8-providers-overview, G4, design Providers.dc.html). The overview comes from main: it is
// read when the page opens, and each push of a store write replaces it. Its derivations are in src/shared/models-overview.ts.
// The add controls are present and disabled, each with its plain reason (the D46 pattern).

/** A card's chip: the status words, in a tone that is never colour alone. */
function StatusChip({ card }: { card: ProviderCardView }) {
  return <span className={`models-chip models-chip--${card.tone}`}>{card.status}</span>;
}

/**
 * A provider card (p8-add-server, G4; p8-test-and-assign, G7): the Test models button opens step 3 for it, and Remove opens
 * the confirm modal.
 */
function ProviderCard({
  card,
  onTest,
  onRemove,
}: {
  card: ProviderCardView;
  onTest: (provider: { id: string; name: string }) => void;
  onRemove: (provider: { id: string; name: string }) => void;
}) {
  return (
    <article className="models-card" aria-label={card.name}>
      <div className="models-card__top">
        <span className="models-card__name">{card.name}</span>
        <StatusChip card={card} />
      </div>
      {card.address !== null ? <span className="models-card__address">{card.address}</span> : null}
      <span className="models-card__facts">{card.facts}</span>
      <div className="models-card__actions">
        <Button
          variant="secondary"
          aria-label={`Test models for ${card.name}`}
          onClick={() => onTest({ id: card.id, name: card.name })}
        >
          Test models
        </Button>
        <Button
          variant="ghost"
          aria-label={`Remove ${card.name}`}
          onClick={() => onRemove({ id: card.id, name: card.name })}
        >
          Remove
        </Button>
      </div>
    </article>
  );
}

/** The "Add a self-hosted server" card: a real button that opens the wizard (p8-add-server, G1). */
function AddServerCard({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="models-add">
      <button type="button" className="models-add-card" onClick={onOpen}>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
        {MODELS_TEXTS.addServer}
      </button>
    </div>
  );
}

/** The Add provider button in the header. It opens the Add provider dialog (p8-add-server, G3). */
function AddProviderButton({ onOpen }: { onOpen: () => void }) {
  return (
    <div className="models__add">
      <Button variant="primary" className="models__add-button" onClick={onOpen}>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.4"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
        {MODELS_TEXTS.addProvider}
      </Button>
    </div>
  );
}

function WhoRowView({ row }: { row: WhoRow }) {
  return (
    <tr className="models-table__row">
      <th scope="row" className="models-table__job">
        {row.title}
      </th>
      <td>{row.model}</td>
      <td>{row.backup}</td>
      <td>
        <span className={row.warning ? 'models__note models__note--warning' : 'models__note'}>
          {row.note}
        </span>
      </td>
    </tr>
  );
}

/** One cell of the tools table: a check with its word, a dash with its word, or a qualifier text. */
function ToolCellView({ cell }: { cell: ToolCell }) {
  if (cell.kind === 'yes') {
    return (
      <span className="models__check">
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          aria-hidden="true"
        >
          <path d="M5 12l5 5 9-10" />
        </svg>
        <span className="sr-only">Yes</span>
      </span>
    );
  }
  if (cell.kind === 'none') {
    return (
      <span className="models__dash">
        <span aria-hidden="true">—</span>
        <span className="sr-only">No</span>
      </span>
    );
  }
  return <span className="models__note">{cell.text}</span>;
}

function ToolRowView({ row }: { row: ToolRow }) {
  return (
    <tr className="models-table__row">
      <th scope="row" className="models-table__job">
        {row.label}
      </th>
      <td>
        <ToolCellView cell={row.cells.planner} />
      </td>
      <td>
        <ToolCellView cell={row.cells.writer} />
      </td>
      <td>
        <ToolCellView cell={row.cells.reviewer} />
      </td>
      <td>
        <ToolCellView cell={row.cells.reader} />
      </td>
    </tr>
  );
}

/** The two tabs of the page (p9-usage-page-and-budgets, G5): the providers, and the usage and budgets. */
export type ModelsTab = 'providers' | 'usage';

export interface ModelsViewProps {
  state: ModelsState;
  /** Opens the Add a self-hosted server wizard. */
  onAddServer?: () => void;
  /** Opens the Add provider dialog. */
  onAddProvider?: () => void;
  /** Opens the Remove confirmation of a provider. */
  onRemove?: (provider: { id: string; name: string }) => void;
  /** Opens step 3, Test and assign, for a saved provider (p8-test-and-assign, G7). */
  onTest?: (provider: { id: string; name: string }) => void;
  /** The open tab. Unset is the providers tab. */
  tab?: ModelsTab;
  /** Picks a tab. Unset means the tabs are shown but cannot be picked. */
  onTab?: (tab: ModelsTab) => void;
  /** The Usage and budgets tab's content, shown in place of the providers when that tab is open. */
  usage?: ReactNode;
}

/** The page as it draws from a state. Pure apart from the ids the controls use. */
export function ModelsView({
  state,
  onAddServer,
  onAddProvider,
  onRemove,
  onTest,
  tab = 'providers',
  onTab,
  usage,
}: ModelsViewProps) {
  const { snapshot, failed } = state;
  const cards = snapshot === null ? [] : providerCards(snapshot.providers, snapshot.offline);
  const rows = snapshot === null ? [] : whoDoesWhat(snapshot);
  const tools = toolRows();
  const tabClass = (which: ModelsTab): string =>
    which === tab ? 'models__tab' : 'models__tab models__tab--other';

  return (
    <section className="models" aria-labelledby="models-title">
      <header className="models__header">
        <div className="models__intro">
          <h1 id="models-title" className="models__title">
            {MODELS_TEXTS.title}
          </h1>
          <p className="models__subtitle">{MODELS_TEXTS.subtitle}</p>
        </div>
        {tab === 'providers' ? (
          <AddProviderButton onOpen={onAddProvider ?? (() => undefined)} />
        ) : null}
      </header>

      <nav aria-label="Settings sections" className="models__tabs">
        <button
          type="button"
          className={tabClass('providers')}
          aria-current={tab === 'providers' ? 'page' : undefined}
          onClick={() => onTab?.('providers')}
        >
          {MODELS_TEXTS.tab}
        </button>
        <button
          type="button"
          className={tabClass('usage')}
          aria-current={tab === 'usage' ? 'page' : undefined}
          onClick={() => onTab?.('usage')}
        >
          {USAGE_TEXTS.tab}
        </button>
      </nav>

      {tab === 'usage' ? (
        (usage ?? null)
      ) : (
        <>
          {failed ? (
            <p role="alert" className="models__alert">
              {MODELS_TEXTS.failed}
            </p>
          ) : null}

          <section className="models__section" aria-labelledby="models-providers">
            <div className="models__heading">
              <h2 id="models-providers" className="models__section-title">
                {MODELS_TEXTS.providers}
              </h2>
              {snapshot === null ? null : (
                <span className="models__count">
                  {connectedText(connectedCount(snapshot.providers, snapshot.offline))}
                </span>
              )}
            </div>
            <div className="models__cards">
              {cards.map((card) => (
                <ProviderCard
                  key={card.id}
                  card={card}
                  onTest={onTest ?? (() => undefined)}
                  onRemove={onRemove ?? (() => undefined)}
                />
              ))}
              <AddServerCard onOpen={onAddServer ?? (() => undefined)} />
            </div>
          </section>

          <section className="models__section" aria-labelledby="models-who">
            <div className="models__heading">
              <h2 id="models-who" className="models__section-title">
                {MODELS_TEXTS.whoDoesWhat}
              </h2>
              <span className="models__hint">{MODELS_TEXTS.whoHint}</span>
            </div>
            {snapshot === null ? (
              failed ? null : (
                <Skeleton label={MODELS_TEXTS.loading} shape="row" count={2} />
              )
            ) : (
              <div className="models__table-wrap">
                <table className="models-table models-table--who">
                  <caption className="sr-only">{MODELS_TEXTS.whoDoesWhat}</caption>
                  <thead>
                    <tr>
                      <th scope="col">Job</th>
                      <th scope="col">Model</th>
                      <th scope="col">If it fails</th>
                      <th scope="col">Notes</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <WhoRowView key={row.job} row={row} />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="models__section" aria-labelledby="models-tools">
            <div className="models__heading">
              <h2 id="models-tools" className="models__section-title">
                {MODELS_TEXTS.canDo}
              </h2>
              <span className="models__hint">{MODELS_TEXTS.canDoHint}</span>
            </div>
            <div className="models__table-wrap">
              <table className="models-table models-table--tools">
                <caption className="sr-only">{MODELS_TEXTS.canDo}</caption>
                <thead>
                  <tr>
                    <th scope="col">Tool</th>
                    <th scope="col">Plans</th>
                    <th scope="col">Writes code</th>
                    <th scope="col">Reviews</th>
                    <th scope="col">Reads big files</th>
                  </tr>
                </thead>
                <tbody>
                  {tools.map((row) => (
                    <ToolRowView key={row.label} row={row} />
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </section>
  );
}

/**
 * The page. It reads the overview when it opens and applies each push of the store. A read that was started before a push
 * is stale: its answer is dropped, so an older overview never replaces a newer one.
 */
export interface ModelsPageProps {
  /** Reports the title bar's last crumb while the wizard or step 3 is open, or null (p8-test-and-assign). */
  onCrumb?: (crumb: string | null) => void;
  /**
   * The open tab, when the app shell holds it (p9-usage-page-and-budgets, G8: the warning bar opens the usage tab). Unset, the
   * page keeps the tab itself.
   */
  tab?: ModelsTab;
  /** Told each time a tab is picked. */
  onTab?: (tab: ModelsTab) => void;
}

export function ModelsPage({ onCrumb, tab: tabProp, onTab }: ModelsPageProps = {}) {
  const [state, setState] = useState<ModelsState>(EMPTY_MODELS_STATE);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  // The open tab (p9-usage-page-and-budgets, G5). The usage tab reads its own figures when it opens.
  const [ownTab, setOwnTab] = useState<ModelsTab>('providers');
  const tab = tabProp ?? ownTab;
  const pickTab = (next: ModelsTab) => {
    setOwnTab(next);
    onTab?.(next);
  };
  // Step 3, Test and assign, for one saved provider. Reached from the wizard's Next, or from a card's Test models.
  const [testing, setTesting] = useState<{
    id: string;
    name: string;
    fromWizard: boolean;
  } | null>(null);
  const gate = useRef(createLatestGate());

  // The title bar's last crumb: "Add server" through the wizard and its step 3 (the design's breadcrumb), and "Test models"
  // for a provider card's step 3. The crumb is cleared when the page closes.
  const crumb =
    wizardOpen || (testing !== null && testing.fromWizard)
      ? 'Add server'
      : testing !== null
        ? 'Test models'
        : null;
  useEffect(() => {
    onCrumb?.(crumb);
  }, [crumb, onCrumb]);
  useEffect(() => () => onCrumb?.(null), [onCrumb]);

  useEffect(() => {
    const read = () => {
      const request = gate.current.next();
      window.harness.models.overview().then(
        (snapshot) => {
          if (gate.current.isLatest(request)) setState((prev) => applySnapshot(prev, snapshot));
        },
        () => {
          if (gate.current.isLatest(request)) setState((prev) => applyFailure(prev));
        },
      );
    };
    read();
    return window.harness.models.onChanged((snapshot) => {
      gate.current.next();
      setState((prev) => applySnapshot(prev, snapshot));
    });
  }, []);

  // The page shows the overview, or the Add a self-hosted server wizard in its place (p8-add-server, G1). The Add provider
  // dialog and the Remove confirmation are modals over the overview (G3, G4).
  // Step 2's Next saves the server and opens step 3 for it; the page then shows step 3 in place of the overview.
  if (wizardOpen) {
    return (
      <AddServerWizard
        onDone={() => setWizardOpen(false)}
        onSaved={(saved) => {
          setWizardOpen(false);
          setTesting({ id: saved.id, name: saved.name, fromWizard: true });
        }}
      />
    );
  }
  if (testing !== null) {
    return (
      <TestAssign
        provider={{ id: testing.id, name: testing.name }}
        fromWizard={testing.fromWizard}
        snapshot={state.snapshot}
        onBack={() => setTesting(null)}
        onSaved={() => setTesting(null)}
      />
    );
  }
  return (
    <>
      <ModelsView
        state={state}
        onAddServer={() => setWizardOpen(true)}
        onAddProvider={() => setAdding(true)}
        onRemove={(provider) => setRemoving(provider)}
        onTest={(provider) => setTesting({ ...provider, fromWizard: false })}
        tab={tab}
        onTab={pickTab}
        usage={<UsagePage />}
      />
      {adding ? <AddProviderDialog onDone={() => setAdding(false)} /> : null}
      {removing === null ? null : (
        <RemoveProviderDialog
          key={removing.id}
          provider={removing}
          onDone={() => setRemoving(null)}
        />
      )}
    </>
  );
}
