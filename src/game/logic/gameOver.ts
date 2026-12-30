// What the Game Over screen says, with no Phaser. The scene draws these lines and the buttons; it decides nothing.
import { streakDisplayLine } from './streakLabels';
import type { GameOverResult } from './session';
import { triesToday } from './menu';
import { formatTime } from './time';

/** What Play sends to the Game Over scene: the session's result, as it is. */
export type GameOverData = GameOverResult;

export interface GameOverModel {
  /** How long this game took, e.g. "TIME 3:42". */
  timeLine: string;
  /** The line under the score: the best (or NEW BEST). Classic: ever. Daily: of today. */
  bestLine: string;
  /** Small lines under it, for Daily: tries and streak. */
  extraLines: string[];
  againLabel: string;
  /** The text the Share button copies, or null when there is nothing to share (Classic). */
  shareText: string | null;
}

/** "35", or "35 · 3:10" when the time of the best game is known. */
const bestWithTime = (score: number, timeMs: number | null): string => (timeMs === null ? String(score) : `${score} \u00b7 ${formatTime(timeMs)}`);

export function gameOverModel(r: GameOverData): GameOverModel {
  const timeLine = `TIME ${formatTime(r.timeMs)}`;
  if (r.mode === 'daily' && r.daily) {
    return {
      timeLine,
      bestLine: r.daily.newBest ? 'NEW BEST TODAY' : `BEST TODAY ${bestWithTime(r.daily.best, r.bestTimeMs)}`,
      extraLines: [triesToday(r.daily.tries), streakDisplayLine(r.daily.streak, r.daily.longestStreak)],
      againLabel: 'Try again',
      shareText: r.daily.shareText,
    };
  }
  return { timeLine, bestLine: r.newBest ? 'NEW BEST' : `BEST ${bestWithTime(r.best, r.bestTimeMs)}`, extraLines: [], againLabel: 'Play again', shareText: null };
}
