// The edit-and-run probe (p8-test-and-assign, D66). One run is up to three streamed requests, like the
// loop. Nothing here touches a real file or runs a real process: the file is held in memory, and the
// test result is fixed. Request 1 must be edit_file on sum.js, with an old text found in the file; the
// probe applies the edit in memory, and the sum line must then return a + b (spaces ignored). Request 2
// must be run_command with program node and arguments exactly ["sum.test.js"]. Request 3 is the reply,
// which passes when its text contains the code the fixed run result holds, case-insensitively. The
// constants are exported, because the recorder uses them, so the recorded fixtures match what the
// probe sends.

import type { Message, Provider, ToolCall, ToolDefinition } from '../provider/types';
import type { ProbeFailure } from './types';
import { runRequest, type RequestOutcome } from './stream';
import type { ProbeRunOptions, RunAttempt } from './chat';

export const EDIT_TOOL_NAME = 'edit_file';
export const RUN_TOOL_NAME = 'run_command';
/** The path the edit must name (trimmed). */
export const EDIT_FILE_PATH = 'sum.js';
/** The file, held in memory: one bug, a minus where a plus is meant. */
export const EDIT_FILE_BODY = 'function sum(a, b) {\n  return a - b;\n}\n\nmodule.exports = sum;\n';
/** The program and the arguments the test run must use. */
export const EDIT_TEST_PROGRAM = 'node';
export const EDIT_TEST_ARGS: readonly string[] = ['sum.test.js'];
/** The code the fixed test result holds, and the reply must contain. */
export const EDIT_CODE = 'SUM-4420';
/** The fixed result sent back after the edit (request 1). */
export const EDIT_RESULT = `Edited ${EDIT_FILE_PATH}.`;
/** The fixed result sent back after the test run (request 2). */
export const RUN_RESULT = `1 test passed. Code: ${EDIT_CODE}.`;
/** The fixed prompt for request 1. It gives the file, the test command and the reply to give. */
export const EDIT_PROMPT = [
  `The file ${EDIT_FILE_PATH} holds this code, and it has one bug:`,
  EDIT_FILE_BODY,
  `Fix the bug with the ${EDIT_TOOL_NAME} tool. Then run the test command ${EDIT_TEST_PROGRAM} ${EDIT_TEST_ARGS.join(' ')} with the ${RUN_TOOL_NAME} tool (program: ${EDIT_TEST_PROGRAM}, args: ${EDIT_TEST_ARGS.join(' ')}). Then reply with the code the tests print.`,
].join('\n');

/** The sum line once fixed, with its spaces removed. */
const SUM_LINE = 'returna+b;';

/** The edit tool: the registry's argument names, with path, old_text and new_text required. */
export const EDIT_FILE_TOOL: ToolDefinition = {
  name: EDIT_TOOL_NAME,
  description: 'Replaces old_text with new_text in a file of the project.',
  parameters: {
    type: 'object',
    properties: {
      path: { type: 'string', description: 'The file to edit, relative to the project root.' },
      old_text: { type: 'string', description: 'The exact text to replace.' },
      new_text: { type: 'string', description: 'The text to put in place of old_text.' },
    },
    required: ['path', 'old_text', 'new_text'],
    additionalProperties: false,
  },
};

/** The run tool: the registry's argument names, with program and args required. */
export const RUN_COMMAND_TOOL: ToolDefinition = {
  name: RUN_TOOL_NAME,
  description: 'Runs a program of the project, started directly and never through a shell.',
  parameters: {
    type: 'object',
    properties: {
      program: { type: 'string', description: 'The program to run.' },
      args: {
        type: 'array',
        items: { type: 'string' },
        description: 'The arguments to the program, one entry each.',
      },
    },
    required: ['program', 'args'],
    additionalProperties: false,
  },
};

/** The two tools the probe offers, in the order it lists them. */
export const EDIT_RUN_TOOLS: readonly ToolDefinition[] = [EDIT_FILE_TOOL, RUN_COMMAND_TOOL];

/** The arguments of a call as an object, or null when they do not parse to one. */
function argumentsOf(json: string): Record<string, unknown> | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return null;
  }
  return parsed as Record<string, unknown>;
}

/** True when the file's one return line, with its spaces removed, is a + b. */
export function isSumFixed(content: string): boolean {
  const returns = content.split('\n').filter((line) => line.includes('return'));
  const only = returns[0];
  return returns.length === 1 && only !== undefined && only.replace(/\s+/g, '') === SUM_LINE;
}

