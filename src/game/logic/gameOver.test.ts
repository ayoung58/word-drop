import { describe, expect, it } from 'vitest';
import { gameOverModel } from './gameOver';
import type { GameOverData } from './gameOver';

const classic: GameOverData = { mode: 'classic', score: 20, best: 35, newBest: false, daily: null };
const daily = (over: Partial<NonNullable<GameOverData['daily']>> = {}, top: Partial<GameOverData> = {}): GameOverData => ({
  mode: 'daily',
  score: 20,
  best: 35,
  newBest: false,
  daily: { date: '2026-11-28', tries: 3, best: 35, newBest: false, streak: 4, longestStreak: 9, shareText: 'TEXT', ...over },
  ...top,
});

describe('gameOverModel for Classic', () => {
  it('shows the best score, and a plain Play again', () => {
    expect(gameOverModel(classic)).toEqual({ bestLine: 'BEST 35', extraLines: [], againLabel: 'Play again', shareText: null });
  });

  it('says NEW BEST with a new best', () => {
    expect(gameOverModel({ ...classic, newBest: true, best: 20 }).bestLine).toBe('NEW BEST');
  });
});

describe('gameOverModel for Daily', () => {
  it('shows today\'s best, the tries and the streak, and has text to share', () => {
    expect(gameOverModel(daily())).toEqual({
      bestLine: 'BEST TODAY 35',
      extraLines: ['3 tries today', 'DAILY STREAK 4 \u00b7 LONGEST 9'],
      againLabel: 'Try again',
      shareText: 'TEXT',
    });
  });

  it('says NEW BEST TODAY with a new best of the day', () => {
    expect(gameOverModel(daily({ newBest: true }, { newBest: true })).bestLine).toBe('NEW BEST TODAY');
  });

  it('says "1 try today" in the singular', () => {
    expect(gameOverModel(daily({ tries: 1 })).extraLines[0]).toBe('1 try today');
  });

  it('hides longest on the game-over screen when it matches the streak', () => {
    expect(gameOverModel(daily({ streak: 5, longestStreak: 5 })).extraLines[1]).toBe('DAILY STREAK 5');
  });

  it('falls back to a plain screen for a Daily result without its details', () => {
    expect(gameOverModel({ ...classic, mode: 'daily' }).shareText).toBeNull();
  });
});
