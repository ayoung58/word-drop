// What the Game Over screen says, with no Phaser. The scene draws these lines and the buttons; it decides nothing.
import { streakDisplayLine } from './streakLabels';
import type { GameOverResult } from './session';
import { triesToday } from './menu';

/** What Play sends to the Game Over scene: the session's result, as it is. */
export type GameOverData = GameOverResult;

export interface GameOverModel {
  /** The line under the score: the best (or NEW BEST). Classic: ever. Daily: of today. */
  bestLine: string;
  /** Small lines under it, for Daily: tries and streak. */
  extraLines: string[];
  againLabel: string;
  /** The text the Share button copies, or null when there is nothing to share (Classic). */
  shareText: string | null;
}

export function gameOverModel(r: GameOverData): GameOverModel {
  if (r.mode === 'daily' && r.daily) {
    return {
      bestLine: r.daily.newBest ? 'NEW BEST TODAY' : `BEST TODAY ${r.daily.best}`,
      extraLines: [triesToday(r.daily.tries), streakDisplayLine(r.daily.streak, r.daily.longestStreak)],
      againLabel: 'Try again',
      shareText: r.daily.shareText,
    };
  }
  return { bestLine: r.newBest ? 'NEW BEST' : `BEST ${r.best}`, extraLines: [], againLabel: 'Play again', shareText: null };
}
