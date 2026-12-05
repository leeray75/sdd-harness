// The Workspace header's stepper and chips (p6-stepper-and-header, AC3, AC9, AC10), rendered to static markup: the
// stepper's list and aria-current, the ticket chip's two forms, and the lock chip's two states. The renderer has no DOM
// test environment, so these checks read the markup.

import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LockChip, TicketChip } from '../../src/renderer/workspace/HeaderChips';
import { StageStepper } from '../../src/renderer/workspace/StageStepper';
import { stepperOf } from '../../src/shared/stage-stepper';

function render(element: ReturnType<typeof createElement>): string {
  return renderToStaticMarkup(element);
}

describe('StageStepper (Design §6)', () => {
  it('is an ol named Progress with six items, and aria-current on the current one only', () => {
    const markup = render(
      createElement(StageStepper, {
        items: stepperOf({ kind: 'feature', node: 'spec-drafted', questionOpen: false }),
      }),
    );
    expect(markup).toContain('<ol aria-label="Progress"');
    expect(markup.match(/<li/g)).toHaveLength(6);
    expect(markup.match(/aria-current="step"/g)).toHaveLength(1);
    expect(markup).toMatch(/aria-current="step"[^>]*>.*?Spec/s);
  });

  it('shows the current status as text, amber for a wait on the user', () => {
    const markup = render(
      createElement(StageStepper, {
        items: stepperOf({ kind: 'feature', node: 'spec-drafted', questionOpen: false }),
      }),
    );
    expect(markup).toContain('stage-stepper__dot--amber');
    expect(markup).toContain('waiting on you');
  });

  it('shows a working stage in blue with in progress', () => {
    const markup = render(
      createElement(StageStepper, {
        items: stepperOf({ kind: 'feature', node: 'implementing', questionOpen: false }),
      }),
    );
    expect(markup).toContain('stage-stepper__dot--blue');
    expect(markup).toContain('in progress');
  });

  it('has no aria-current for a closed feature, and shows six done items', () => {
    const markup = render(
      createElement(StageStepper, {
        items: stepperOf({ kind: 'feature', node: 'closed', questionOpen: false }),
      }),
    );
    expect(markup).not.toContain('aria-current');
    expect(markup.match(/stage-stepper__item--done/g)).toHaveLength(6);
  });
});

describe('TicketChip (D56, AC9)', () => {
  it('is a button named Open <ticket> on GitHub when it opens the issue, with the icon', () => {
    const markup = render(
      createElement(TicketChip, { ticket: '7', opensIssue: true, onOpen: () => undefined }),
    );
    expect(markup).toContain('<button');
    expect(markup).toContain('type="button"');
    expect(markup).toContain('aria-label="Open 7 on GitHub"');
    expect(markup).toContain('<svg');
  });

  it('is plain text with no button and no icon when it does not open an issue', () => {
    const markup = render(
      createElement(TicketChip, {
        ticket: 'other/gadgets#7',
        opensIssue: false,
        onOpen: () => undefined,
      }),
    );
    expect(markup).not.toContain('<button');
    expect(markup).not.toContain('aria-label');
    expect(markup).not.toContain('<svg');
    expect(markup).toContain('other/gadgets#7');
  });
});

describe('LockChip (G2)', () => {
  it('reads Code changes allowed with the open-lock state', () => {
    const markup = render(createElement(LockChip, { state: 'allowed' }));
    expect(markup).toContain('Code changes allowed');
    expect(markup).toContain('header-chip--allowed');
  });

  it('reads Code locked until a spec is approved in the locked state', () => {
    const markup = render(createElement(LockChip, { state: 'locked' }));
    expect(markup).toContain('Code locked until a spec is approved');
    expect(markup).not.toContain('header-chip--allowed');
  });
});
