// Starts the agent process and connects it to the router. Electron imports live here,
// not in the router, so the router stays unit testable.

import { app, utilityProcess, type UtilityProcess } from 'electron';
import { join } from 'node:path';
import { createInterface } from 'node:readline';
import { validateAgentToMainMessage, type MainToAgentMessage } from '../../shared/agent-protocol';
import {
  checkAskUserArgs,
  checkEditFileArgs,
  checkListFilesArgs,
  checkReadFileArgs,
  checkReadTicketArgs,
  checkRunCommandArgs,
  checkSearchTextArgs,
  checkWriteFileArgs,
  isToolName,
} from '../../shared/tools';
import { log } from '../log';
import { detectCommands, rootMarkerFiles, type DetectedCommands } from '../commands/detect';
import { toolEnvironment } from '../env';
import type { Environment } from '../env/types';
import { makeCommandCheck } from '../policy/command-allowlist';
import {
  DEFAULT_POLICY_CONTEXT,
  denyAllCommands,
  type CommandCheck,
  type LiveSpec,
  type PolicyContext,
} from '../policy/context';
import { checkToolCall } from '../policy/gate';
import { logRuleEvent, type RuleEvent } from '../policy/rule-event';
import { createElectronSecretStore } from '../secrets/electron';
import { editFileInRoot } from '../tools/edit-file';
import { listFilesInRoot } from '../tools/list-files';
import { readFileInRoot } from '../tools/read-file';
import { runCommandInRoot } from '../tools/run-command';
import { searchTextInRoot } from '../tools/search-text';
import { defaultTicketSource, makeReadTicket, type TicketSource } from '../tools/read-ticket';
import { writeFileInRoot } from '../tools/write-file';
import { decideModelKey } from './model-key';
import { handleAgentMessage, type RouterDeps, type ToolRunResult, type ToolRunner } from './router';

const SELFCHECK_FLAG = 'HARNESS_AGENT_SELFCHECK';
const SPIKE_FLAG = 'HARNESS_AGENT_SPIKE';
const SPIKE_ROOT_VAR = 'HARNESS_SPIKE_ROOT';

/** OS basics the agent needs to run. Nothing else from the app's environment is passed. */
const OS_VARS = [
  'PATH',
  'Path',
  'SystemRoot',
  'WINDIR',
  'TEMP',
  'TMP',
  'HOME',
  'USERPROFILE',
  'LANG',
];
/** Dev flags for the agent. */
const FLAG_VARS = [SELFCHECK_FLAG, SPIKE_FLAG];
/**
 * Spike settings for the agent. Passed only when SPIKE_FLAG is '1'. The key is not here: main
 * sends it in a `model-key` message (D25), so no key variable ever reaches the agent's env.
 */
const SPIKE_VARS = [
  'HARNESS_SPIKE_BASE_URL',
  'HARNESS_SPIKE_MODEL',
  'HARNESS_SPIKE_PROVIDER',
  'HARNESS_SPIKE_PRESET',
  'HARNESS_SPIKE_HEADERS',
];

/** Options main sets for the tool runners. The agent cannot set any of them. */
export interface ToolRunnerOptions {
  /** Timeout for run_command in milliseconds. Unset means the runner's 10 minute default. */
  commandTimeoutMs?: number;
  /** Where read_ticket reads from. Unset means the default source, which says none is configured. */
  ticketSource?: TicketSource;
  /** The command check run_command calls are checked against again. Unset means deny every command. */
  commandCheck?: CommandCheck;
  /** Receives the network and revert events of run_command. Unset means none are reported. */
  onRuleEvent?: (event: RuleEvent) => void;
}

/** Gives the open feature and its spec state at the moment of a call (D36). */
export type LiveSupplier = () => LiveSpec;

/**
 * The context for one call: the base context, with the feature and the spec state from the live
 * supplier when there is one. With no supplier, the base context is used as it is.
 */
export function contextFor(base: PolicyContext, live?: LiveSupplier): PolicyContext {
  if (live === undefined) {
    return base;
  }
  const { feature, spec } = live();
  return { ...base, feature, spec };
}

/**
 * The command policy for a root (D31): the allowlist detected from the root's markers, used by
 * the gate and by the runner. With no root, the default context stays deny-all. `contextNow`
 * gives each call's context, following the live supplier (D36) when one is given.
 */
