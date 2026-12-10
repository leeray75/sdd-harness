import { describe, expect, it, vi } from 'vitest';
import type { Provider } from '../../src/agent/provider/types';
import { createActivityRecorder, type ActivityRecorder } from '../../src/main/activity/recorder';
import { localEnvironment } from '../../src/main/env';
import { makeCommandCheck } from '../../src/main/policy/command-allowlist';
import { DEFAULT_POLICY_CONTEXT, type PolicyContext } from '../../src/main/policy/context';
import type { ToolRunner } from '../../src/main/agent/router';
import { makeRevertEvent, makeNetworkEvent } from '../../src/main/policy/rule-event';
import {
  commandPassed,
  createInProcessJobRunner,
  type JobRunner,
} from '../../src/main/workflow/job-runner';
import type { ActivityRecord } from '../../src/shared/build-activity';
import { createScriptedProvider, type ScriptedTurn } from '../support/scripted-provider';

// The activity recorder and the runner's hooks (p7-activity-log, T2, D62): a refused call, an allowed read, a command's
// test and passed flags, a build command, the revert and network records, and the secrets check of AC6.

const ROOT = '/project-root';
const MODEL = 'test-model';
const AT = new Date('2026-12-09T09:00:00.000Z');

const DETECTED = {
  test: [{ program: 'pnpm', args: ['test'] }],
  build: [{ program: 'pnpm', args: ['build'] }],
};

const approved: PolicyContext = {
  ...DEFAULT_POLICY_CONTEXT,
  feature: 'f',
  spec: 'approved',
  commandCheck: makeCommandCheck(DETECTED),
};
const beforeApproval: PolicyContext = { ...DEFAULT_POLICY_CONTEXT, feature: 'f', spec: 'none' };

function recorderWithSink(): { recorder: ActivityRecorder; records: ActivityRecord[] } {
  const records: ActivityRecord[] = [];
  const recorder = createActivityRecorder({
    now: () => AT,
    sink: (record) => records.push(record),
  });
  return { recorder, records };
}

function runnerWith(
  provider: Provider,
  options: {
    contextNow: () => PolicyContext;
    toolRunner?: ToolRunner;
    activity?: ActivityRecorder;
  },
): JobRunner {
  return createInProcessJobRunner({
    env: localEnvironment(),
    root: ROOT,
    provider,
    model: MODEL,
    contextNow: options.contextNow,
    detected: DETECTED,
    ...(options.toolRunner === undefined ? {} : { toolRunner: options.toolRunner }),
    ...(options.activity === undefined ? {} : { activity: options.activity }),
  });
}

/** One writer turn that calls one tool, then a final text. */
function oneCall(name: string, args: Record<string, unknown>): Record<string, ScriptedTurn[]> {
  return {
    writer: [{ toolCalls: [{ name, args }] }, { text: 'Done.' }],
    reviewer: [],
  };
}

const okTool = (output = 'file text'): ToolRunner =>
  vi.fn<ToolRunner>(async () => ({ ok: true as const, output }));

const failedCommand = (): ToolRunner =>
  vi.fn<ToolRunner>(async () => ({ ok: true as const, output: 'exit code 1\nSECRET-OUTPUT-XYZ' }));

