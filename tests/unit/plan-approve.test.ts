import { promises as fs } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { localEnvironment } from '../../src/main/env';
import type { Environment } from '../../src/main/env/types';
import { PLAN_APPROVE_REASONS, approvePlanFile } from '../../src/main/workflow/plan-approve';
import { setPlanStatus, parsePlan } from '../../src/shared/spec-docs';

// Approve plan's file write (p6-next-bar, D58, Design §4 and AC4): setPlanStatus keeps every byte but the Status value,
// and approvePlanFile refuses a missing, unlinked or already approved plan and a failed write, writing nothing then.

const FEATURE = 'p6-next-bar';
const BOM = String.fromCharCode(0xfeff);

let root: string;

beforeEach(async () => {
  root = await fs.mkdtemp(join(tmpdir(), 'sdd-plan-approve-'));
  await fs.mkdir(join(root, 'docs', 'specs', FEATURE), { recursive: true });
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

function planPath(): string {
  return join(root, 'docs', 'specs', FEATURE, 'PLAN.md');
}

async function writePlan(text: string | Buffer): Promise<void> {
  await fs.writeFile(planPath(), text);
}

async function readPlan(): Promise<string> {
  return fs.readFile(planPath(), 'utf8');
}

/** The local environment, with every write refused: the failed-write case. */
function failingWrites(): Environment {
  const env = localEnvironment();
  const refuse = async (): Promise<void> => {
    throw new Error('the disk refused the write');
  };
  return {
    ...env,
    files: { ...env.files, writeFile: refuse, rename: refuse },
  };
}

describe('setPlanStatus (D58)', () => {
  it('replaces only the value of the first Status line and keeps the rest of the text', () => {
    const text = '# Plan\n\nStatus: draft\n\nBody with Status: inside.\nStatus: later\n';
    expect(setPlanStatus(text, 'approved')).toBe(
      '# Plan\n\nStatus: approved\n\nBody with Status: inside.\nStatus: later\n',
    );
  });

  it('keeps CRLF line endings, the trailing spaces and a byte order mark', () => {
    const text = `${BOM}# Plan\r\nStatus: draft  \r\nNotes\r\n`;
    const next = setPlanStatus(text, 'approved');
    expect(next).toBe(`${BOM}# Plan\r\nStatus: approved  \r\nNotes\r\n`);
    expect(parsePlan(next).status).toBe('approved');
  });

  it('sets an empty Status value', () => {
    expect(setPlanStatus('Status:\nBody\n', 'approved')).toBe('Status: approved\nBody\n');
  });

  it('gives null when there is no Status line', () => {
    expect(setPlanStatus('# Plan\nNo status here.\n', 'approved')).toBeNull();
    expect(setPlanStatus('', 'approved')).toBeNull();
  });
});

describe('approvePlanFile (D58)', () => {
  it('writes only the Status line of PLAN.md, through the environment', async () => {
    const original = '# Plan\r\n\r\nStatus: draft\r\n\r\n## Steps\r\n1. Do it.\r\n';
    await writePlan(original);
    const result = await approvePlanFile(localEnvironment(), root, FEATURE);
    expect(result).toEqual({ ok: true });
    expect(await readPlan()).toBe(
      '# Plan\r\n\r\nStatus: approved\r\n\r\n## Steps\r\n1. Do it.\r\n',
    );
  });

  it('refuses a missing file, with nothing written', async () => {
    const result = await approvePlanFile(localEnvironment(), root, FEATURE);
    expect(result).toEqual({ ok: false, reason: PLAN_APPROVE_REASONS.unreadable });
    await expect(fs.access(planPath())).rejects.toThrow();
  });

  it('refuses a feature folder that is not there, with nothing written', async () => {
    const result = await approvePlanFile(localEnvironment(), root, 'p6-missing');
    expect(result).toEqual({ ok: false, reason: PLAN_APPROVE_REASONS.unreadable });
  });

  it('refuses a plan that is already approved, and leaves it as it is', async () => {
    const original = '# Plan\nStatus: approved\n';
    await writePlan(original);
    const result = await approvePlanFile(localEnvironment(), root, FEATURE);
    expect(result).toEqual({ ok: false, reason: PLAN_APPROVE_REASONS.approved });
    expect(await readPlan()).toBe(original);
  });

  it('refuses a plan with no Status line, and leaves it as it is', async () => {
    const original = '# Plan\nNo status line.\n';
    await writePlan(original);
    const result = await approvePlanFile(localEnvironment(), root, FEATURE);
    expect(result).toEqual({ ok: false, reason: PLAN_APPROVE_REASONS.noStatus });
    expect(await readPlan()).toBe(original);
  });

  it('refuses a plan over the size cap, and leaves it as it is', async () => {
    const original = `Status: draft\n${'x'.repeat(300 * 1024)}`;
    await writePlan(original);
    const result = await approvePlanFile(localEnvironment(), root, FEATURE);
    expect(result).toEqual({ ok: false, reason: PLAN_APPROVE_REASONS.unreadable });
    expect(await readPlan()).toBe(original);
  });

  it('refuses a failed write with the write text, and the file keeps its old text', async () => {
    const original = '# Plan\nStatus: draft\n';
    await writePlan(original);
    const result = await approvePlanFile(failingWrites(), root, FEATURE);
    expect(result).toEqual({ ok: false, reason: PLAN_APPROVE_REASONS.write });
    expect(await readPlan()).toBe(original);
  });
});
