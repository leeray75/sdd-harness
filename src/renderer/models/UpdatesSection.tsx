import { useState } from 'react';
import { Button } from '../components/Button';
import { lastCheckedTextOf, type UpdateResult } from '../../shared/app-update';
import { StatusLine } from '../shell/StatusLine';
import { useUpdateCheck, useUpdateSnapshot } from '../shell/use-update';
import './UpdatesSection.css';

// The Updates section of the Usage and budgets tab (p9-auto-update, G5, AC7), beside the Pilot section. It shows the current
// version, the time of the last check (or "Not checked yet"), a real checkbox for the automatic check, and Check now. The
// checkbox and the button go through the bridge; main checks each request, and the result shows in the status line.

/** The fixed text when a call throws. */
const FAILED_TEXT = 'The action failed.';

async function guarded(call: () => Promise<UpdateResult>): Promise<UpdateResult> {
  try {
    return await call();
  } catch {
    return { ok: false, reason: FAILED_TEXT };
  }
}

export function UpdatesSection() {
  const snapshot = useUpdateSnapshot();
  const check = useUpdateCheck(snapshot);
  const [notice, setNotice] = useState<string | null>(null);
  // The value the user just chose. A controlled checkbox would snap back to the old value until main's push arrives,
  // so the box shows the choice at once; a refused save clears it and the box shows the saved value again.
  const [chosen, setChosen] = useState<boolean | null>(null);

  async function setAutoCheck(value: boolean) {
    setNotice(null);
    setChosen(value);
    const result = await guarded(() => window.harness.update.setAutoCheck(value));
    if (!result.ok) {
      setChosen(null);
      setNotice(result.reason);
    }
  }

  const autoCheckShown = chosen ?? snapshot?.autoCheck ?? true;

  return (
    <section className="models__section" aria-labelledby="usage-updates">
      <div className="models__heading">
        <h2 id="usage-updates" className="models__section-title">
          Updates
        </h2>
      </div>
      <p className="models__hint">
        SDD Harness checks the public GitHub Releases for a newer published version.
      </p>
      <div className="updates__row">
        <span className="updates__version">
          {snapshot === null ? '' : `Version ${snapshot.currentVersion}`}
        </span>
        <span className="models__hint">
          {lastCheckedTextOf(snapshot === null ? null : snapshot.lastCheckedAt)}
        </span>
      </div>
      <div className="updates__row">
        <label className="updates__check">
          <input
            type="checkbox"
            checked={autoCheckShown}
            disabled={snapshot === null}
            onChange={(event) => void setAutoCheck(event.currentTarget.checked)}
          />
          <span>Check for updates automatically</span>
        </label>
        <Button variant="secondary" size="small" onClick={() => check.check()}>
          Check now
        </Button>
      </div>
      <StatusLine text={notice ?? check.status} tag="p" className="models__hint" />
    </section>
  );
}
