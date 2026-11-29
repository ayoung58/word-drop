import { describe, expect, it } from 'vitest';
import { localDate } from './dates';

describe('localDate', () => {
  it('is the date on the player\'s own clock, with zero padding', () => {
    expect(localDate(new Date(2026, 10, 28, 9, 5))).toBe('2026-11-28');
    expect(localDate(new Date(2026, 0, 3, 12))).toBe('2026-01-03');
  });

  it('changes at local midnight, not at UTC midnight', () => {
    expect(localDate(new Date(2026, 10, 28, 23, 59, 59))).toBe('2026-11-28');
    expect(localDate(new Date(2026, 10, 29, 0, 0, 0))).toBe('2026-11-29');
  });

  it('handles month ends, year ends and a leap day', () => {
    expect(localDate(new Date(2026, 11, 31, 23, 30))).toBe('2026-12-31');
    expect(localDate(new Date(2027, 0, 1, 0, 30))).toBe('2027-01-01');
    expect(localDate(new Date(2028, 1, 29, 12))).toBe('2028-02-29');
  });
});
