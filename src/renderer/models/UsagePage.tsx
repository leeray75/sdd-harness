import { useEffect, useRef, useState } from 'react';
import { Button } from '../components/Button';
import { Skeleton } from '../components/Skeleton';
import { createLatestGate } from '../projects/view';
import {
  priceText,
  PERIOD_THIS_MONTH,
  totalLineText,
  type BudgetRow,
  type PriceRow,
  type UsagePageView,
  type UsageRow,
} from '../../shared/usage-page';
import type { SettingsResult } from '../../shared/usage-settings';
import {
  applyAnswer,
  applyFailure,
  applyPeriod,
  createThrottle,
  EMPTY_USAGE_STATE,
  featureRowsShown,
  periodOptionsOf,
  USAGE_READ_GAP_MS,
  USAGE_TEXTS,
  type UsageDialog,
  type UsageState,
} from './usage-view';
import { UsageDialogHost } from './UsageDialogs';
import { PilotSection } from './PilotSection';
import { UpdatesSection } from './UpdatesSection';
import './UsagePage.css';

/** A dash for a level that has none (a private server, or no budget), and for a price that is not known. */
const NO_LEVEL = '—';

/** The fixed text of a save that the window could not complete (G7). */
const SAVE_FAILED = 'The change could not be saved; nothing was changed.';

// The Usage and budgets tab (p9-usage-page-and-budgets, G5, G9, G10). The panel draws from a state and holds no reads; the
// page below it reads when it opens, when the period changes and after a push (at most once a second, and once after the last
// push), and an older answer never replaces a newer one.

export interface UsagePanelProps {
  state: UsageState;
  onPeriod: (period: string) => void;
  onShowAll: () => void;
  onRetry: () => void;
  /** Set a budget, or change one: `row.budgetCents` tells which. */
  onBudget: (row: BudgetRow) => void;
  onRemoveBudget: (row: BudgetRow) => void;
  onEditPrice: (row: PriceRow) => void;
  onAddPrice: () => void;
  onUseList: (row: PriceRow) => void;
  onRemovePrice: (row: PriceRow) => void;
}

/** The levels' classes: each is told by its word as well as its colour (AC10). */
function levelClass(row: BudgetRow): string {
  return `usage__level usage__level--${row.level}`;
}

/** The three tables' rows, one table each. The feature table can be cut to its first rows. */
function UsageTableView({
  caption,
  rows,
  more,
  onShowAll,
}: {
  caption: string;
  rows: readonly UsageRow[];
  more?: boolean;
  onShowAll?: () => void;
}) {
  return (
    <>
      <div className="models__table-wrap">
        <table className="models-table usage__table">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              <th scope="col">{USAGE_TEXTS.name}</th>
              <th scope="col">{USAGE_TEXTS.tokens}</th>
              <th scope="col">{USAGE_TEXTS.cost}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.key} className="models-table__row">
                <th scope="row">
                  {row.label}
                  {row.sub === null ? null : <span className="usage__sub">{row.sub}</span>}
                </th>
                <td>{row.tokensText}</td>
                <td>{row.costText}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {more === true && onShowAll !== undefined ? (
        <div>
          <Button variant="ghost" size="small" onClick={onShowAll}>
            {USAGE_TEXTS.showAll}
          </Button>
        </div>
      ) : null}
    </>
  );
}

/** One provider's row of the Monthly budgets section (G3, G5). */
function BudgetRowView({
  row,
  onBudget,
  onRemoveBudget,
}: {
  row: BudgetRow;
  onBudget: (row: BudgetRow) => void;
  onRemoveBudget: (row: BudgetRow) => void;
}) {
  const hasBudget = row.budgetCents !== null;
  return (
    <tr className="models-table__row">
      <th scope="row">{row.name}</th>
      <td>
        {row.spentText}
        {row.unpricedText === null ? null : <span className="usage__sub">{row.unpricedText}</span>}
      </td>
      <td>{row.budgetText}</td>
      <td>
        {row.levelText === null ? (
          NO_LEVEL
        ) : (
          <span className={levelClass(row)}>{`${row.percentText ?? ''} · ${row.levelText}`}</span>
        )}
      </td>
      <td>
        {row.canBudget ? (
          <span className="usage__actions">
            <Button size="small" variant="secondary" onClick={() => onBudget(row)}>
              {hasBudget ? USAGE_TEXTS.changeBudget : USAGE_TEXTS.setBudget}
              <span className="sr-only"> for {row.name}</span>
            </Button>
            {hasBudget ? (
              <Button size="small" variant="ghost" onClick={() => onRemoveBudget(row)}>
                {USAGE_TEXTS.removeBudget}
                <span className="sr-only"> the budget of {row.name}</span>
              </Button>
            ) : null}
          </span>
        ) : null}
      </td>
    </tr>
  );
}

