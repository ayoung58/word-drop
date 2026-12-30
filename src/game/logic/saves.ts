// Which saved games can be continued. A save is plain JSON from the player's own storage, so it is checked
// before use: a game from an older version, or damaged data, must be dropped, never crash the game or play wrongly.
import { BOARD_H, BOARD_W, STATE_VERSION } from '../../core/config';
import { dailySeed } from '../../core/rng';
import type { GameState } from '../../core/types';
import type { SavedGame } from '../../storage';

export function toSavedGame(state: GameState, score: number, elapsedMs: number): SavedGame {
  return { version: STATE_VERSION, score, elapsedMs, state };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isStringList = (v: unknown): boolean => Array.isArray(v) && v.every((x) => typeof x === 'string');

function isCell(v: unknown): boolean {
  if (v === null) return true;
  if (!isObject(v)) return false;
  return v.kind === 'filler' || (v.kind === 'letter' && typeof v.letter === 'string');
}

/** A rectangle of the current board size, with every item passing `ok`. */
function isBoardShaped(v: unknown, ok: (item: unknown) => boolean): boolean {
  return Array.isArray(v) && v.length === BOARD_H && v.every((row) => Array.isArray(row) && row.length === BOARD_W && row.every(ok));
}

function isPieceOnBoard(v: unknown, grid: unknown[][]): boolean {
  if (!isObject(v) || !isNumber(v.row) || !isNumber(v.col) || !Array.isArray(v.left) || typeof v.kind !== 'string' || typeof v.fromReserve !== 'boolean') return false;
  const { row, col } = v;
  if (!Number.isInteger(row) || !Number.isInteger(col) || row < 0 || row >= BOARD_H || col < 0 || col >= BOARD_W) return false;
  // A piece inside a tile could never have happened in a real game.
  return grid[row]?.[col] === null;
}

const isRng = (v: unknown): boolean => isObject(v) && isNumber(v.s);

/** Empty, a filler, or a letter waiting in the reserve. */
function isReserve(v: unknown): boolean {
  if (v === null) return true;
  if (!isObject(v)) return false;
  return v.kind === 'filler' ? v.letter === null : (v.kind === 'vowel' || v.kind === 'consonant') && typeof v.letter === 'string';
}

function isCurrentState(v: unknown): v is GameState {
  if (!isObject(v)) return false;
  if (!isBoardShaped(v.grid, isCell) || !isBoardShaped(v.premium, isNumber)) return false;
  if (v.over !== false || !isPieceOnBoard(v.piece, v.grid as unknown[][])) return false;
  if (!isObject(v.rng) || !isRng(v.rng.vowel) || !isRng(v.rng.consonant) || !isObject(v.charges)) return false;
  if (!isStringList(v.vowelQueue) || !isStringList(v.consonantQueue)) return false;
  if (typeof v.lastType !== 'string' || !isReserve(v.reserve) || typeof v.reserveLocked !== 'boolean') return false;
  return [v.seed, v.placed, v.spent, v.freezeTicksLeft, v.charges.wildcard, v.charges.freeze].every(isNumber);
}

/** The game to continue, or null when there is no save or it cannot be played with this version of the game. */
export function restorableGame(saved: SavedGame | null): GameState | null {
  if (!saved || saved.version !== STATE_VERSION || !isNumber(saved.elapsedMs) || saved.elapsedMs < 0) return null;
  return isCurrentState(saved.state) ? saved.state : null;
}

/**
 * A Daily game can only be continued on the day it was started: it is today's board, and after midnight there is a new one.
 * An older one is treated as no save at all (it simply expires; it never counted for the streak, as it was not finished).
 */
export function restorableDaily(saved: SavedGame | null, today: string): GameState | null {
  const state = restorableGame(saved);
  return state && state.mode === 'daily' && state.seed === dailySeed(today) ? state : null;
}