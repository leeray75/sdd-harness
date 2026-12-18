import { useEffect, useRef, useState } from 'react';
import { Button } from '../components/Button';
import { Skeleton } from '../components/Skeleton';
import { createLatestGate } from '../projects/view';
import { announce } from '../shell/announcer';
import type { PilotView } from '../../shared/pilot-metrics';
import {
  baselineFieldOf,
  baselineFieldTextOf,
  PILOT_TEXTS,
  periodTextOf,
  wordClassOf,
} from './pilot-view';

// The Pilot metrics section at the end of the Usage and budgets tab (p9-pilot-metrics, AC5, AC9, AC10, D73). It reads the
// record through the bridge when it opens and after each change of the record, keeps the last figures on a failed read, and
// announces each save and export through the announcer (D72). A cancelled export writes nothing and says nothing.

export function PilotSection() {
  const [view, setView] = useState<PilotView | null>(null);
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const gate = useRef(createLatestGate());
  const seeded = useRef(false);

  useEffect(() => {
    const read = () => {
      const request = gate.current.next();
      window.harness.pilot.read().then(
        (answer) => {
          if (!gate.current.isLatest(request)) return;
          if (answer.ok) {
            setView(answer.view);
            setFailed(false);
            // The field takes the saved baseline once, so a later change does not overwrite what the user types.
            if (!seeded.current) {
              seeded.current = true;
              setDraft(baselineFieldTextOf(answer.view.baselineHours));
            }
          } else {
            setFailed(true);
          }
        },
        () => {
          if (gate.current.isLatest(request)) setFailed(true);
        },
      );
    };
    read();
    return window.harness.pilot.onChanged(read);
  }, []);

  /** Saves the baseline the field holds, or clears it when the field is empty (AC5). */
  const saveBaseline = () => {
    const reading = baselineFieldOf(draft);
    if (!reading.ok) {
      setNotice(reading.reason);
      return;
    }
    setBusy(true);
    window.harness.pilot.saveBaseline(reading.hours).then(
      (result) => {
        setBusy(false);
        if (result.ok) {
          const text =
            reading.hours === null ? PILOT_TEXTS.baselineCleared : PILOT_TEXTS.baselineSaved;
          setNotice(text);
          announce(text);
        } else {
          setNotice(result.reason);
        }
      },
      () => {
        setBusy(false);
        setNotice(PILOT_TEXTS.failed);
      },
    );
  };

  /** Opens the save dialog through main. A cancel is silent; a saved file or a failure is announced (AC10). */
  const exportReport = () => {
    setBusy(true);
    window.harness.pilot.exportReport().then(
      (result) => {
        setBusy(false);
        if (!result.ok) {
          setNotice(result.reason);
          announce(result.reason);
        } else if (result.saved) {
          setNotice(PILOT_TEXTS.exported);
          announce(PILOT_TEXTS.exported);
        } else {
          setNotice(null);
        }
      },
      () => {
        setBusy(false);
        setNotice(PILOT_TEXTS.failed);
      },
    );
  };

  return (
    <section className="models__section" aria-labelledby="usage-pilot">
      <div className="models__heading">
        <h2 id="usage-pilot" className="models__section-title">
          {PILOT_TEXTS.heading}
        </h2>
        <span className="models__hint">{view === null ? '' : periodTextOf(view)}</span>
      </div>
      <p className="models__hint">{PILOT_TEXTS.note}</p>
      {failed ? (
        <p role="alert" className="usage__alert-text">
          {PILOT_TEXTS.failed}
        </p>
      ) : null}
      {view === null && !failed ? <Skeleton label={PILOT_TEXTS.loading} shape="card" /> : null}
      {view === null ? null : (
        <div className="models__table-wrap">
          <table className="models-table usage__table usage__table--pilot">
            <caption className="sr-only">{PILOT_TEXTS.heading}</caption>
            <thead>
              <tr>
                <th scope="col">{PILOT_TEXTS.metric}</th>
                <th scope="col">{PILOT_TEXTS.value}</th>
                <th scope="col">{PILOT_TEXTS.target}</th>
                <th scope="col">{PILOT_TEXTS.result}</th>
              </tr>
            </thead>
            <tbody>
              {view.rows.map((row) => (
                <tr key={row.number} className="models-table__row">
                  <th scope="row">{row.label}</th>
                  <td>
                    {row.value}
                    {row.detail === '' ? null : <span className="usage__sub">{row.detail}</span>}
                  </td>
                  <td>{row.target}</td>
                  <td>
                    <span className={wordClassOf(row.word)}>{row.word}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="usage__period">
        <label htmlFor="pilot-baseline" className="usage__label">
          {PILOT_TEXTS.baseline}
        </label>
        <input
          id="pilot-baseline"
          className="usage__select"
          type="text"
          inputMode="decimal"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
        />
        <Button size="small" variant="secondary" busy={busy} onClick={saveBaseline}>
          {PILOT_TEXTS.saveBaseline}
        </Button>
        <Button
          size="small"
          variant="ghost"
          busy={busy}
          onClick={() => {
            setDraft('');
            setNotice(null);
            window.harness.pilot.saveBaseline(null).then((result) => {
              if (result.ok) {
                setNotice(PILOT_TEXTS.baselineCleared);
                announce(PILOT_TEXTS.baselineCleared);
              } else {
                setNotice(result.reason);
              }
            });
          }}
        >
          {PILOT_TEXTS.clearBaseline}
        </Button>
      </div>
      {notice === null ? null : (
        <p role="status" className="usage__note">
          {notice}
        </p>
      )}
      <div>
        <Button variant="secondary" size="small" busy={busy} onClick={exportReport}>
          {PILOT_TEXTS.exportButton}
        </Button>
      </div>
    </section>
  );
}
