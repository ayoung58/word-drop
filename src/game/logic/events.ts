// What just happened on the board, as a plain list. Play.ts turns each event into an animation or a sound,
// so the decision "did a word just score?" lives here, where Vitest can check it, and not in Phaser code.
import { nextEmptyCell } from '../../core/board';
import type { Action, GameState, WordHit } from '../../core/types';

/** Words of at least this many letters get the bigger pulse. */
export const LONG_WORD = 5;

export type ChangeEvent =
  /** A piece came to rest at this cell. */
  | { type: 'landed'; row: number; col: number }
  /** A word closed that was not closed before. `pulse` is 2 for a long word, otherwise 1. */
  | { type: 'wordScored'; cells: [number, number][]; length: number; pulse: 1 | 2 }
  /** One chime for the whole change; its length is the longest new word, so two words do not play two chimes. */
  | { type: 'chime'; length: number }
  | { type: 'shoveled'; row: number; col: number }
  | { type: 'switched' }
  | { type: 'powerup' }
  /** Finishing early put a filler in this cell. */
  | { type: 'filled'; row: number; col: number };

/** Identifies a word by where it is and what it says, so the same word is recognised before and after a move. */
const wordKey = (w: WordHit): string => `${w.direction}:${w.cells[0]?.join(',') ?? ''}:${w.text}`;

/**
 * Compares the state before and after an action.
 * `previousWords` and `words` are the words found on the board before and after (from core's evaluate).
 * An action that changed nothing (a move into a wall, a shovel on an empty cell) gives an empty list.
 */
export function describeChange(before: GameState, after: GameState, action: Action, previousWords: readonly WordHit[], words: readonly WordHit[]): ChangeEvent[] {
  const events: ChangeEvent[] = [];

  // `placed` only goes up when a piece lands, whether by gravity or by a soft drop.
  if (after.placed > before.placed && before.piece) {
    events.push({ type: 'landed', row: before.piece.row, col: before.piece.col });
  }

  const alreadyClosed = new Set(previousWords.filter((w) => w.closed).map(wordKey));
  const fresh = words.filter((w) => w.closed && !alreadyClosed.has(wordKey(w)));
  for (const w of fresh) events.push({ type: 'wordScored', cells: w.cells, length: w.text.length, pulse: w.text.length >= LONG_WORD ? 2 : 1 });
  if (fresh.length > 0) events.push({ type: 'chime', length: Math.max(...fresh.map((w) => w.text.length)) });

  // A shovel counts only if it cost points: one aimed at an empty cell does nothing.
  if (action.type === 'shovel' && after.spent > before.spent) {
    events.push({ type: 'shoveled', row: action.row, col: action.col });
  } else if (action.type === 'switch' && before.piece?.kind !== after.piece?.kind) {
    events.push({ type: 'switched' });
  } else if (action.type === 'reserve' && (before.reserve === null) !== (after.reserve === null)) {
    // Putting a piece in or taking one out changes what is falling, so it looks and sounds like a switch.
    events.push({ type: 'switched' });
  } else if ((action.type === 'wildcard' || action.type === 'freeze') && after.charges[action.type] !== before.charges[action.type]) {
    events.push({ type: 'powerup' });
  } else if (action.type === 'fill') {
    // The filler went into the cell that was next in line before the action.
    const cell = nextEmptyCell(before.grid);
    if (cell) events.push({ type: 'filled', row: cell.row, col: cell.col });
  }
  return events;
}
