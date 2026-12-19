import { describe, expect, it } from 'vitest';
import type { JobId } from '../../src/shared/agent-protocol';
import { snapshotProviderOf } from '../../src/main/models/calls';
import { BASE_TOOLS } from '../../src/shared/jobs';
import {
  connectedCount,
  factsOf,
  isLocalAddress,
  labelOf,
  modelCountText,
  providerCards,
  SAME_MODEL_NOTE,
  statusOf,
  TOOL_ROWS,
  toolDisagreements,
  toolRows,
  toolRowsFor,
  whoDoesWhat,
  type Assignments,
  type HostedProvider,
  type JobSlot,
  type ModelProvider,
  type ModelsSnapshot,
  type ServerProvider,
} from '../../src/shared/models-overview';
import type { ToolName } from '../../src/shared/tools';

// The Models page's derivation (p8-providers-overview, AC3). Pure functions over the store's shape: every status chip,
// both facts lines, the local hosts, the singular count, the connected count, each Who does what warning in its order,
// the fixed notes, the removed-provider label, the 64k boundary and the tools table against BASE_TOOLS.

const CHECK_AT = '2026-12-01T10:00:00.000Z';

function hosted(overrides: Partial<HostedProvider> = {}): HostedProvider {
  return {
    kind: 'hosted',
    id: 'p-anthropic',
    name: 'Anthropic',
    vendor: 'anthropic',
    format: 'anthropic',
    hasKey: true,
    lastCheck: null,
    probes: [],
    ...overrides,
  };
}

function server(overrides: Partial<ServerProvider> = {}): ServerProvider {
  return {
    kind: 'server',
    id: 'p-gpu',
    name: 'gpu-box',
    preset: 'vllm',
    address: 'http://gpu-box.lan:8000/v1',
    format: 'openai',
    headers: {},
    private: false,
    hasKey: false,
    lastCheck: null,
    probes: [],
    ...overrides,
  };
}

function ok(models: { id: string; contextWindow?: number | null }[]) {
  return {
    at: CHECK_AT,
    ok: true,
    models: models.map((model) => ({ id: model.id, contextWindow: model.contextWindow ?? null })),
  };
}

const NONE: JobSlot = { model: null, backup: null };

function assignments(overrides: Partial<Record<JobId, JobSlot>> = {}): Assignments {
  return {
    planner: NONE,
    writer: NONE,
    reviewer: NONE,
    reader: NONE,
    ...overrides,
  };
}

function snapshotOf(
  providers: ModelProvider[],
  overrides: Partial<Record<JobId, JobSlot>> = {},
): ModelsSnapshot {
  // The page only ever gets the snapshot form, so the helper maps each store provider the way the calls do.
  return { providers: providers.map(snapshotProviderOf), assignments: assignments(overrides) };
}

/** The Who does what row of a job, from a snapshot. */
function rowOf(snapshot: ModelsSnapshot, job: JobId) {
  const row = whoDoesWhat(snapshot).find((item) => item.job === job);
  if (row === undefined) throw new Error(`no row for ${job}`);
  return row;
}

describe('the status chip (G2)', () => {
  it('shows connected for a hosted provider whose check is ok', () => {
    expect(statusOf(hosted({ lastCheck: ok([{ id: 'a' }]) }))).toEqual({
      status: 'connected',
      tone: 'ok',
    });
  });

  it('shows online for a server whose check is ok', () => {
    expect(statusOf(server({ lastCheck: ok([{ id: 'a' }]) }))).toEqual({
      status: 'online',
      tone: 'ok',
    });
  });

  it('shows not reachable in red for a failed check, hosted or server', () => {
    const failed = { at: CHECK_AT, ok: false, models: [] };
    expect(statusOf(hosted({ lastCheck: failed }))).toEqual({
      status: 'not reachable',
      tone: 'bad',
    });
    expect(statusOf(server({ lastCheck: failed }))).toEqual({
      status: 'not reachable',
      tone: 'bad',
    });
  });

  it('shows not checked, muted, with no check', () => {
    expect(statusOf(hosted())).toEqual({ status: 'not checked', tone: 'muted' });
    expect(statusOf(server())).toEqual({ status: 'not checked', tone: 'muted' });
  });
});

