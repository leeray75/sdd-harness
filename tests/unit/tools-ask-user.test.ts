import { describe, expect, it } from 'vitest';
import {
  MAX_DETAIL_LENGTH,
  MAX_LABEL_LENGTH,
  MAX_QUESTION_LENGTH,
  TOOL_ARG_CHECKS,
  TOOL_SPECS,
  checkAskUserArgs,
} from '../../src/shared/tools';
import { BASE_TOOLS } from '../../src/shared/jobs';

const CHOICE = { kind: 'choice', question: 'Which?', options: ['a', 'b'] };

function refusedReason(args: unknown): string {
  const result = checkAskUserArgs(args);
  if (result.ok) throw new Error('expected a refusal');
  return result.reason;
}

describe('checkAskUserArgs (p5-chat-blocks, D53)', () => {
  it('accepts a minimal choice card and a full one', () => {
    expect(checkAskUserArgs(CHOICE).ok).toBe(true);
    const full = checkAskUserArgs({
      ...CHOICE,
      options: ['a', 'b', 'c', 'd'],
      details: ['1', '2', '3', '4'],
      recommended: 2,
      index: 1,
      total: 3,
    });
    expect(full).toEqual({
      ok: true,
      args: {
        kind: 'choice',
        question: 'Which?',
        options: ['a', 'b', 'c', 'd'],
        details: ['1', '2', '3', '4'],
        recommended: 2,
        index: 1,
        total: 3,
      },
    });
  });

  it('accepts a pick card with 1 and with 50 options', () => {
    expect(checkAskUserArgs({ kind: 'pick', question: 'Q', options: ['a'] }).ok).toBe(true);
    const fifty = Array.from({ length: 50 }, (_, at) => `item ${at}`);
    expect(checkAskUserArgs({ kind: 'pick', question: 'Q', options: fifty }).ok).toBe(true);
  });

  it('refuses a choice card with fewer than 2 or more than 4 options', () => {
    expect(refusedReason({ ...CHOICE, options: ['a'] })).toBe('a choice card needs 2 to 4 options');
    expect(refusedReason({ ...CHOICE, options: ['a', 'b', 'c', 'd', 'e'] })).toBe(
      'a choice card needs 2 to 4 options',
    );
  });

  it('refuses a pick card with no options or more than 50', () => {
    expect(refusedReason({ kind: 'pick', question: 'Q', options: [] })).toBe(
      'a pick card needs 1 to 50 options',
    );
    const fiftyOne = Array.from({ length: 51 }, (_, at) => `item ${at}`);
    expect(refusedReason({ kind: 'pick', question: 'Q', options: fiftyOne })).toBe(
      'a pick card needs 1 to 50 options',
    );
  });

  it('refuses a kind that is not choice or pick, with a fixed reason', () => {
    expect(refusedReason({ ...CHOICE, kind: 'radio' })).toBe(
      "argument 'kind' must be choice or pick",
    );
  });

  it('caps the question at 500 characters and each label at 120, and names the field', () => {
    const longQuestion = 'q'.repeat(MAX_QUESTION_LENGTH + 1);
    expect(refusedReason({ ...CHOICE, question: longQuestion })).toContain('question');
    const longLabel = 'l'.repeat(MAX_LABEL_LENGTH + 1);
    expect(refusedReason({ ...CHOICE, options: [longLabel, 'b'] })).toContain('options');
  });

  it('caps each detail at 200 characters', () => {
    const longDetail = 'd'.repeat(MAX_DETAIL_LENGTH + 1);
    expect(refusedReason({ ...CHOICE, details: [longDetail, 'b'] })).toContain('details');
  });

  it('refuses an empty question or an empty label', () => {
    expect(refusedReason({ ...CHOICE, question: '   ' })).toBe(
      "argument 'question' must not be empty",
    );
    expect(refusedReason({ ...CHOICE, options: ['a', ' '] })).toBe(
      "an entry of 'options' must not be empty",
    );
  });

  it('refuses details that do not have one entry per option', () => {
    expect(refusedReason({ ...CHOICE, details: ['x'] })).toBe(
      "'details' must have one entry for each option",
    );
  });

  it('refuses a recommended index that is not one of the options', () => {
    expect(refusedReason({ ...CHOICE, recommended: 2 })).toBe(
      "'recommended' must be one of the options",
    );
    expect(checkAskUserArgs({ ...CHOICE, recommended: 1 }).ok).toBe(true);
  });

  it('keeps index and total as a pair with 1 <= index <= total <= 20', () => {
    expect(refusedReason({ ...CHOICE, index: 1 })).toBe(
      "'index' and 'total' must be given together",
    );
    expect(refusedReason({ ...CHOICE, total: 2 })).toBe(
      "'index' and 'total' must be given together",
    );
    expect(refusedReason({ ...CHOICE, index: 3, total: 2 })).toBe(
      "'index' must not be more than 'total'",
    );
    expect(refusedReason({ ...CHOICE, index: 0, total: 2 })).toContain('index');
    expect(refusedReason({ ...CHOICE, index: 1, total: 21 })).toContain('total');
    expect(checkAskUserArgs({ ...CHOICE, index: 20, total: 20 }).ok).toBe(true);
  });

  it('refuses a fractional or non-number count with a reason that names the field', () => {
    expect(refusedReason({ ...CHOICE, recommended: 0.5 })).toContain('recommended');
    expect(refusedReason({ ...CHOICE, recommended: '1' })).toContain('recommended');
  });

  it('refuses unknown keys, with a reason that never echoes a value', () => {
    const reason = refusedReason({ ...CHOICE, extra: 'secret-value-xyz' });
    expect(reason).toBe('unknown argument: only the listed arguments are allowed');
    expect(reason).not.toContain('secret-value-xyz');
  });

  it('echoes no value in any refusal', () => {
    const secret = 'SECRET-VALUE-77';
    const cases: unknown[] = [
      { ...CHOICE, kind: secret },
      { ...CHOICE, options: [secret] },
      { ...CHOICE, question: '' },
      { ...CHOICE, recommended: 9, options: [secret] },
    ];
    for (const args of cases) {
      expect(JSON.stringify(checkAskUserArgs(args))).not.toContain(secret);
    }
  });

  it('is the guard the registry uses, and the planner alone has the tool', () => {
    expect(TOOL_ARG_CHECKS.ask_user).toBe(checkAskUserArgs);
    expect(TOOL_SPECS.ask_user.name).toBe('ask_user');
    expect(TOOL_SPECS.ask_user.description).toContain('ends this reply');
    expect(BASE_TOOLS.planner).toContain('ask_user');
    expect(BASE_TOOLS.writer).not.toContain('ask_user');
    expect(BASE_TOOLS.reviewer).not.toContain('ask_user');
    expect(BASE_TOOLS.reader).not.toContain('ask_user');
  });

  it('describes the integer fields with their range in the schema', () => {
    const { properties } = TOOL_SPECS.ask_user.parameters;
    expect(properties['index']).toMatchObject({ type: 'integer', minimum: 1, maximum: 20 });
    expect(properties['total']).toMatchObject({ type: 'integer', minimum: 1, maximum: 20 });
    expect(properties['recommended']).toMatchObject({ type: 'integer', minimum: 0, maximum: 49 });
    expect(TOOL_SPECS.ask_user.parameters.required).toEqual(['kind', 'question', 'options']);
  });
});
