import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createBudgetWatch, type BudgetWatch } from '../../src/main/usage/budgets';
import {
  createUsageStore,
  type UsageRead,
  type UsageReadOptions,
} from '../../src/main/usage/store';
import type { ModelProvider } from '../../src/shared/models-overview';
import type { RequestRecord, UsageRecord } from '../../src/shared/usage';
import type { BudgetWarning, PageBudget } from '../../src/shared/usage-page';

// The budget watch (p9-usage-page-and-budgets, G4, AC5). A fake store holds its first read open and takes the snapshot when
// the read's turn comes, as the real store does, so a batch written during the read can be checked on its own (no timers).

const HOSTED = '5b2c9f7e-1d2a-4b3c-8d4e-0f1a2b3c4d5e';
const JUNE = new Date(2026, 5, 15, 12).getTime();
const JULY = new Date(2026, 6, 1, 0, 0, 0, 0).getTime();
const DOLLAR = 1_000_000_000; // billionths

function req(cost: number | null, over: Partial<RequestRecord> = {}): RequestRecord {
  return {
    kind: 'request',
    at: JUNE,
    project: '0b8c1d2e-3f4a-4b5c-8d6e-7f8091a2b3c4',
    feature: 'p9-demo',
    session: null,
    build: null,
    job: 'writer',
    providerId: HOSTED,
    providerKind: 'hosted',
    model: 'gpt-4o',
    inputTokens: 1000,
    outputTokens: 0,
    cacheReadTokens: 0,
    cacheWriteTokens: 0,
    cost,
    ...over,
  };
}

interface FakeStore {
  files: UsageRecord[];
  reads: number;
  /** Holds the next read open until `release` is called. */
  hold(): void;
  release(): void;
  /** Makes the next read fail. */
  failNext(): void;
  read(options?: UsageReadOptions): Promise<UsageRead>;
}

function fakeStore(initial: UsageRecord[]): FakeStore {
  const files = [...initial];
  let gate: Promise<void> = Promise.resolve();
  let open: () => void = () => undefined;
  let failures = 0;
  const store: FakeStore = {
    files,
    reads: 0,
    hold() {
      gate = new Promise<void>((resolve) => {
        open = resolve;
      });
    },
    release() {
      open();
    },
    failNext() {
      failures = 1;
    },
    read(options) {
      store.reads += 1;
      // The snapshot is taken when the read's turn comes: every batch written so far is in it, and none written later.
      options?.onSnapshot?.();
      const snapshot = [...files];
      const fail = failures > 0;
      if (fail) failures -= 1;
      return gate.then(() => {
        if (fail) throw new Error('the file could not be read');
        return { records: snapshot, skipped: 0 };
      });
    },
  };
  return store;
}

interface Harness {
  store: FakeStore;
  watch: BudgetWatch;
  sent: BudgetWarning[][];
  logs: string[];
  setNow(at: number): void;
  setBudget(cents: number | null): void;
  setProviders(list: ModelProvider[]): void;
  write(records: UsageRecord[]): void;
}

function harness(initial: UsageRecord[], budgetCents: number | null = 100): Harness {
  const store = fakeStore(initial);
  let now = JUNE;
  let budgets: PageBudget[] =
    budgetCents === null ? [] : [{ providerId: HOSTED, cents: budgetCents }];
  let providers: ModelProvider[] = [
    { id: HOSTED, name: 'Claude', kind: 'hosted', vendor: 'openai' } as unknown as ModelProvider,
  ];
  const sent: BudgetWarning[][] = [];
  const logs: string[] = [];
  const watch = createBudgetWatch({
    store,
    now: () => now,
    providersOf: () => providers,
    budgetsOf: () => budgets,
    onWarnings: (warnings) => sent.push(warnings),
    log: { error: (message) => logs.push(message) },
  });
  return {
    store,
    watch,
    sent,
    logs,
    setNow: (at) => {
      now = at;
    },
    setBudget: (cents) => {
      budgets = cents === null ? [] : [{ providerId: HOSTED, cents }];
    },
    setProviders: (list) => {
      providers = list;
    },
    // A written batch: it reaches the files, then the store tells the watch, as `onChanged` does.
    write: (records) => {
      store.files.push(...records);
      watch.add(records);
    },
  };
}

/** Lets every pending promise callback of the fake store run: one turn of the timer queue is after all of them. */
async function settle(): Promise<void> {
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
}

