import { useEffect, useId, useRef, useState } from 'react';
import { Button } from '../components/Button';
import { createLatestGate } from '../projects/view';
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
  ADD_REASON,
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

function ProviderCard({ card }: { card: ProviderCardView }) {
  return (
    <article className="models-card" aria-label={card.name}>
      <div className="models-card__top">
        <span className="models-card__name">{card.name}</span>
        <StatusChip card={card} />
      </div>
      {card.address !== null ? <span className="models-card__address">{card.address}</span> : null}
      <span className="models-card__facts">{card.facts}</span>
    </article>
  );
}

/** The disabled "Add a self-hosted server" card: a real button, with its reason as its title and description. */
function AddServerCard() {
  const descriptionId = useId();
  return (
    <div className="models-add">
      <button
        type="button"
        className="models-add-card"
        disabled
        title={ADD_REASON}
        aria-describedby={descriptionId}
      >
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
      <span id={descriptionId} className="sr-only">
        {ADD_REASON}
      </span>
    </div>
  );
}

/** The disabled "Add provider" button in the header (the D46 pattern). */
function AddProviderButton() {
  const descriptionId = useId();
  return (
    <div className="models__add">
      <Button
        variant="primary"
        className="models__add-button"
        disabled
        title={ADD_REASON}
        aria-describedby={descriptionId}
      >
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
      <span id={descriptionId} className="sr-only">
        {ADD_REASON}
      </span>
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

export interface ModelsViewProps {
  state: ModelsState;
}

/** The page as it draws from a state. Pure apart from the disabled controls' ids. */
export function ModelsView({ state }: ModelsViewProps) {
  const { snapshot, failed } = state;
  const cards = snapshot === null ? [] : providerCards(snapshot.providers);
  const rows = snapshot === null ? [] : whoDoesWhat(snapshot);
  const tools = toolRows();

  return (
    <section className="models" aria-labelledby="models-title">
      <header className="models__header">
        <div className="models__intro">
          <h1 id="models-title" className="models__title">
            {MODELS_TEXTS.title}
          </h1>
          <p className="models__subtitle">{MODELS_TEXTS.subtitle}</p>
        </div>
        <AddProviderButton />
      </header>

      <nav aria-label="Settings sections" className="models__tabs">
        <button type="button" className="models__tab" aria-current="page">
          {MODELS_TEXTS.tab}
        </button>
      </nav>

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
              {connectedText(connectedCount(snapshot.providers))}
            </span>
          )}
        </div>
        <div className="models__cards">
          {cards.map((card) => (
            <ProviderCard key={card.id} card={card} />
          ))}
          <AddServerCard />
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
            <p role="status" className="models__loading">
              {MODELS_TEXTS.loading}
            </p>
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
    </section>
  );
}

/**
 * The page. It reads the overview when it opens and applies each push of the store. A read that was started before a push
 * is stale: its answer is dropped, so an older overview never replaces a newer one.
 */
export function ModelsPage() {
  const [state, setState] = useState<ModelsState>(EMPTY_MODELS_STATE);
  const gate = useRef(createLatestGate());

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

  return <ModelsView state={state} />;
}
