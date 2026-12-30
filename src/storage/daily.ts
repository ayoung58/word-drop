// Today's Daily record: how many tries, and the best finished result. Pure functions on StoredData:
// the caller loads, calls one of these and saves, so tests need no browser storage.
import { beats } from './best';
import type { DailyRecord, DailyShare, StoredData } from './index';
import { countDay } from './streak';

/** The record for `date`. A record from another day is not carried over: every day starts at 0 tries. */
export function dailyToday(data: StoredData, date: string): DailyRecord {
  return data.daily && data.daily.date === date ? data.daily : { date, tries: 0, best: null };
}

/**
 * One more try for the day. Called when the first piece lands in a new Daily attempt (not on opening the game).
 * Continue is the same try; exit or restart before any piece lands does not call this.
 */
export function startDailyTry(data: StoredData, date: string): StoredData {
  const today = dailyToday(data, date);
  return { ...data, daily: { ...today, tries: today.tries + 1 } };
}

/**
 * A Daily game was finished (the board filled, or the player ended it). The better result is kept: the higher
 * score, or the faster game when the scores are equal (see best.ts). The day counts for the streak. The Classic best is left alone:
 * the two modes have different boards, so their scores cannot be compared.
 */
export function finishDaily(data: StoredData, date: string, result: DailyShare): { data: StoredData; newBest: boolean } {
  const today = dailyToday(data, date);
  const newBest = today.best === null || beats(result, today.best);
  const daily: DailyRecord = { date, tries: Math.max(today.tries, 1), best: newBest ? result : today.best };
  return { data: { ...data, ...countDay(data, date), daily }, newBest };
}