describe('createActivityRecorder (D62)', () => {
  it('stamps each record with the clock and records an allowed tool call', () => {
    const { recorder, records } = recorderWithSink();
    recorder.tool({ job: 'writer', tool: 'read_file', target: 'notes.txt', allowed: true });
    expect(records).toEqual([
      {
        kind: 'tool',
        at: AT.toISOString(),
        job: 'writer',
        tool: 'read_file',
        target: 'notes.txt',
        allowed: true,
      },
    ]);
  });

  it('records a refused call with its reason', () => {
    const { recorder, records } = recorderWithSink();
    recorder.tool({
      job: 'writer',
      tool: 'edit_file',
      target: 'docs/specs/f/SPECS.md',
      allowed: false,
      reason: 'spec is locked',
    });
    expect(records[0]).toMatchObject({
      allowed: false,
      reason: 'spec is locked',
      tool: 'edit_file',
    });
  });

  it('records a revert with its action, and a network event as the writer command', () => {
    const { recorder, records } = recorderWithSink();
    recorder.rule(makeRevertEvent('writer', 'docs/specs/f/SPECS.md', 'restored'));
    recorder.rule(makeNetworkEvent('pnpm', 'proxy-only'));
    expect(records).toEqual([
      {
        kind: 'rule',
        rule: 'reverted',
        at: AT.toISOString(),
        job: 'writer',
        target: 'docs/specs/f/SPECS.md',
        action: 'restored',
      },
      { kind: 'rule', rule: 'network', at: AT.toISOString(), job: 'writer', target: 'pnpm' },
    ]);
  });

  it('records each app event with a null job', () => {
    const { recorder, records } = recorderWithSink();
    recorder.app({ kind: 'build-started' });
    recorder.app({ kind: 'round-verdict', round: 1, passed: false, issues: 2 });
    expect(records).toEqual([
      { kind: 'app', at: AT.toISOString(), job: null, event: { kind: 'build-started' } },
      {
        kind: 'app',
        at: AT.toISOString(),
        job: null,
        event: { kind: 'round-verdict', round: 1, passed: false, issues: 2 },
      },
    ]);
  });

  it('does not record a gate decision, the planner, or ask_user', () => {
    const { recorder, records } = recorderWithSink();
    recorder.rule({
      kind: 'rule',
      decision: 'allow',
      job: 'writer',
      tool: 'read_file',
      target: 'x',
      reason: 'allowed',
    });
    recorder.tool({ job: 'planner', tool: 'read_file', target: 'x', allowed: true });
    recorder.tool({ job: 'writer', tool: 'ask_user', target: '-', allowed: true });
    expect(records).toEqual([]);
  });

  it('a name that is not a tool records as unknown, and a throwing sink does not throw', () => {
    const { recorder, records } = recorderWithSink();
    recorder.tool({
      job: 'writer',
      tool: 'shell',
      target: '-',
      allowed: false,
      reason: 'no such tool',
    });
    expect(records[0]).toMatchObject({ tool: 'unknown' });
    const throwing = createActivityRecorder({
      now: () => AT,
      sink: () => {
        throw new Error('disk full');
      },
    });
    expect(() => throwing.app({ kind: 'resumed' })).not.toThrow();
  });
});

