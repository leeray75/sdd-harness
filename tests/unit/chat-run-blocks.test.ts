import { describe, expect, it } from 'vitest';
import {
  CHAT_RUN_REASONS,
  SPEC_LOCKED_TEXT,
  featureStartedText,
  stepPathText,
  stepTextOf,
} from '../../src/shared/chat-run';

describe('stepTextOf (D53, Design §3)', () => {
  it('gives the fixed text of each planner tool, with the call path', () => {
    expect(stepTextOf('read_file', 'docs/a.md', true)).toBe('Read docs/a.md');
    expect(stepTextOf('list_files', 'docs', true)).toBe('Listed docs');
    expect(stepTextOf('search_text', 'src', true)).toBe('Searched the project');
    expect(stepTextOf('write_file', 'docs/specs/x/PLAN.md', true)).toBe(
      'Wrote docs/specs/x/PLAN.md',
    );
    expect(stepTextOf('edit_file', 'docs/specs/x/SPECS.md', true)).toBe(
      'Edited docs/specs/x/SPECS.md',
    );
    expect(stepTextOf('read_ticket', null, true)).toBe('Read the ticket');
  });

  it('marks a refused call with the Couldn-t text of its verb', () => {
    expect(stepTextOf('read_file', 'a.md', false)).toBe("Couldn't read a.md");
    expect(stepTextOf('write_file', 'a.md', false)).toBe("Couldn't write a.md");
    expect(stepTextOf('search_text', null, false)).toBe("Couldn't search the project");
  });

  it('uses the project when the call has no usable path', () => {
    expect(stepTextOf('list_files', null, true)).toBe('Listed the project');
    expect(stepTextOf('read_file', '   ', true)).toBe('Read the project');
  });

  it('cuts a long path to 120 characters with an ellipsis', () => {
    const long = 'p'.repeat(200);
    const shown = stepPathText(long);
    expect(Array.from(shown)).toHaveLength(120);
    expect(shown.endsWith('…')).toBe(true);
    expect(stepPathText('short')).toBe('short');
  });
});

describe('event texts and refusal reasons (D53)', () => {
  it('has the two event lines of Design §3', () => {
    expect(featureStartedText('p5-chat-blocks')).toBe('Started the feature p5-chat-blocks');
    expect(SPEC_LOCKED_TEXT).toBe('Spec locked · code changes are now allowed');
  });

  it('has the answer refusals of Design §3', () => {
    expect(CHAT_RUN_REASONS.notOpen).toBe('This question can no longer be answered.');
    expect(CHAT_RUN_REASONS.badChoice).toBe('That choice is not one of the options.');
  });
});