describe('the facts line (G2)', () => {
  it('reads "N models · API key" for a hosted provider with a key and a check', () => {
    const provider = hosted({ lastCheck: ok([{ id: 'a' }, { id: 'b' }, { id: 'c' }]) });
    expect(factsOf(provider)).toBe('3 models · API key');
  });

  it('reads "N models · no key" when no key is stored', () => {
    const provider = hosted({ hasKey: false, lastCheck: ok([{ id: 'a' }]) });
    expect(factsOf(provider)).toBe('1 model · no key');
  });

  it('leaves the count out with no check: "API key", or "no key"', () => {
    expect(factsOf(hosted())).toBe('API key');
    expect(factsOf(hosted({ hasKey: false }))).toBe('no key');
  });

  it('reads "<preset label> · N models · self-hosted" for a remote server', () => {
    const provider = server({ lastCheck: ok([{ id: 'a' }, { id: 'b' }]) });
    expect(factsOf(provider)).toBe('vLLM · 2 models · self-hosted');
  });

  it('reads "<preset label> · self-hosted" for a remote server with no check', () => {
    expect(factsOf(server())).toBe('vLLM · self-hosted');
  });

  it('reads "this computer" for each local host', () => {
    for (const address of [
      'http://localhost:11434/v1',
      'http://127.0.0.1:8080',
      'http://[::1]:8000',
    ]) {
      const provider = server({
        preset: 'ollama',
        address,
        lastCheck: ok(Array.from({ length: 6 }, (_, i) => ({ id: `m${i}` }))),
      });
      expect(factsOf(provider), address).toBe('Ollama · 6 models · this computer');
    }
  });

  it('does not treat a host that only contains a local name as this computer', () => {
    expect(isLocalAddress('http://localhost.example.com:8000')).toBe(false);
    expect(isLocalAddress('http://gpu-box.lan:8000')).toBe(false);
    expect(isLocalAddress('not a url')).toBe(false);
  });

  it('says "1 model" in the singular and "N models" otherwise', () => {
    expect(modelCountText(1)).toBe('1 model');
    expect(modelCountText(0)).toBe('0 models');
    expect(modelCountText(2)).toBe('2 models');
  });
});

describe('the provider cards and the connected count (G2)', () => {
  it('keeps the store order and gives the address for a server only', () => {
    const cards = providerCards([hosted(), server({ lastCheck: ok([{ id: 'a' }]) })]);
    expect(cards.map((card) => card.name)).toEqual(['Anthropic', 'gpu-box']);
    expect(cards[0]?.address).toBeNull();
    expect(cards[1]?.address).toBe('http://gpu-box.lan:8000/v1');
  });

  it('counts the providers whose last check is ok', () => {
    const providers = [
      hosted({ lastCheck: ok([{ id: 'a' }]) }),
      server({ lastCheck: { at: CHECK_AT, ok: false, models: [] } }),
      server({ id: 'p-two', lastCheck: ok([{ id: 'b' }]) }),
      hosted({ id: 'p-unchecked' }),
    ];
    expect(connectedCount(providers)).toBe(2);
    expect(connectedCount([])).toBe(0);
  });
});

describe('the model labels (G2)', () => {
  it('reads Not set for an empty slot', () => {
    expect(labelOf(null, [])).toBe('Not set');
  });

  it('gives a hosted model its id, and a server model its id and provider name', () => {
    const providers: ModelProvider[] = [hosted(), server()];
    expect(labelOf({ provider: 'p-anthropic', model: 'claude-sonnet' }, providers)).toBe(
      'claude-sonnet',
    );
    expect(labelOf({ provider: 'p-gpu', model: 'qwen3-coder' }, providers)).toBe(
      'qwen3-coder · gpu-box',
    );
  });

  it('reads a reference to a provider the store does not hold as removed provider', () => {
    expect(labelOf({ provider: 'gone', model: 'qwen3-8b' }, [hosted()])).toBe(
      'qwen3-8b · removed provider',
    );
  });
});

