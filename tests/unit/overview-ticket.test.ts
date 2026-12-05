// The ticket the overview keeps for a feature (p6-stepper-and-header, AC6): ticketTextOf in src/shared/project-overview.ts.
// Trimmed, control characters removed, at most 64 characters, and '' when absent.

import { describe, expect, it } from 'vitest';
import { MAX_TICKET_CHARS, ticketTextOf } from '../../src/shared/project-overview';

describe('ticketTextOf (AC6)', () => {
  it('keeps a ticket as it is', () => {
    expect(ticketTextOf('7')).toBe('7');
    expect(ticketTextOf('acme/widgets#7')).toBe('acme/widgets#7');
  });

  it('gives "" for an absent value', () => {
    expect(ticketTextOf('')).toBe('');
  });

  it('trims the ends', () => {
    expect(ticketTextOf('  #7\t ')).toBe('#7');
  });

  it('removes control characters, including the ones inside the value', () => {
    expect(ticketTextOf('\u0007#7\n')).toBe('#7');
    expect(ticketTextOf('acme/wid\u0000gets#7')).toBe('acme/widgets#7');
    expect(ticketTextOf('a\u007fb')).toBe('ab');
  });

  it('cuts a long ticket to 64 characters', () => {
    const long = 'x'.repeat(200);
    const cut = ticketTextOf(long);
    expect(MAX_TICKET_CHARS).toBe(64);
    expect(cut).toBe('x'.repeat(64));
  });

  it('counts characters, not code units, and trims the end again after a cut', () => {
    const emoji = '\u{1F680}'.repeat(70);
    expect(Array.from(ticketTextOf(emoji))).toHaveLength(64);
    const spaced = `${'a'.repeat(63)} b`;
    expect(ticketTextOf(spaced)).toBe('a'.repeat(63));
  });
});
