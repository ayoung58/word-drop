// What the main menu shows and what pressing Classic or Daily does, with no Phaser, so Vitest can check it.
import type { ModeId, SavedGame, StoredData } from '../../storage';
import { dailyToday } from '../../storage/daily';
import { currentStreak } from '../../storage/streak';
import { streakDisplayLine } from './streakLabels';
import { restorableDaily, restorableGame } from './saves';

/** The name is a small play on words: WORD and DROP share the D. */
export const TITLE = 'WORDROP';

/** Only the parts of storage the menu reads, so tests can pass a fake. */
export interface MenuStore {
  load(): StoredData;
  loadGame(mode: ModeId): SavedGame | null;
}

export interface SavedSummary {
  score: number;
  placed: number;
  /** For the Continue prompt, e.g. "Score 14 · 6 pieces placed". */
  line: string;
}

export interface MenuModel {
  bestLine: string;
  /** Daily streak on the menu, e.g. "DAILY STREAK 3 · LONGEST 7". */
  streakLine: string;
  /** The player has finished or skipped the tutorial. */
  tutorialSeen: boolean;
  classic: { saved: SavedSummary | null };
  daily: {
    /** A Daily game started today and not finished. A game from an earlier day has expired and is not here. */
    saved: SavedSummary | null;
    /** Tries today. */
    tries: number;
    /** Small text under "Daily", e.g. "3 tries today", or null before the first try. */
    triesLine: string | null;
  };
}

function summarize(state: ReturnType<typeof restorableGame>, saved: SavedGame | null): SavedSummary | null {
  if (!saved || !state) return null;
  const pieces = state.placed === 1 ? '1 piece' : `${state.placed} pieces`;
  return { score: saved.score, placed: state.placed, line: `Score ${saved.score} \u00b7 ${pieces} placed` };
}

/** The small print of the Continue prompt: what choosing New game costs. */
export const NEW_GAME_NOTE: Record<ModeId, string> = {
  classic: 'A new game discards the saved one.',
  daily: 'A new game counts as another try.',
};

/** "1 try today" or "3 tries today". */
export const triesToday = (tries: number): string => `${tries} ${tries === 1 ? 'try' : 'tries'} today`;

/** `today` is the player's local date ('2026-11-28'); the scene reads the clock and passes it in. */
export function menuModel(store: MenuStore, today: string): MenuModel {
  const data = store.load();
  const record = dailyToday(data, today);
  const classic = store.loadGame('classic');
  const daily = store.loadGame('daily');
  const current = currentStreak(data, today);
  return {
    bestLine: `BEST SCORE ${data.bestScore}`,
    streakLine: streakDisplayLine(current, Math.max(data.longestStreak, current)),
    tutorialSeen: data.tutorialSeen,
    classic: { saved: summarize(restorableGame(classic), classic) },
    daily: {
      saved: summarize(restorableDaily(daily, today), daily),
      tries: record.tries,
      triesLine: record.tries > 0 ? triesToday(record.tries) : null,
    },
  };
}

type Choice = 'ask' | 'tutorial' | 'new';

/**
 * Pressing Classic or Daily. With a saved game, ask Continue or New game (that player has clearly played before).
 * Otherwise the first time ever starts the tutorial, and after that a new game starts straight away.
 */
function choice(saved: SavedSummary | null, tutorialSeen: boolean): Choice {
  if (saved) return 'ask';
  return tutorialSeen ? 'new' : 'tutorial';
}

export const classicChoice = (model: MenuModel): Choice => choice(model.classic.saved, model.tutorialSeen);
export const dailyChoice = (model: MenuModel): Choice => choice(model.daily.saved, model.tutorialSeen);
