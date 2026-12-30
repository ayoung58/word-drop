// Which of two finished games is the better one. Classic and Daily share this, and a leaderboard can use it later,
// so the tie rule is written down exactly once.

export interface Result {
  score: number;
  /** Null for a result from before the game had a clock. */
  timeMs: number | null;
}

/**
 * True when `a` is strictly better than `b`: a higher score, or the same score in less time.
 * An unknown time counts as slower than any known one, so an old record can still be improved on.
 */
export function beats(a: Result, b: Result): boolean {
  if (a.score !== b.score) return a.score > b.score;
  return (a.timeMs ?? Infinity) < (b.timeMs ?? Infinity);
}