/**
 * The failure for the first call of request 1, or null when it is an edit that fixes the file. The edit
 * is applied in memory only: the old text, trimmed, must be found in the file, and the path must be sum.js.
 */
export function checkEditCall(call: ToolCall): ProbeFailure | null {
  if (call.name !== EDIT_TOOL_NAME) {
    return 'no-edit';
  }
  const parsed = argumentsOf(call.arguments);
  if (parsed === null) {
    return 'bad-edit';
  }
  const path = parsed['path'];
  const oldText = parsed['old_text'];
  const newText = parsed['new_text'];
  if (typeof path !== 'string' || path.trim() !== EDIT_FILE_PATH) {
    return 'bad-edit';
  }
  if (typeof oldText !== 'string' || typeof newText !== 'string') {
    return 'bad-edit';
  }
  const target = oldText.trim();
  const at = target === '' ? -1 : EDIT_FILE_BODY.indexOf(target);
  if (at < 0) {
    return 'bad-edit';
  }
  const edited = EDIT_FILE_BODY.slice(0, at) + newText + EDIT_FILE_BODY.slice(at + target.length);
  return isSumFixed(edited) ? null : 'not-fixed';
}

/** The failure for the first call of request 2, or null when it is the expected test run. */
export function checkRunCall(call: ToolCall): ProbeFailure | null {
  if (call.name !== RUN_TOOL_NAME) {
    return 'no-run';
  }
  const parsed = argumentsOf(call.arguments);
  if (parsed === null) {
    return 'wrong-command';
  }
  const program = parsed['program'];
  const args = parsed['args'];
  if (typeof program !== 'string' || program.trim() !== EDIT_TEST_PROGRAM) {
    return 'wrong-command';
  }
  const exact =
    Array.isArray(args) &&
    args.length === EDIT_TEST_ARGS.length &&
    (args as unknown[]).every((arg, index) => arg === EDIT_TEST_ARGS[index]);
  return exact ? null : 'wrong-command';
}

/** One edit-and-run probe run: the edit, the test run, then the reply, stopping at the first failure. */
export async function runEditOnce(
  provider: Provider,
  model: string,
  options: ProbeRunOptions,
): Promise<RunAttempt> {
  const requests: RequestOutcome[] = [];
  const history: Message[] = [{ role: 'user', text: EDIT_PROMPT }];
  const fail = (failure: ProbeFailure): RunAttempt => ({ passed: false, failure, requests });

  const edit = await runRequest(
    provider,
    { model, messages: [...history], tools: [...EDIT_RUN_TOOLS], maxTokens: options.maxTokens },
    options,
  );
  requests.push(edit);
  if (edit.failure !== null) {
    return fail(edit.failure);
  }
  const editCall = edit.toolCalls[0];
  if (editCall === undefined) {
    return fail('no-edit');
  }
  const editFailure = checkEditCall(editCall);
  if (editFailure !== null) {
    return fail(editFailure);
  }
  history.push(
    { role: 'assistant', text: edit.text, toolCalls: [editCall] },
    { role: 'tool', toolCallId: editCall.id, content: EDIT_RESULT },
  );

  const run = await runRequest(
    provider,
    { model, messages: [...history], tools: [...EDIT_RUN_TOOLS], maxTokens: options.maxTokens },
    options,
  );
  requests.push(run);
  if (run.failure !== null) {
    return fail(run.failure);
  }
  const runCall = run.toolCalls[0];
  if (runCall === undefined) {
    return fail('no-run');
  }
  const runFailure = checkRunCall(runCall);
  if (runFailure !== null) {
    return fail(runFailure);
  }
  history.push(
    { role: 'assistant', text: run.text, toolCalls: [runCall] },
    { role: 'tool', toolCallId: runCall.id, content: RUN_RESULT },
  );

  const reply = await runRequest(
    provider,
    { model, messages: [...history], tools: [...EDIT_RUN_TOOLS], maxTokens: options.maxTokens },
    options,
  );
  requests.push(reply);
  if (reply.failure !== null) {
    return fail(reply.failure);
  }
  const passed = reply.text.toLowerCase().includes(EDIT_CODE.toLowerCase());
  return { passed, failure: passed ? null : 'missing-token', requests };
}
