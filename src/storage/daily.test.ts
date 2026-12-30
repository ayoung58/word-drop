import { describe, expect, it } from 'vitest';
import { dailyToday, finishDaily, startDailyTry } from './daily';
import { load } from './index';
import type { DailyShare, StoredData } from './index';

const base = (): StoredData => ({ ...load(), settings: { muted: false, reducedMotion: false } });
const share = (score: number, over: Partial<DailyShare> = {}): DailyShare => ({ score, timeMs: 60_000, words: 2, longest: 3, rows: ['GGG'], ...over });

describe('dailyToday', () => {
  it('is empty when no Daily was ever played', () => {
    expect(dailyToday(base(), '2026-11-28')).toEqual({ date: '2026-11-28', tries: 0, best: null });
  });

  it('is empty on a new day: yesterday\'s tries and score do not carry over', () => {
    const data = { ...base(), daily: { date: '2026-11-27', tries: 4, best: share(30) } };
    expect(dailyToday(data, '2026-11-28')).toEqual({ date: '2026-11-28', tries: 0, best: null });
  });

  it('is the saved record on the same day', () => {
    const daily = { date: '2026-11-28', tries: 2, best: share(30) };
    expect(dailyToday({ ...base(), daily }, '2026-11-28')).toEqual(daily);
  });
});

describe('startDailyTry', () => {
  it('counts one try for each new game', () => {
    let data = startDailyTry(base(), '2026-11-28');
    expect(dailyToday(data, '2026-11-28').tries).toBe(1);
    data = startDailyTry(data, '2026-11-28');
    expect(dailyToday(data, '2026-11-28').tries).toBe(2);
  });

  it('starts again at 1 on a new day', () => {
    let data = startDailyTry(startDailyTry(base(), '2026-11-27'), '2026-11-27');
    data = startDailyTry(data, '2026-11-28');
    expect(dailyToday(data, '2026-11-28').tries).toBe(1);
  });

  it('does not touch the streak or the Classic best score (a try is not a finished game)', () => {
    const data = startDailyTry({ ...base(), bestScore: 50, streak: 3, longestStreak: 5, lastPlayedDate: '2026-11-27' }, '2026-11-28');
    expect(data).toMatchObject({ bestScore: 50, streak: 3, longestStreak: 5, lastPlayedDate: '2026-11-27' });
  });

  it('does not change the data it is given', () => {
    const data = base();
    startDailyTry(data, '2026-11-28');
    expect(data.daily).toBeNull();
  });
});

describe('finishDaily', () => {
  const started = (): StoredData => startDailyTry(base(), '2026-11-28');

  it('keeps the first score as the best and says it is new', () => {
    const { data, newBest } = finishDaily(started(), '2026-11-28', share(12));
    expect(newBest).toBe(true);
    expect(dailyToday(data, '2026-11-28').best).toEqual(share(12));
  });

  it('keeps a higher score from a later try', () => {
    const first = finishDaily(started(), '2026-11-28', share(12)).data;
    const { data, newBest } = finishDaily(startDailyTry(first, '2026-11-28'), '2026-11-28', share(20, { rows: ['RRR'] }));
    expect(newBest).toBe(true);
    expect(dailyToday(data, '2026-11-28')).toMatchObject({ tries: 2, best: { score: 20, rows: ['RRR'] } });
  });

  it('keeps the better score when a later try is lower', () => {
    const first = finishDaily(started(), '2026-11-28', share(20)).data;
    const { data, newBest } = finishDaily(startDailyTry(first, '2026-11-28'), '2026-11-28', share(5));
    expect(newBest).toBe(false);
    expect(dailyToday(data, '2026-11-28').best?.score).toBe(20);
  });

  it('gives a tied score to the faster try', () => {
    const first = finishDaily(started(), '2026-11-28', share(20, { timeMs: 50_000 })).data;
    expect(finishDaily(first, '2026-11-28', share(20, { timeMs: 50_001 })).newBest).toBe(false);
    const faster = finishDaily(first, '2026-11-28', share(20, { timeMs: 49_999 }));
    expect(faster.newBest).toBe(true);
    expect(dailyToday(faster.data, '2026-11-28').best?.timeMs).toBe(49_999);
  });

  it('keeps the earlier result when a later try has the same score and the same time', () => {
    const first = finishDaily(started(), '2026-11-28', share(20, { rows: ['FIRST'] })).data;
    const { data, newBest } = finishDaily(startDailyTry(first, '2026-11-28'), '2026-11-28', share(20, { rows: ['SECOND'] }));
    expect(newBest).toBe(false);
    expect(dailyToday(data, '2026-11-28').best?.rows).toEqual(['FIRST']);
  });

  it('accepts a negative score as the first result', () => {
    const { data } = finishDaily(started(), '2026-11-28', share(-8));
    expect(dailyToday(data, '2026-11-28').best?.score).toBe(-8);
  });

  it('counts the day in the streak, once', () => {
    const first = finishDaily({ ...started(), streak: 2, longestStreak: 2, lastPlayedDate: '2026-11-27' }, '2026-11-28', share(1)).data;
    expect(first).toMatchObject({ streak: 3, longestStreak: 3, lastPlayedDate: '2026-11-28' });
    const again = finishDaily(startDailyTry(first, '2026-11-28'), '2026-11-28', share(2)).data;
    expect(again).toMatchObject({ streak: 3, longestStreak: 3 });
  });

  it('does not touch the Classic best score', () => {
    const { data } = finishDaily({ ...started(), bestScore: 40 }, '2026-11-28', share(99));
    expect(data.bestScore).toBe(40);
  });

  it('records the game under the date it was started on, even if the day has changed since', () => {
    const { data } = finishDaily(started(), '2026-11-28', share(7));
    expect(data.daily?.date).toBe('2026-11-28');
  });

  it('still records a result when no try was counted for that date (a save from another version)', () => {
    const { data } = finishDaily(base(), '2026-11-28', share(3));
    expect(dailyToday(data, '2026-11-28')).toMatchObject({ tries: 1, best: { score: 3 } });
  });
});
