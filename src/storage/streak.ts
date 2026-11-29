// The Daily streak: consecutive calendar days with a finished Daily game. Pure functions on ISO dates
// ('2026-11-28'), so they can be tested without a clock. The caller says what "today" is (its local date).

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Days since 1970-01-01 for an ISO date, or NaN. UTC is used only as a calendar: it has no daylight saving jumps. */
function dayNumber(date: string): number {
  const m = ISO.exec(date);
  if (!m) return NaN;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(y, mo - 1, d);
  const back = new Date(ms);
  // Date.UTC rolls 2026-13-40 over to a real date; reject it so a damaged save cannot pass as a day.
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo - 1 || back.getUTCDate() !== d) return NaN;
  return ms / 86_400_000;
}

/** Whole calendar days from `from` to `to`. Negative if `to` is earlier, NaN if either is not a date. */
export function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from);
}

export interface StreakData {
  streak: number;
  longestStreak: number;
  /** The last day a Daily was finished, or ''. */
  lastPlayedDate: string;
}

/** A Daily was finished on `date`. Returns the new streak fields (the input is not changed). */
export function countDay(data: StreakData, date: string): StreakData {
  const gap = daysBetween(data.lastPlayedDate, date);
  // The same day again, or an earlier one: nothing to count. (Also repairs a longest streak that is behind.)
  if (gap <= 0) return { ...data, longestStreak: Math.max(data.longestStreak, data.streak) };
  const streak = gap === 1 ? data.streak + 1 : 1;
  return { streak, longestStreak: Math.max(data.longestStreak, streak), lastPlayedDate: date };
}

/**
 * The streak to show today. It only survives if the last finished Daily was today or yesterday: the stored number
 * is not rewritten when a day is missed (nothing is played then), so this is where it shows as 0.
 */
export function currentStreak(data: Pick<StreakData, 'streak' | 'lastPlayedDate'>, today: string): number {
  const gap = daysBetween(data.lastPlayedDate, today);
  return gap === 0 || gap === 1 ? data.streak : 0;
}

