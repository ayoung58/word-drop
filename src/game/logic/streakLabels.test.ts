import { describe, expect, it } from 'vitest';
import { streakDisplayLine, streakShareFragment } from './streakLabels';

describe('streakDisplayLine', () => {
  it('shows longest only when the live streak is below the record', () => {
    expect(streakDisplayLine(0, 7)).toBe('DAILY STREAK 0 \u00b7 LONGEST 7');
    expect(streakDisplayLine(4, 9)).toBe('DAILY STREAK 4 \u00b7 LONGEST 9');
    expect(streakDisplayLine(7, 7)).toBe('DAILY STREAK 7');
    expect(streakDisplayLine(9, 7)).toBe('DAILY STREAK 9');
  });
});

describe('streakShareFragment', () => {
  it('uses sentence case and the same longest rule', () => {
    expect(streakShareFragment(4, 9)).toBe('Streak 4 (longest 9)');
    expect(streakShareFragment(2, 2)).toBe('Streak 2');
  });
});