describe('Who does what rows (G2)', () => {
  it('gives one row per job in the design order, with the titles', () => {
    const rows = whoDoesWhat(snapshotOf([]));
    expect(rows.map((row) => row.title)).toEqual([
      'Plans and chats',
      'Writes code',
      'Reviews code',
      'Reads big files',
    ]);
  });

  it('shows the fixed note of each job when no warning applies', () => {
    const anthropic = hosted({ lastCheck: ok([{ id: 'claude-sonnet' }, { id: 'claude-haiku' }]) });
    const pair = (id: string): JobSlot => ({
      model: { provider: 'p-anthropic', model: id },
      backup: { provider: 'p-anthropic', model: `${id}-backup` },
    });
    const snapshot = snapshotOf([anthropic], {
      planner: pair('claude-sonnet'),
      writer: pair('claude-sonnet'),
      reviewer: pair('claude-haiku'),
      reader: pair('claude-haiku'),
    });
    const rows = whoDoesWhat(snapshot);
    expect(rows.map((row) => row.note)).toEqual([
      'Needs long context and tools',
      'Needs tools to edit and run tests',
      'Needs tools to read code and run tests',
      'Reads files and tickets for the other jobs',
    ]);
    expect(rows.every((row) => !row.warning)).toBe(true);
  });

  it('warns "Choose a model" first when there is no model, even with a backup', () => {
    const row = rowOf(
      snapshotOf([hosted()], {
        planner: { model: null, backup: { provider: 'p-anthropic', model: 'b' } },
      }),
      'planner',
    );
    expect(row.note).toBe('Choose a model');
    expect(row.warning).toBe(true);
    expect(row.model).toBe('Not set');
  });

  it('warns "Its provider was removed" when the model or the backup names a missing provider', () => {
    const providers = [hosted()];
    expect(
      rowOf(
        snapshotOf(providers, {
          writer: {
            model: { provider: 'gone', model: 'm' },
            backup: { provider: 'p-anthropic', model: 'b' },
          },
        }),
        'writer',
      ).note,
    ).toBe('Its provider was removed');
    expect(
      rowOf(
        snapshotOf(providers, {
          writer: {
            model: { provider: 'p-anthropic', model: 'm' },
            backup: { provider: 'gone', model: 'b' },
          },
        }),
        'writer',
      ).note,
    ).toBe('Its provider was removed');
  });

  it('shows the plain same-model note, not a warning, for a reviewer that equals the writer (D76)', () => {
    const same = { provider: 'p-anthropic', model: 'm' };
    const backup = { provider: 'p-anthropic', model: 'b' };
    const row = rowOf(
      snapshotOf([hosted()], {
        writer: { model: same, backup },
        reviewer: { model: same, backup },
      }),
      'reviewer',
    );
    expect(row.note).toBe(SAME_MODEL_NOTE);
    expect(row.note).toBe(
      'Same model as Writes code. A different model gives a more independent review.',
    );
    expect(row.warning).toBe(false);
  });

  it('keeps the warnings first for a reviewer on the writer model, and shows no note for a reviewer that differs', () => {
    const same = { provider: 'p-anthropic', model: 'm' };
    const removed = rowOf(
      snapshotOf([hosted()], {
        writer: { model: same, backup: { provider: 'p-anthropic', model: 'b' } },
        reviewer: { model: same, backup: { provider: 'gone', model: 'b' } },
      }),
      'reviewer',
    );
    expect(removed.note).toBe('Its provider was removed');
    expect(removed.warning).toBe(true);
    const backupSame = rowOf(
      snapshotOf([hosted()], {
        writer: { model: same, backup: same },
        reviewer: { model: same, backup: same },
      }),
      'reviewer',
    );
    expect(backupSame.note).toBe('Backup is the same model');
    expect(backupSame.warning).toBe(true);
  });

  it('gives the reviewer its usual note when the reviewer differs from the writer, or there is no writer', () => {
    const backup = { provider: 'p-anthropic', model: 'b' };
    const differ = rowOf(
      snapshotOf([hosted()], {
        writer: { model: { provider: 'p-anthropic', model: 'x' }, backup },
        reviewer: { model: { provider: 'p-anthropic', model: 'm' }, backup },
      }),
      'reviewer',
    );
    expect(differ.note).toBe('Needs tools to read code and run tests');
    expect(differ.warning).toBe(false);
    const noWriter = rowOf(
      snapshotOf([hosted()], {
        reviewer: { model: { provider: 'p-anthropic', model: 'm' }, backup },
      }),
      'reviewer',
    );
    expect(noWriter.note).toBe('Needs tools to read code and run tests');
    expect(noWriter.warning).toBe(false);
  });

  it('warns "Backup is the same model" when the backup equals the model', () => {
    const same = { provider: 'p-anthropic', model: 'm' };
    expect(
      rowOf(snapshotOf([hosted()], { writer: { model: same, backup: same } }), 'writer').note,
    ).toBe('Backup is the same model');
  });

  it('warns "Choose a backup" for a model with no backup', () => {
    const row = rowOf(
      snapshotOf([hosted()], {
        writer: { model: { provider: 'p-anthropic', model: 'm' }, backup: null },
      }),
      'writer',
    );
    expect(row.note).toBe('Choose a backup');
    expect(row.warning).toBe(true);
  });

  it('warns for the reader with the context in thousands when its window is under 64,000', () => {
    const providers = [server({ lastCheck: ok([{ id: 'qwen3-8b', contextWindow: 32000 }]) })];
    const slot: JobSlot = {
      model: { provider: 'p-gpu', model: 'qwen3-8b' },
      backup: { provider: 'p-gpu', model: 'other' },
    };
    const row = rowOf(snapshotOf(providers, { reader: slot }), 'reader');
    expect(row.note).toBe('32k context: big files may not fit');
    expect(row.warning).toBe(true);
    expect(row.model).toBe('qwen3-8b · gpu-box');
  });

  it('puts the 64k boundary at 64,000: 63,999 warns, 64,000 does not, unknown does not', () => {
    const slotFor = (contextWindow: number | null) => {
      const providers = [server({ lastCheck: ok([{ id: 'm', contextWindow }]) })];
      return rowOf(
        snapshotOf(providers, {
          reader: {
            model: { provider: 'p-gpu', model: 'm' },
            backup: { provider: 'p-gpu', model: 'b' },
          },
        }),
        'reader',
      );
    };
    const below = slotFor(63999);
    expect(below.warning).toBe(true);
    expect(below.note).toBe('63k context: big files may not fit');
    expect(slotFor(64000).warning).toBe(false);
    expect(slotFor(64000).note).toBe('Reads files and tickets for the other jobs');
    expect(slotFor(null).warning).toBe(false);
  });

  it('does not apply the context warning to any job but the reader', () => {
    const providers = [server({ lastCheck: ok([{ id: 'm', contextWindow: 8000 }]) })];
    const slot: JobSlot = {
      model: { provider: 'p-gpu', model: 'm' },
      backup: { provider: 'p-gpu', model: 'b' },
    };
    expect(rowOf(snapshotOf(providers, { planner: slot }), 'planner').warning).toBe(false);
    expect(rowOf(snapshotOf(providers, { writer: slot }), 'writer').warning).toBe(false);
  });

  it('shows the first warning in order: no model beats a removed provider', () => {
    const row = rowOf(
      snapshotOf([], {
        reader: { model: null, backup: { provider: 'gone', model: 'b' } },
      }),
      'reader',
    );
    expect(row.note).toBe('Choose a model');
  });

  it('labels a backup that names a removed provider', () => {
    const row = rowOf(
      snapshotOf([hosted()], {
        planner: {
          model: { provider: 'p-anthropic', model: 'm' },
          backup: { provider: 'gone', model: 'b' },
        },
      }),
      'planner',
    );
    expect(row.backup).toBe('b · removed provider');
  });
});