/** One price row (G5). */
function PriceRowView({
  row,
  onEdit,
  onUseList,
  onRemove,
}: {
  row: PriceRow;
  onEdit: (row: PriceRow) => void;
  onUseList: (row: PriceRow) => void;
  onRemove: (row: PriceRow) => void;
}) {
  const cell = (value: number | undefined): string =>
    value === undefined ? '—' : priceText(value);
  return (
    <tr className="models-table__row">
      <th scope="row">{row.key}</th>
      <td>{cell(row.prices?.input)}</td>
      <td>{cell(row.prices?.output)}</td>
      <td>{cell(row.prices?.cacheRead)}</td>
      <td>{cell(row.prices?.cacheWrite)}</td>
      <td>
        {row.sourceText}
        {row.longPromptText === null ? null : (
          <span className="usage__sub">{row.longPromptText}</span>
        )}
      </td>
      <td>
        <span className="usage__actions">
          <Button size="small" variant="secondary" onClick={() => onEdit(row)}>
            {USAGE_TEXTS.editPrice}
            <span className="sr-only"> the price of {row.key}</span>
          </Button>
          {row.canUseList ? (
            <Button size="small" variant="ghost" onClick={() => onUseList(row)}>
              {USAGE_TEXTS.useList}
              <span className="sr-only"> for {row.key}</span>
            </Button>
          ) : null}
          {row.canRemove ? (
            <Button size="small" variant="ghost" onClick={() => onRemove(row)}>
              {USAGE_TEXTS.removePrice}
              <span className="sr-only"> for {row.key}</span>
            </Button>
          ) : null}
        </span>
      </td>
    </tr>
  );
}

