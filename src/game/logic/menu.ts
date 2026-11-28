// What the main menu shows and what pressing Classic does, with no Phaser, so Vitest can check it.
import type { ModeId, SavedGame, StoredData } from '../../storage';
import { restorableGame } from './saves';

/** The name is a small play on words: WORD and DROP share the D. */
export const TITLE = 'WORDROP';
export const DAILY_NOTE = 'Coming soon';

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
  streakLine: string;
  classic: { saved: SavedSummary | null };
  daily: { available: boolean; note: string };
}

function summarize(saved: SavedGame | null): SavedSummary | null {
  const state = restorableGame(saved);
  if (!saved || !state) return null;
  const pieces = state.placed === 1 ? '1 piece' : `${state.placed} pieces`;
  return { score: saved.score, placed: state.placed, line: `Score ${saved.score} \u00b7 ${pieces} placed` };
}

export function menuModel(store: MenuStore): MenuModel {
  const data = store.load();
  return {
    bestLine: `BEST ${data.bestScore}`,
    streakLine: `STREAK ${data.streak}`,
    classic: { saved: summarize(store.loadGame('classic')) },
    // Daily (and the streak that goes with it) arrives in M4.3.
    daily: { available: false, note: DAILY_NOTE },
  };
}

/** Pressing Classic: with a saved game, ask Continue or New game; without one, just start. */
export function classicChoice(model: MenuModel): 'ask' | 'new' {
  return model.classic.saved ? 'ask' : 'new';
}