describe('the store read the watch relies on (p9 G4)', () => {
  it('calls onSnapshot once, before the records come back, and holds the written batches', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'usage-snapshot-'));
    try {
      const store = createUsageStore({
        rootDir: dir,
        logger: { info: () => undefined, error: () => undefined },
        flushMs: 60_000,
      });
      store.record(req(0.25 * DOLLAR));
      let calls = 0;
      const read = await store.read({
        onSnapshot: () => {
          calls += 1;
        },
      });
      expect(calls).toBe(1);
      expect(read.records).toHaveLength(1);
      await store.flush();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('the budget watch (p9 G4, AC5)', () => {
  it('counts a batch written during the first read once, not from the read and again from its batch', async () => {
    const h = harness([req(0.3 * DOLLAR)]);
    h.store.hold();
    h.watch.start();
    h.write([req(0.5 * DOLLAR)]); // written while the read is held open: not in its records
    h.store.release();
    await settle();
    // $0.30 from the read plus $0.50 from the batch is $0.80 of a $1.00 budget: a warning, counted once.
    expect(h.watch.warnings()).toEqual([
      expect.objectContaining({
        providerId: HOSTED,
        level: 'warning',
        percent: 80,
        budgetCents: 100,
      }),
    ]);
    expect(h.sent).toHaveLength(1);
  });

  it('counts a batch written before the first read once, since the read already holds it', async () => {
    const h = harness([req(0.3 * DOLLAR)]);
    // The batch reaches the files and the watch before anyone starts the read: the watch starts one, and it holds the batch.
    h.write([req(0.5 * DOLLAR)]);
    await settle();
    expect(h.store.reads).toBe(1);
    expect(h.watch.warnings()[0]).toMatchObject({ percent: 80 });
    h.write([req(0.1 * DOLLAR)]); // $0.90 now, 90%, still a warning
    expect(h.watch.warnings()[0]).toMatchObject({ percent: 90 });
    expect(h.sent.length).toBeGreaterThanOrEqual(1);
  });

  it('retries a failed first read at the next batch, and that batch is then counted once', async () => {
    const h = harness([req(0.3 * DOLLAR)]);
    h.store.failNext();
    h.watch.start();
    await settle();
    expect(h.logs).toHaveLength(1);
    expect(h.watch.warnings()).toEqual([]);
    h.write([req(0.5 * DOLLAR)]); // the new read's snapshot holds this batch
    await settle();
    expect(h.store.reads).toBe(2);
    expect(h.watch.warnings()[0]).toMatchObject({ percent: 80 });
  });

  it('starts a new local month at zero and clears the warning, and a late batch of the old month is not counted', async () => {
    const h = harness([req(0.9 * DOLLAR)]);
    h.watch.start();
    await settle();
    expect(h.watch.warnings()).toHaveLength(1);
    h.setNow(JULY);
    h.watch.tick();
    expect(h.watch.warnings()).toEqual([]);
    expect(h.sent.at(-1)).toEqual([]);
    h.write([req(0.5 * DOLLAR, { at: JUNE })]); // a June record written in July
    expect(h.watch.warnings()).toEqual([]);
    h.write([req(0.8 * DOLLAR, { at: JULY })]);
    expect(h.watch.warnings()[0]).toMatchObject({ percent: 80, month: '2026-07' });
  });

  it('tells the window only when the warnings change', async () => {
    const h = harness([req(0.8 * DOLLAR)]);
    h.watch.start();
    await settle();
    expect(h.sent).toHaveLength(1);
    h.write([req(0)]); // a free request changes nothing
    h.watch.refresh();
    expect(h.sent).toHaveLength(1);
    h.write([req(0.5 * DOLLAR)]); // over budget: the level changed
    expect(h.sent).toHaveLength(2);
    expect(h.sent[1]?.[0]).toMatchObject({ level: 'over' });
    h.setBudget(1000);
    h.watch.refresh(); // the budget grew: no warning any more
    expect(h.sent).toHaveLength(3);
    expect(h.sent[2]).toEqual([]);
  });

  it('tells the window when a budget is removed or its provider is removed', async () => {
    const h = harness([req(0.9 * DOLLAR)]);
    h.watch.start();
    await settle();
    h.setBudget(null);
    h.watch.refresh();
    expect(h.sent.at(-1)).toEqual([]);
    h.setBudget(100);
    h.watch.refresh();
    expect(h.sent.at(-1)).toHaveLength(1);
    h.setProviders([]);
    h.watch.refresh();
    expect(h.sent.at(-1)).toEqual([]);
  });

  it('never warns a private server, though its budget is still saved', async () => {
    const h = harness([req(0.9 * DOLLAR)]);
    h.setProviders([
      {
        id: HOSTED,
        name: 'Lab',
        kind: 'server',
        private: true,
        vendor: 'openai',
      } as unknown as ModelProvider,
    ]);
    h.watch.start();
    await settle();
    expect(h.watch.warnings()).toEqual([]);
  });

  it('warns a server that is not private, as a hosted provider', async () => {
    const h = harness([req(1.2 * DOLLAR)]);
    h.setProviders([
      {
        id: HOSTED,
        name: 'Box',
        kind: 'server',
        private: false,
        vendor: 'openai',
      } as unknown as ModelProvider,
    ]);
    h.watch.start();
    await settle();
    expect(h.watch.warnings()).toEqual([
      expect.objectContaining({ name: 'Box', level: 'over', percent: 120 }),
    ]);
  });
});
