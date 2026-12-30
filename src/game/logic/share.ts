// The result of a finished Daily game, as a short text a player can paste anywhere. It has no letters, so it
// spoils nothing for friends who have not played yet. Pure functions: the scene only copies the text.
import { BOARD_H, BOARD_W } from '../../core/config';
import type { Evaluation, GameState } from '../../core/types';
import type { DailyShare } from '../../storage';
import { streakShareFragment } from './streakLabels';
import { badCells, markWords } from './labels';

/** One character per cell, as saved: F filler, R letter in a bad run, G closed word, Y open word, L any other letter, . empty. */
export type CellCode = 'F' | 'R' | 'G' | 'Y' | 'L' | '.';

/** The squares the share text draws. Black for fillers, green and red as in the game, and yellow for a word never closed. */
export const EMOJI: Record<CellCode, string> = { F: '\u2b1b', R: '\ud83d\udfe5', G: '\ud83d\udfe9', Y: '\ud83d\udfe8', L: '\ud83d\udfe6', '.': '\u2b1c' };

/**
 * The final board, top row first. A letter that is in a scored word and also in a bad run shows red: it cost
 * points, and a result that hid that would look better than it was.
 */
export function boardRows(state: GameState, evaluation: Evaluation): string[] {
  const marks = markWords(evaluation.words);
  const bad = badCells(evaluation.badRuns);
  const rows: string[] = [];
  for (let r = 0; r < BOARD_H; r++) {
    let row = '';
    for (let c = 0; c < BOARD_W; c++) {
      const cell = state.grid[r]?.[c] ?? null;
      const key = `${r},${c}`;
      const mark = marks.get(key);
      const code: CellCode = cell === null ? '.' : cell.kind === 'filler' ? 'F' : bad.has(key) ? 'R' : mark === 'scored' ? 'G' : mark === 'open' ? 'Y' : 'L';
      row += code;
    }
    rows.push(row);
  }
  return rows;
}

/** What is kept of a finished game: its score, its playing time, its closed words and its board. */
export function shareResult(state: GameState, evaluation: Evaluation, timeMs: number): DailyShare {
  const closed = evaluation.words.filter((w) => w.closed);
  return {
    score: evaluation.score,
    timeMs,
    words: closed.length,
    longest: closed.reduce((most, w) => Math.max(most, w.text.length), 0),
    rows: boardRows(state, evaluation),
  };
}

const plural = (n: number, one: string, many: string): string => `${n} ${n === 1 ? one : many}`;

/** The text to share for a date: the best result of the day, the tries it took, and the streak. */
export function shareText(date: string, result: DailyShare, tries: number, streaks: { streak: number; longestStreak: number }): string {
  const found = plural(result.words, 'word', 'words');
  const words = result.longest > 0 ? `${found} \u00b7 longest ${result.longest}` : found;
  const board = result.rows.map((row) => [...row].map((code) => EMOJI[code as CellCode] ?? EMOJI['.']).join(''));
  return [
    `WORDROP Daily ${date}`,
    `Score ${result.score} \u00b7 ${words}`,
    `${plural(tries, 'try', 'tries')} \u00b7 ${streakShareFragment(streaks.streak, streaks.longestStreak)}`,
    ...board,
  ].join('\n');
}
