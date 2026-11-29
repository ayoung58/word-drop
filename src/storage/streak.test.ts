import { describe, expect, it } from 'vitest';
import { countDay, currentStreak, daysBetween } from './streak';

describe('daysBetween', () => {
  it('counts days inside a month, across months and across years', () => {
    expect(daysBetween('2026-11-27', '2026-11-28')).toBe(1);
    expect(daysBetween('2026-11-30', '2026-12-01')).toBe(1);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(daysBetween('2026-11-28', '2026-11-28')).toBe(0);
    expect(daysBetween('2026-11-01', '2026-12-01')).toBe(30);
  });

  it('knows leap years: 2028 has a 29 February, 2027 does not', () => {
    expect(daysBetween('2028-02-28', '2028-03-01')).toBe(2);
    expect(daysBetween('2027-02-28', '2027-03-01')).toBe(1);
  });

  it('is negative when the second date is earlier', () => {
    expect(daysBetween('2026-11-28', '2026-11-27')).toBe(-1);
  });

  it('counts calendar days, so a daylight saving change never makes a day 23 or 25 hours long', () => {
    // Clocks change on these dates in many time zones; the count must still be exactly one.
    expect(daysBetween('2026-03-08', '2026-03-09')).toBe(1);
    expect(daysBetween('2026-10-31', '2026-11-01')).toBe(1);
    expect(daysBetween('2026-11-01', '2026-11-02')).toBe(1);
  });

  it('gives NaN for something that is not a date', () => {
    expect(daysBetween('', '2026-11-28')).toBeNaN();
    expect(daysBetween('yesterday', '2026-11-28')).toBeNaN();
    expect(daysBetween('2026-13-40', '2026-11-28')).toBeNaN();
  });
});

describe('countDay', () => {
  const start = { streak: 0, longestStreak: 0, lastPlayedDate: '' };

  it('starts a streak of 1 on the first finished Daily', () => {
    expect(countDay(start, '2026-11-28')).toEqual({ streak: 1, longestStreak: 1, lastPlayedDate: '2026-11-28' });
  });

  it('adds one for the next day', () => {
    const after = countDay({ streak: 3, longestStreak: 3, lastPlayedDate: '2026-11-27' }, '2026-11-28');
    expect(after).toEqual({ streak: 4, longestStreak: 4, lastPlayedDate: '2026-11-28' });
  });

  it('does not count a second game on the same day', () => {
    const same = { streak: 3, longestStreak: 5, lastPlayedDate: '2026-11-28' };
    expect(countDay(same, '2026-11-28')).toEqual(same);
  });

  it('starts again at 1 after a missed day, and remembers the longest streak ever', () => {
    const after = countDay({ streak: 6, longestStreak: 6, lastPlayedDate: '2026-11-25' }, '2026-11-28');
    expect(after).toEqual({ streak: 1, longestStreak: 6, lastPlayedDate: '2026-11-28' });
  });

  it('continues over a month end and a year end', () => {
    expect(countDay({ streak: 2, longestStreak: 2, lastPlayedDate: '2026-11-30' }, '2026-12-01').streak).toBe(3);
    expect(countDay({ streak: 2, longestStreak: 2, lastPlayedDate: '2026-12-31' }, '2027-01-01').streak).toBe(3);
    expect(countDay({ streak: 2, longestStreak: 2, lastPlayedDate: '2028-02-29' }, '2028-03-01').streak).toBe(3);
  });

  it('ignores an earlier date (a game that started before midnight and finished after it, or a clock set back)', () => {
    const later = { streak: 4, longestStreak: 4, lastPlayedDate: '2026-11-28' };
    expect(countDay(later, '2026-11-27')).toEqual(later);
  });

  it('repairs a longest streak that is behind the current one (a save from before it was kept)', () => {
    expect(countDay({ streak: 5, longestStreak: 0, lastPlayedDate: '2026-11-28' }, '2026-11-28').longestStreak).toBe(5);
  });
});

describe('currentStreak', () => {
  it('is the saved streak on the day it was earned and the day after', () => {
    expect(currentStreak({ streak: 4, lastPlayedDate: '2026-11-28' }, '2026-11-28')).toBe(4);
    expect(currentStreak({ streak: 4, lastPlayedDate: '2026-11-28' }, '2026-11-29')).toBe(4);
  });

  it('is 0 once a day was missed, even though nothing was saved yet', () => {
    expect(currentStreak({ streak: 4, lastPlayedDate: '2026-11-28' }, '2026-11-30')).toBe(0);
  });

  it('is 0 when no Daily was ever finished', () => {
    expect(currentStreak({ streak: 0, lastPlayedDate: '' }, '2026-11-28')).toBe(0);
  });

  it('is 0 for a last date that is in the future (a clock set back), rather than a made-up number', () => {
    expect(currentStreak({ streak: 4, lastPlayedDate: '2026-12-05' }, '2026-11-28')).toBe(0);
  });
});