/** The tab's content: the period, the budgets, the three tables and the prices. Pure: it draws from the state. */
export function UsagePanel({
  state,
  onPeriod,
  onShowAll,
  onRetry,
  onBudget,
  onRemoveBudget,
  onEditPrice,
  onAddPrice,
  onUseList,
  onRemovePrice,
}: UsagePanelProps) {
  const view: UsagePageView | null = state.view;
  const features = view === null ? null : featureRowsShown(view.tables.feature, state.showAll);
  return (
    <div className="usage">
      <div className="usage__period">
        <label htmlFor="usage-period" className="usage__label">
          {USAGE_TEXTS.period}
        </label>
        <select
          id="usage-period"
          className="usage__select"
          value={state.period}
          onChange={(event) => onPeriod(event.target.value)}
        >
          {periodOptionsOf(view).map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
        {view === null ? null : (
          <span className="usage__total" aria-live="polite">
            {totalLineText(view)}
          </span>
        )}
      </div>
      {view === null ? null : <p className="usage__note">{view.note}</p>}

      {state.notice === null ? null : (
        <p role="alert" className="usage__alert-text">
          {state.notice}
        </p>
      )}
      {state.failed ? (
        <div role="alert" className="usage__alert">
          <p className="usage__alert-text">{USAGE_TEXTS.failed}</p>
          <Button variant="secondary" size="small" onClick={onRetry}>
            {USAGE_TEXTS.tryAgain}
          </Button>
        </div>
      ) : null}
      {view === null && !state.failed ? (
        <Skeleton label={USAGE_TEXTS.loading} shape="card" />
      ) : null}

      {view === null ? null : (
        <section className="models__section" aria-labelledby="usage-budgets">
          <div className="models__heading">
            <h2 id="usage-budgets" className="models__section-title">
              {USAGE_TEXTS.budgets}
            </h2>
            <span className="models__hint">{view.budgetMonth}</span>
          </div>
          {view.hasProviders ? (
            <div className="models__table-wrap">
              <table className="models-table usage__table usage__table--budgets">
                <caption className="sr-only">{USAGE_TEXTS.budgets}</caption>
                <thead>
                  <tr>
                    <th scope="col">Provider</th>
                    <th scope="col">{USAGE_TEXTS.spent}</th>
                    <th scope="col">{USAGE_TEXTS.budget}</th>
                    <th scope="col">{USAGE_TEXTS.used}</th>
                    <th scope="col">{USAGE_TEXTS.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {view.budgets.map((row) => (
                    <BudgetRowView
                      key={row.providerId}
                      row={row}
                      onBudget={onBudget}
                      onRemoveBudget={onRemoveBudget}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="models__hint">{USAGE_TEXTS.budgetsEmpty}</p>
          )}
        </section>
      )}

      {view === null ? null : view.noRecords ? (
        <p className="usage__empty">{USAGE_TEXTS.noRecords}</p>
      ) : (
        <>
          <section className="models__section" aria-labelledby="usage-by-feature">
            <h2 id="usage-by-feature" className="models__section-title">
              {USAGE_TEXTS.byFeature}
            </h2>
            <UsageTableView
              caption={USAGE_TEXTS.byFeature}
              rows={features?.rows ?? []}
              more={features?.more}
              onShowAll={onShowAll}
            />
          </section>
          <section className="models__section" aria-labelledby="usage-by-job">
            <h2 id="usage-by-job" className="models__section-title">
              {USAGE_TEXTS.byJob}
            </h2>
            <UsageTableView caption={USAGE_TEXTS.byJob} rows={view.tables.job} />
          </section>
          <section className="models__section" aria-labelledby="usage-by-model">
            <h2 id="usage-by-model" className="models__section-title">
              {USAGE_TEXTS.byModel}
            </h2>
            <UsageTableView caption={USAGE_TEXTS.byModel} rows={view.tables.model} />
          </section>
        </>
      )}

      {view === null ? null : (
        <section className="models__section" aria-labelledby="usage-prices">
          <div className="models__heading">
            <h2 id="usage-prices" className="models__section-title">
              {USAGE_TEXTS.prices}
            </h2>
            <span className="models__hint">{USAGE_TEXTS.perMillion}</span>
          </div>
          {view.prices.length === 0 ? (
            <p className="models__hint">{USAGE_TEXTS.pricesEmpty}</p>
          ) : (
            <div className="models__table-wrap">
              <table className="models-table usage__table usage__table--prices">
                <caption className="sr-only">{USAGE_TEXTS.prices}</caption>
                <thead>
                  <tr>
                    <th scope="col">{USAGE_TEXTS.model}</th>
                    <th scope="col">{USAGE_TEXTS.input}</th>
                    <th scope="col">{USAGE_TEXTS.output}</th>
                    <th scope="col">{USAGE_TEXTS.cacheRead}</th>
                    <th scope="col">{USAGE_TEXTS.cacheWrite}</th>
                    <th scope="col">{USAGE_TEXTS.source}</th>
                    <th scope="col">{USAGE_TEXTS.actions}</th>
                  </tr>
                </thead>
                <tbody>
                  {view.prices.map((row) => (
                    <PriceRowView
                      key={row.key}
                      row={row}
                      onEdit={onEditPrice}
                      onUseList={onUseList}
                      onRemove={onRemovePrice}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <div>
            <Button variant="secondary" size="small" onClick={onAddPrice}>
              {USAGE_TEXTS.addPrice}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}

/**
 * The stateful tab. It reads the figures when it opens, when the period changes and after each push, and drops an answer
 * that a newer read has overtaken (G9).
 */
export function UsagePage() {
  const [state, setState] = useState<UsageState>(EMPTY_USAGE_STATE);
  const periodRef = useRef(PERIOD_THIS_MONTH);
  const gate = useRef(createLatestGate());

  useEffect(() => {
    const read = () => {
      const request = gate.current.next();
      window.harness.usage.page(periodRef.current).then(
        (answer) => {
          if (gate.current.isLatest(request)) setState((prev) => applyAnswer(prev, answer));
        },
        () => {
          if (gate.current.isLatest(request)) setState((prev) => applyFailure(prev));
        },
      );
    };
    const throttle = createThrottle(read, USAGE_READ_GAP_MS);
    read();
    const stop = window.harness.usage.onPageChanged(() => throttle.call());
    return () => {
      stop();
      throttle.cancel();
    };
  }, []);

  const choosePeriod = (period: string) => {
    periodRef.current = period;
    setState((prev) => applyPeriod(prev, period));
    const request = gate.current.next();
    window.harness.usage.page(period).then(
      (answer) => {
        if (gate.current.isLatest(request)) setState((prev) => applyAnswer(prev, answer));
      },
      () => {
        if (gate.current.isLatest(request)) setState((prev) => applyFailure(prev));
      },
    );
  };

  /** A change that acts at once (G7): a refusal shows its fixed reason and changes nothing. The pushed page reads again. */
  const acts = (change: Promise<SettingsResult>) => {
    // A new act clears the reason of the last one, so an old refusal does not stay on the page (R1-3).
    setState((prev) => ({ ...prev, notice: null }));
    change.then(
      (result) => {
        if (!result.ok) setState((prev) => ({ ...prev, notice: result.reason }));
      },
      () => setState((prev) => ({ ...prev, notice: SAVE_FAILED })),
    );
  };

  const closeDialog = () => setState((prev) => ({ ...prev, dialog: null }));
  /** Opens a dialog; the reason of an earlier act is cleared with it (R1-3). */
  const openDialog = (dialog: UsageDialog) =>
    setState((prev) => ({ ...prev, notice: null, dialog }));
  return (
    <>
      <UsagePanel
        state={state}
        onPeriod={choosePeriod}
        onShowAll={() => setState((prev) => ({ ...prev, showAll: true }))}
        onRetry={() => choosePeriod(periodRef.current)}
        onBudget={(row) =>
          openDialog({
            kind: 'set-budget',
            providerId: row.providerId,
            name: row.name,
            cents: row.budgetCents,
          })
        }
        onRemoveBudget={(row) => acts(window.harness.usage.removeBudget(row.providerId))}
        onEditPrice={(row) => openDialog({ kind: 'edit-price', row })}
        onAddPrice={() => openDialog({ kind: 'add-price' })}
        onUseList={(row) => acts(window.harness.usage.resetPrice(row.key))}
        onRemovePrice={(row) => acts(window.harness.usage.resetPrice(row.key))}
      />
      {state.dialog === null ? null : (
        <UsageDialogHost dialog={state.dialog} onDone={closeDialog} />
      )}
      <PilotSection />
      <UpdatesSection />
    </>
  );
}
