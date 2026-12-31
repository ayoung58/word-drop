import { BOARD_W, FREEZE_TICKS, SHOVEL_COST, START_CHARGES } from './config';
import { cellAt, collapseColumn, createGrid, createPremium, inBounds, isFree, nearestFreeColumn, nextEmptyCell, setCell, spawnColumn } from './board';
import { canUseReserve, refillQueues, returnLetter, setPieceKind } from './pieces';
import { createRng, hashSeed } from './rng';
import type { Action, GameMode, GameState, Piece, SwitchTarget } from './types';

/** Creates a new game. The same seed always gives the same premium squares and the same letters. */
export function createGame(seed: number, mode: GameMode = 'classic'): GameState {
  const s: GameState = {
    seed,
    rng: { vowel: createRng(hashSeed(`vowel:${seed}`)), consonant: createRng(hashSeed(`consonant:${seed}`)) },
    grid: createGrid(),
    premium: createPremium(createRng(seed)),
    piece: null,
    vowelQueue: [],
    consonantQueue: [],
    lastType: 'vowel',
    placed: 0,
    spent: 0,
    charges: { ...START_CHARGES },
    reserve: null,
    reserveLocked: false,
    freezeTicksLeft: 0,
    over: false,
  };
  // Only Daily is marked, so a Classic state is exactly what it was before modes existed (the replay fingerprints rely on it).
  if (mode !== 'classic') s.mode = mode;
  refillQueues(s);
  spawn(s);
  return s;
}

/**
 * Applies one player action or gravity tick and returns the new state.
 * The state you pass in is never changed. Invalid actions return an unchanged copy.
 */
export function step(state: GameState, action: Action): GameState {
  if (state.over) return state;
  const s = structuredClone(state);
  switch (action.type) {
    case 'moveLeft':
      move(s, -1);
      break;
    case 'moveRight':
      move(s, 1);
      break;
    case 'drop':
      fall(s);
      break;
    case 'tick':
      if (s.freezeTicksLeft > 0) s.freezeTicksLeft--;
      else fall(s);
      break;
    case 'switch':
      switchPiece(s, action.to);
      break;
    case 'wildcard':
      useWildcard(s);
      break;
    case 'reserve':
      useReserve(s);
      break;
    case 'freeze':
      if (s.charges.freeze > 0) {
        s.charges.freeze--;
        s.freezeTicksLeft = FREEZE_TICKS;
      }
      break;
    case 'shovel':
      useShovel(s, action.row, action.col);
      break;
    case 'fill':
      fillNext(s);
      break;
  }
  return s;
}

/**
 * The falling piece goes back to the top of its column, as when the player switches type. Used when a saved
 * game is continued, so the player never resumes with a piece about to land. The column is still free at row 0:
 * the piece fell through those cells, and tiles only ever move down.
 */
export function restartDrop(state: GameState): GameState {
  if (!state.piece) return state;
  const s = structuredClone(state);
  if (s.piece) s.piece.row = 0;
  return s;
}

/**
 * Finishing early: like the end of a game of Go, the empty space is filled in. The fillers are walls,
 * so any word still waiting for a wall closes and scores. They are free (see `freeFillers`).
 */
function fillNext(s: GameState): void {
  s.piece = null;
  const cell = nextEmptyCell(s.grid);
  if (cell) {
    setCell(s.grid, cell.row, cell.col, { kind: 'filler' });
    s.freeFillers = (s.freeFillers ?? 0) + 1;
  }
  if (nextEmptyCell(s.grid) === null) s.over = true;
}

function spawn(s: GameState): void {
  const col = spawnColumn(s.grid);
  if (col === null) {
    s.piece = null;
    s.over = true;
    return;
  }
  const piece: Piece = { row: 0, col, kind: 'vowel', letter: null, left: [], fromReserve: false };
  setPieceKind(s, piece, s.lastType);
  s.piece = piece;
}

function move(s: GameState, dir: -1 | 1): void {
  const p = s.piece;
  if (!p) return;
  // On the top row a full column is skipped, so the piece can still reach an open column past it.
  // Lower down an occupied cell is a wall: the piece cannot slide through a tile.
  if (p.row === 0) {
    for (let col = p.col + dir; col >= 0 && col < BOARD_W; col += dir) {
      if (isFree(s.grid, 0, col)) {
        p.col = col;
        return;
      }
    }
    return;
  }
  const col = p.col + dir;
  if (col >= 0 && col < BOARD_W && isFree(s.grid, p.row, col)) p.col = col;
}

function fall(s: GameState): void {
  const p = s.piece;
  if (!p) return;
  if (isFree(s.grid, p.row + 1, p.col)) {
    p.row++;
    return;
  }
  setCell(s.grid, p.row, p.col, p.kind === 'filler' ? { kind: 'filler' } : { kind: 'letter', letter: p.letter ?? '?' });
  s.placed++;
  s.reserveLocked = false;
  spawn(s);
}

function switchPiece(s: GameState, to: SwitchTarget): void {
  const p = s.piece;
  if (!p || p.fromReserve || p.kind === to || p.left.includes(to)) return;
  if (p.kind === 'wildcard') s.charges.wildcard++;
  else p.left.push(p.kind);
  setPieceKind(s, p, to);
  p.row = 0;
}

function useWildcard(s: GameState): void {
  const p = s.piece;
  if (!p || p.fromReserve || s.charges.wildcard < 1 || (p.kind !== 'vowel' && p.kind !== 'consonant')) return;
  // The piece is already a wildcard that fell from a bag, so a charge would buy nothing.
  if (p.letter === '?') return;
  s.charges.wildcard--;
  setPieceKind(s, p, 'wildcard');
}

/** One button does both: an empty reserve takes the falling piece, a full one gives its piece back to be placed. */
function useReserve(s: GameState): void {
  const p = s.piece;
  if (!p || !canUseReserve(s)) return;
  if (s.reserve) {
    if (p.kind === 'wildcard') s.charges.wildcard++;
    returnLetter(s, p);
    // `lastType` is left alone, so the piece after this one is the type the player was using before.
    p.kind = s.reserve.kind;
    p.letter = s.reserve.letter;
    p.fromReserve = true;
    s.reserve = null;
  } else if (p.kind !== 'wildcard') {
    s.reserve = { kind: p.kind, letter: p.letter };
    s.reserveLocked = true;
    p.letter = null; // it is in the reserve now, so it must not go back to its queue
    setPieceKind(s, p, p.kind);
  }
  p.row = 0;
}

function useShovel(s: GameState, row: number, col: number): void {
  if (!inBounds(row, col) || cellAt(s.grid, row, col) === null) return;
  setCell(s.grid, row, col, null);
  s.spent += SHOVEL_COST;
  collapseColumn(s.grid, col);
  const p = s.piece;
  if (p && !isFree(s.grid, p.row, p.col)) {
    const free = nearestFreeColumn(s.grid, p.row, p.col);
    if (free !== null) p.col = free;
  }
}
