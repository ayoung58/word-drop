// How the Daily streak is worded on screen and in share text (not part of what gets saved).

/** Menu and Daily game-over. Longest only when the live streak is below the record (a goal after a miss). */
export function streakDisplayLine(current: number, longest: number): string {
  const line = `DAILY STREAK ${current}`;
  return current < longest ? `${line} \u00b7 LONGEST ${longest}` : line;
}

/** Share text (sentence case). Same longest rule as `streakDisplayLine`. */
export function streakShareFragment(current: number, longest: number): string {
  const line = `Streak ${current}`;
  return current < longest ? `${line} (longest ${longest})` : line;
}