describe('the tools table (G2)', () => {
  const rows = toolRows();
  const cellOf = (label: string, job: JobId) => {
    const row = rows.find((item) => item.label === label);
    if (row === undefined) throw new Error(`no row ${label}`);
    return row.cells[job];
  };

  it('draws the read rows as checks where BASE_TOOLS has the tool', () => {
    for (const job of ['planner', 'writer', 'reviewer', 'reader'] as const) {
      expect(cellOf('Read project files', job)).toEqual({ kind: 'yes' });
    }
    expect(cellOf('Read Jira, docs and web pages', 'planner')).toEqual({ kind: 'yes' });
    expect(cellOf('Read Jira, docs and web pages', 'reader')).toEqual({ kind: 'yes' });
    expect(cellOf('Read Jira, docs and web pages', 'writer')).toEqual({ kind: 'none' });
    expect(cellOf('Read Jira, docs and web pages', 'reviewer')).toEqual({ kind: 'none' });
  });

  it('gives the fixed qualifier texts in their cells', () => {
    expect(cellOf('Write the plan and spec', 'planner')).toEqual({
      kind: 'text',
      text: 'until you approve',
    });
    expect(cellOf('Edit source files', 'writer')).toEqual({
      kind: 'text',
      text: 'after spec approval',
    });
    expect(cellOf('Run commands', 'writer')).toEqual({
      kind: 'text',
      text: 'tests and build only',
    });
    expect(cellOf('Run commands', 'reviewer')).toEqual({ kind: 'text', text: 'tests only' });
    expect(cellOf('Commit and push', 'reader')).toEqual({
      kind: 'text',
      text: 'the app does it after you approve',
    });
    expect(cellOf('Approve, close, change rules', 'planner')).toEqual({
      kind: 'text',
      text: 'only you',
    });
  });

  it('draws a dash where no qualifier or check applies', () => {
    expect(cellOf('Run commands', 'planner')).toEqual({ kind: 'none' });
    expect(cellOf('Commit and push', 'planner')).toEqual({ kind: 'none' });
  });

  it('agrees with BASE_TOOLS: a qualifier names a tool in that job base tools', () => {
    expect(toolDisagreements(BASE_TOOLS)).toEqual([]);
  });

  it('fails the drift check when BASE_TOOLS loses a qualifier tool', () => {
    const drifted: Record<JobId, readonly ToolName[]> = {
      ...BASE_TOOLS,
      writer: BASE_TOOLS.writer.filter((tool) => tool !== 'run_command'),
    };
    const problems = toolDisagreements(drifted);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toContain('run_command');
    // The derived checks follow the base table: no writer check for read_ticket appears.
    expect(toolRowsFor(drifted).find((row) => row.label === 'Run commands')?.cells.writer).toEqual({
      kind: 'text',
      text: 'tests and build only',
    });
  });

  it('draws a read check from the base table, so a changed base changes the check', () => {
    const changed: Record<JobId, readonly ToolName[]> = {
      ...BASE_TOOLS,
      reviewer: [...BASE_TOOLS.reviewer, 'read_ticket'],
    };
    const row = toolRowsFor(changed).find((item) => item.label === 'Read Jira, docs and web pages');
    expect(row?.cells.reviewer).toEqual({ kind: 'yes' });
  });

  it('names both write tools in the planner plan-and-spec qualifier, and keeps Edit source files a dash for the planner (AC12)', () => {
    const planSpec = TOOL_ROWS.find((spec) => spec.label === 'Write the plan and spec');
    expect(planSpec?.qualifiers.planner).toEqual({
      text: 'until you approve',
      tools: ['write_file', 'edit_file'],
    });
    const planner = toolRows().find((row) => row.label === 'Edit source files')?.cells.planner;
    expect(planner).toEqual({ kind: 'none' });
    expect(toolDisagreements(BASE_TOOLS)).toEqual([]);
  });

  it('fails the drift check when the planner base tools lose a tool the qualifier names (AC12)', () => {
    const drifted: Record<JobId, readonly ToolName[]> = {
      ...BASE_TOOLS,
      planner: BASE_TOOLS.planner.filter((tool) => tool !== 'edit_file'),
    };
    const problems = toolDisagreements(drifted);
    expect(problems).toEqual([
      'Write the plan and spec: planner has no edit_file in its base tools',
    ]);
  });
});