describe('the runner reports the build activity (D62)', () => {
  it('records a refused call with its gate reason', async () => {
    const { recorder, records } = recorderWithSink();
    const provider = createScriptedProvider(
      oneCall('write_file', { path: 'src/a.ts', content: 'x' }),
    );
    await runnerWith(provider, {
      contextNow: () => beforeApproval,
      toolRunner: okTool(),
      activity: recorder,
    })({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    expect(records).toEqual([
      {
        kind: 'tool',
        at: AT.toISOString(),
        job: 'writer',
        tool: 'write_file',
        target: 'src/a.ts',
        allowed: false,
        reason: 'not allowed: source files can be edited only after the spec is approved',
      },
    ]);
  });

  it('records an allowed read after it ran, with no test or passed flag', async () => {
    const { recorder, records } = recorderWithSink();
    const toolRunner = okTool();
    const provider = createScriptedProvider(oneCall('read_file', { path: 'notes.txt' }));
    await runnerWith(provider, { contextNow: () => approved, toolRunner, activity: recorder })({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    expect(toolRunner).toHaveBeenCalledTimes(1);
    expect(records).toEqual([
      {
        kind: 'tool',
        at: AT.toISOString(),
        job: 'writer',
        tool: 'read_file',
        target: 'notes.txt',
        allowed: true,
      },
    ]);
  });

  it('records a test command that passes with test and passed set', async () => {
    const { recorder, records } = recorderWithSink();
    const provider = createScriptedProvider(
      oneCall('run_command', { program: 'pnpm', args: ['test'] }),
    );
    await runnerWith(provider, {
      contextNow: () => approved,
      toolRunner: okTool('exit code 0'),
      activity: recorder,
    })({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    expect(records[0]).toMatchObject({
      tool: 'run_command',
      target: 'pnpm',
      allowed: true,
      test: true,
      passed: true,
    });
  });

  it('records a test command whose tool result is not ok with passed false', async () => {
    const { recorder, records } = recorderWithSink();
    const provider = createScriptedProvider(
      oneCall('run_command', { program: 'pnpm', args: ['test'] }),
    );
    await runnerWith(provider, {
      contextNow: () => approved,
      toolRunner: vi.fn<ToolRunner>(async () => ({ ok: false, reason: 'the tool could not run' })),
      activity: recorder,
    })({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    expect(records[0]).toMatchObject({ tool: 'run_command', test: true, passed: false });
  });

  it('records a test command that exits non-zero with passed false, though its tool result is ok', async () => {
    const { recorder, records } = recorderWithSink();
    const provider = createScriptedProvider(
      oneCall('run_command', { program: 'pnpm', args: ['test'] }),
    );
    await runnerWith(provider, {
      contextNow: () => approved,
      toolRunner: okTool('exit code 1\nFAIL tests/a.test.ts'),
      activity: recorder,
    })({ job: 'writer', task: 'Implement.', history: [] });
    expect(records[0]).toMatchObject({ tool: 'run_command', test: true, passed: false });
  });

  it('records a test command that times out with passed false', async () => {
    const { recorder, records } = recorderWithSink();
    const provider = createScriptedProvider(
      oneCall('run_command', { program: 'pnpm', args: ['test'] }),
    );
    await runnerWith(provider, {
      contextNow: () => approved,
      toolRunner: okTool('timed out after 600000 ms; the process tree was killed'),
      activity: recorder,
    })({ job: 'writer', task: 'Implement.', history: [] });
    expect(records[0]).toMatchObject({ tool: 'run_command', test: true, passed: false });
  });

  it('records a command ended by a signal with passed false', async () => {
    const { recorder, records } = recorderWithSink();
    const provider = createScriptedProvider(
      oneCall('run_command', { program: 'pnpm', args: ['test'] }),
    );
    await runnerWith(provider, {
      contextNow: () => approved,
      toolRunner: okTool('terminated by signal SIGKILL'),
      activity: recorder,
    })({ job: 'writer', task: 'Implement.', history: [] });
    expect(records[0]).toMatchObject({ passed: false });
  });

  it('reads only the first output line: exit code 0 with more output passes', () => {
    expect(commandPassed({ ok: true, output: 'exit code 0\nall 41 tests passed' })).toBe(true);
  });

  it('needs the exact status line: exit code 10, a line that only starts with it, or no result, do not pass', () => {
    expect(commandPassed({ ok: true, output: 'exit code 10' })).toBe(false);
    expect(commandPassed({ ok: true, output: 'exit code 0 extra' })).toBe(false);
    expect(commandPassed({ ok: true, output: '\nexit code 0' })).toBe(false);
    expect(commandPassed({ ok: false, reason: 'the tool could not run' })).toBe(false);
  });

  it('records a build command as not a test', async () => {
    const { recorder, records } = recorderWithSink();
    const provider = createScriptedProvider(
      oneCall('run_command', { program: 'pnpm', args: ['build'] }),
    );
    await runnerWith(provider, {
      contextNow: () => approved,
      toolRunner: okTool('exit code 0'),
      activity: recorder,
    })({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    expect(records[0]).toMatchObject({
      tool: 'run_command',
      target: 'pnpm',
      test: false,
      passed: true,
    });
  });

  it('records no activity without a recorder (the planner chat)', async () => {
    const provider = createScriptedProvider(oneCall('read_file', { path: 'notes.txt' }));
    const result = await runnerWith(provider, { contextNow: () => approved, toolRunner: okTool() })(
      {
        job: 'writer',
        task: 'Implement.',
        history: [],
      },
    );
    expect(result).toMatchObject({ ok: true });
  });

  it('keeps no key-like argument, file content or command output in any record (AC6)', async () => {
    const { recorder, records } = recorderWithSink();
    const secretWrite = createScriptedProvider(
      oneCall('write_file', { path: 'src/a.ts', content: 'API_KEY=sk-SECRET-CONTENT-123' }),
    );
    await runnerWith(secretWrite, {
      contextNow: () => approved,
      toolRunner: okTool(),
      activity: recorder,
    })({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    const secretArgs = createScriptedProvider(
      oneCall('run_command', { program: 'pnpm', args: ['test', '--token=sk-KEY-999'] }),
    );
    await runnerWith(secretArgs, {
      contextNow: () => approved,
      toolRunner: failedCommand(),
      activity: recorder,
    })({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    const failing = createScriptedProvider(
      oneCall('run_command', { program: 'pnpm', args: ['test'] }),
    );
    await runnerWith(failing, {
      contextNow: () => approved,
      toolRunner: failedCommand(),
      activity: recorder,
    })({
      job: 'writer',
      task: 'Implement.',
      history: [],
    });
    const stored = JSON.stringify(records);
    expect(records).toHaveLength(3);
    expect(records[2]).toMatchObject({ tool: 'run_command', test: true, passed: false });
    expect(stored).not.toContain('sk-SECRET-CONTENT-123');
    expect(stored).not.toContain('sk-KEY-999');
    expect(stored).not.toContain('SECRET-OUTPUT-XYZ');
    expect(stored).not.toContain('API_KEY');
  });
});
