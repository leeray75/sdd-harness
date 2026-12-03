import { describe, expect, it } from 'vitest';
import { makeToolRunner } from '../../src/main/agent/host';
import { localEnvironment } from '../../src/main/env';

// The ask_user runner (p5-chat-blocks, D53): it touches no file, returns ok with the output asked, and refuses bad
// arguments with the guard's fixed reason.

const ASK = { kind: 'choice', question: 'Which path?', options: ['Plain', 'Detailed'] };

describe('makeToolRunner: ask_user (D53)', () => {
  it('returns ok with the output asked, for valid arguments, without touching the root', async () => {
    const runner = makeToolRunner(localEnvironment(), '/no/such/root/for/ask');
    const result = await runner({ job: 'planner', tool: 'ask_user', args: ASK });
    expect(result).toEqual({ ok: true, output: 'asked' });
  });

  it('refuses invalid arguments with the guard reason, and never echoes a value', async () => {
    const runner = makeToolRunner(localEnvironment(), '/no/such/root/for/ask');
    const result = await runner({
      job: 'planner',
      tool: 'ask_user',
      args: { kind: 'choice', question: 'Q', options: ['only-one-secret-label'] },
    });
    expect(result).toEqual({ ok: false, reason: 'a choice card needs 2 to 4 options' });
  });
});
