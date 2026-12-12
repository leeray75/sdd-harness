// The activity recorder (p7-activity-log, D62). It turns a build's tool calls, rule events and app events into records of
// the shared Build activity types, each with its ISO time from the injected clock. It is the one place that stamps a
// time, and the one place that names the record kinds. Main only, with no file or Electron import: the sink is injected,
// and the store (store.ts) writes what the sink gets.
//
// A record holds only the fields the derivation shows: the job, the tool, the sanitized target, the allowed flag, the
// fixed reason of a refusal, the test flag and the passed flag, a revert's action, and an app event's kind and numbers.
// Nothing else from a call (no argument value, file content or command output) reaches it. A throwing sink is caught:
// the log is best effort and never changes a call's outcome.

import {
  ACTIVITY_TOOLS,
  type ActivityJob,
  type ActivityRecord,
  type ActivityTool,
  type AppEvent,
} from '../../shared/build-activity';
import { cleanSwitch } from '../../shared/model-switch';
import type { RuleEvent } from '../policy/rule-event';

/** One tool call as the runner reports it, after its gate decision (and after the run, when it ran). */
export interface ToolActivity {
  job: ActivityJob | 'planner';
  /** The registry name of the tool, or any other name, which records as `unknown`. */
  tool: string;
  /** The sanitized target: a path, a program or a ticket id (rule-event.ts). */
  target: string;
  allowed: boolean;
  /** The fixed reason of a refusal. */
  reason?: string;
  /** run_command only: the program and arguments match a detected test form (D31). */
  test?: boolean;
  /** run_command only, after it ran: true only for run_command's status line `exit code 0` (job-runner.ts commandPassed). */
  passed?: boolean;
}

/** The recorder the job runner and the build controller write to. */
export interface ActivityRecorder {
  /** A tool call: allowed (after it ran) or refused. `ask_user` is not recorded. */
  tool(call: ToolActivity): void;
  /** A revert or a proxy-only network event. A gate decision is not a rule record: the tool call is. */
  rule(event: RuleEvent): void;
  /** One app event of the build loop. */
  app(event: AppEvent): void;
}

export interface ActivityRecorderOptions {
  /** The clock. Each record's time is its ISO form. */
  now: () => Date;
  /** Receives each record, in the order the events happened. */
  sink: (record: ActivityRecord) => void;
}

/** The tool name a record holds: the registry name, or `unknown` for any other name. */
export function activityToolOf(name: string): ActivityTool {
  return (ACTIVITY_TOOLS as readonly string[]).includes(name) ? (name as ActivityTool) : 'unknown';
}

/** The build's two jobs. The planner's calls are not part of the build's activity (D52, the chat shows its own steps). */
function buildJob(job: string): ActivityJob | null {
  return job === 'writer' || job === 'reviewer' ? job : null;
}

/** Builds the recorder over a clock and a sink. */
export function createActivityRecorder(options: ActivityRecorderOptions): ActivityRecorder {
  const emit = (build: (at: string) => ActivityRecord | null): void => {
    try {
      const record = build(options.now().toISOString());
      if (record !== null) options.sink(record);
    } catch {
      // The log is best effort; the call's own outcome does not depend on it.
    }
  };

  return {
    tool(call) {
      emit((at) => {
        const job = buildJob(call.job);
        if (job === null || call.tool === 'ask_user') return null;
        const record: ActivityRecord = {
          kind: 'tool',
          at,
          job,
          tool: activityToolOf(call.tool),
          target: call.target,
          allowed: call.allowed,
        };
        if (!call.allowed) record.reason = call.reason ?? 'denied by policy';
        if (call.test !== undefined) record.test = call.test;
        if (call.passed !== undefined) record.passed = call.passed;
        return record;
      });
    },
    rule(event) {
      emit((at) => {
        if (event.kind === 'revert') {
          const job = buildJob(event.job);
          if (job === null) return null;
          return {
            kind: 'rule',
            rule: 'reverted',
            at,
            job,
            target: event.target,
            action: event.action,
          };
        }
        if (event.kind === 'network') {
          return { kind: 'rule', rule: 'network', at, job: 'writer', target: event.target };
        }
        // A gate decision: an allowed one is the tool call's own record, a denied one is the refused call's.
        return null;
      });
    },
    app(event) {
      // A model name comes from a server or a user: it is cleaned and bounded again here, so no stored line holds more
      // than plain text (p8-backup-switch-over, G5).
      const safe: AppEvent =
        event.kind === 'model-switched' ? { ...event, ...cleanSwitch(event) } : event;
      emit((at) => ({ kind: 'app', at, job: null, event: safe }));
    },
  };
}