export async function commandPolicyFor(
  env: Environment,
  root: string | undefined,
  live?: LiveSupplier,
): Promise<{
  policyContext: PolicyContext;
  commandCheck: CommandCheck;
  /** The detected forms of the root (D31); none when there is no root. The activity log reads the test forms. */
  detected: DetectedCommands;
  contextNow: () => PolicyContext;
}> {
  if (!root) {
    return {
      policyContext: DEFAULT_POLICY_CONTEXT,
      commandCheck: denyAllCommands,
      detected: { test: [], build: [] },
      contextNow: () => contextFor(DEFAULT_POLICY_CONTEXT, live),
    };
  }
  const markers = await rootMarkerFiles(toolEnvironment(env), root);
  const detected = detectCommands(markers);
  const commandCheck = makeCommandCheck(detected);
  const policyContext: PolicyContext = { ...DEFAULT_POLICY_CONTEXT, commandCheck };
  return {
    policyContext,
    commandCheck,
    detected,
    contextNow: () => contextFor(policyContext, live),
  };
}

const NO_SUCH_TOOL = 'no such tool';

function refused(reason: string): Promise<ToolRunResult> {
  return Promise.resolve({ ok: false, reason });
}

/**
 * Runs an allowed tool call. The name must be in the registry, and the arguments must pass
 * that tool's guard, before its runner is called. Every runner works inside the one `root`
 * given to main. A name that is not in the registry, or arguments that fail the guard, give
 * a `failed` result without running anything. Whether the job may call the tool at all is
 * decided by the gate before this runs.
 */
export function makeToolRunner(
  env: Environment,
  root: string | undefined,
  options: ToolRunnerOptions = {},
): ToolRunner {
  const readTicket = makeReadTicket(options.ticketSource ?? defaultTicketSource);
  const commandOptions = { timeoutMs: options.commandTimeoutMs };
  const commandCheck = options.commandCheck ?? denyAllCommands;
  const onRuleEvent = options.onRuleEvent ?? (() => undefined);
  // The tools see the environment without its git part (D41).
  const tools = toolEnvironment(env);

  return ({ job, tool, args }) => {
    if (!isToolName(tool)) {
      return refused(NO_SUCH_TOOL);
    }
    switch (tool) {
      case 'read_file': {
        const checked = checkReadFileArgs(args);
        return checked.ok
          ? readFileInRoot(tools, root, checked.args.path)
          : refused(checked.reason);
      }
      case 'list_files': {
        const checked = checkListFilesArgs(args);
        return checked.ok ? listFilesInRoot(tools, root, checked.args) : refused(checked.reason);
      }
      case 'search_text': {
        const checked = checkSearchTextArgs(args);
        return checked.ok ? searchTextInRoot(tools, root, checked.args) : refused(checked.reason);
      }
      case 'write_file': {
        const checked = checkWriteFileArgs(args);
        return checked.ok ? writeFileInRoot(tools, root, checked.args) : refused(checked.reason);
      }
      case 'edit_file': {
        const checked = checkEditFileArgs(args);
        return checked.ok ? editFileInRoot(tools, root, checked.args) : refused(checked.reason);
      }
      case 'run_command': {
        const checked = checkRunCommandArgs(args);
        return checked.ok
          ? runCommandInRoot(
              tools,
              root,
              checked.args,
              { job, check: commandCheck, onRuleEvent },
              commandOptions,
            )
          : refused(checked.reason);
      }
      case 'read_ticket': {
        const checked = checkReadTicketArgs(args);
        return checked.ok ? readTicket(checked.args) : refused(checked.reason);
      }
      case 'ask_user': {
        // Touches no file. The loop ends the reply on this result; the question is shown by main (D53).
        const checked = checkAskUserArgs(args);
        return checked.ok
          ? Promise.resolve({ ok: true, output: 'asked' })
          : refused(checked.reason);
      }
      default:
        return refused(NO_SUCH_TOOL);
    }
  };
}

/**
 * The name used to compare two variable names. On win32 names are case-insensitive, so the
 * comparison key is upper-cased; elsewhere the name is compared as it is.
 */
function compareKey(name: string, platform: NodeJS.Platform): string {
  return platform === 'win32' ? name.toUpperCase() : name;
}

/**
 * The environment the agent gets: an allowlist of the app's variables. On win32 names match
 * case-insensitively (the parent's spelling is kept, and a name is passed once); on other
 * platforms they match exactly. The spike variables are included only when the spike flag
 * is '1'. Everything else (API keys for other providers, the root, COMSPEC and the rest of
 * the app's environment) is dropped.
 */
export function agentEnv(parent: NodeJS.ProcessEnv, platform: NodeJS.Platform): NodeJS.ProcessEnv {
  const allowedNames = [...OS_VARS, ...FLAG_VARS];
  const parentNames = Object.keys(parent).filter((name) => parent[name] !== undefined);

  // The spike flag is read with the same matching rule as the other names.
  const spikeFlagKey = parentNames.find(
    (name) => compareKey(name, platform) === compareKey(SPIKE_FLAG, platform),
  );
  if (spikeFlagKey !== undefined && parent[spikeFlagKey] === '1') {
    allowedNames.push(...SPIKE_VARS);
  }

  const allowed = new Set(allowedNames.map((name) => compareKey(name, platform)));
  const env: NodeJS.ProcessEnv = {};
  const passed = new Set<string>();
  for (const name of parentNames) {
    const key = compareKey(name, platform);
    if (allowed.has(key) && !passed.has(key)) {
      passed.add(key);
      env[name] = parent[name];
    }
  }
  return env;
}

/** Copies the agent's output lines into main's log, unchanged. */
function forwardLines(stream: NodeJS.ReadableStream | null, toStderr: boolean): void {
  if (!stream) {
    return;
  }
  createInterface({ input: stream }).on('line', (line) => {
    log.forward(line, toStderr);
  });
}

/**
 * Forks the agent after app ready and routes its messages. The agent is not restarted:
 * an unexpected exit is logged with its code and nothing else happens. `live` gives the open
 * feature and its spec state for each tool call (D36); without it the default context is used.
 */
export async function startAgentHost(env: Environment, live?: LiveSupplier): Promise<void> {
  // The command policy is built once from the root's markers (D31); with no root it stays deny-all.
  // It is read before the agent is forked, so no agent message arrives before the router is ready.
  const root = process.env[SPIKE_ROOT_VAR];
  const { commandCheck, contextNow } = await commandPolicyFor(env, root, live);

  let stopping = false;

  const child: UtilityProcess = utilityProcess.fork(join(__dirname, 'agent.js'), [], {
    serviceName: 'SDD Harness agent',
    stdio: 'pipe',
    env: agentEnv(process.env, process.platform),
  });

  forwardLines(child.stdout, false);
  forwardLines(child.stderr, true);

  const runTool = makeToolRunner(env, root, { commandCheck, onRuleEvent: logRuleEvent(log) });
  const routerDeps: RouterDeps = {
    checkToolCall: (request) => checkToolCall(request, contextNow()),
    runTool,
    onRuleEvent: logRuleEvent(log),
    logger: log,
  };

  // The key is sent once per agent process, after its pong (D25). The store is built here,
  // which is after app ready; it reads the disk only when a key is asked for.
  const store = createElectronSecretStore();
  const spikeFlag = process.env[SPIKE_FLAG] === '1';
  let modelKeySent = false;

  child.on('message', (message: unknown) => {
    const parsed = validateAgentToMainMessage(message);
    const isPong = parsed.ok && parsed.message.type === 'pong';
    handleAgentMessage(message, routerDeps)
      .then((outcome) => {
        if (outcome.reply) {
          child.postMessage(outcome.reply);
        }
        if (outcome.ready) {
          const ping: MainToAgentMessage = { type: 'ping' };
          child.postMessage(ping);
        }
        if (isPong && !modelKeySent) {
          modelKeySent = true;
          const keyMessage = decideModelKey({ spikeFlag, store, logger: log });
          if (keyMessage) {
            child.postMessage(keyMessage);
          }
        }
      })
      .catch(() => {
        log.error('agent message could not be handled');
      });
  });

  child.on('exit', (code: number) => {
    if (stopping) {
      log.info('agent stopped');
      return;
    }
    log.error(`agent exited unexpectedly with code ${code}; not restarting`);
  });

  // Mark the stop as ours before killing, so the exit is not logged as unexpected.
  app.once('before-quit', () => {
    stopping = true;
    child.kill();
  });
}
