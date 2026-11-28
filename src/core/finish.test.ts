import { describe, expect, it } from 'vitest';
import { cellAt, setCell } from './board';
import { BOARD_H, BOARD_W } from './config';
import { createGame, step } from './game';
import { evaluate } from './scoring';
import type { Action, GameState } from './types';
import { createDictionary } from './words';

const dict = createDictionary(['CAT', 'DOG']);
const fill: Action = { type: 'fill' };

/** Fills until the game is over (or fails the test if it never ends). */
function fillAll(state: GameState): GameState {
  let s = state;
  for (let i = 0; i < BOARD_W * BOARD_H + 1 && !s.over; i++) s = step(s, fill);
  return s;
}

const emptyCells = (s: GameState): number => s.grid.flat().filter((c) => c === null).length;

describe('finishing early (the fill action)', () => {
  it('puts a filler in the lowest empty cell, reading left to right, and drops the falling piece', () => {
    const s = step(createGame(1), fill);
    expect(cellAt(s.grid, BOARD_H - 1, 0)).toEqual({ kind: 'filler' });
    expect(s.piece).toBeNull();
    expect(s.over).toBe(false);
  });

  it('goes along the bottom row, then up to the next row', () => {
    let s = createGame(1);
    for (let i = 0; i < BOARD_W + 1; i++) s = step(s, fill);
    expect(cellAt(s.grid, BOARD_H - 1, BOARD_W - 1)).toEqual({ kind: 'filler' });
    expect(cellAt(s.grid, BOARD_H - 2, 0)).toEqual({ kind: 'filler' });
    expect(cellAt(s.grid, BOARD_H - 2, 1)).toBeNull();
  });

  it('skips cells that already hold a tile', () => {
    const s = createGame(1);
    setCell(s.grid, BOARD_H - 1, 0, { kind: 'letter', letter: 'A' });
    const after = step(s, fill);
    expect(cellAt(after.grid, BOARD_H - 1, 0)).toEqual({ kind: 'letter', letter: 'A' });
    expect(cellAt(after.grid, BOARD_H - 1, 1)).toEqual({ kind: 'filler' });
  });

  it('fills one cell per action and ends the game when none are left', () => {
    let s = createGame(3);
    const empty = emptyCells(s);
    s = step(s, fill);
    expect(emptyCells(s)).toBe(empty - 1);
    s = fillAll(s);
    expect(s.over).toBe(true);
    expect(emptyCells(s)).toBe(0);
    expect(s.piece).toBeNull();
  });

  it('counts the fill-ins neither as placed pieces nor as shovel use', () => {
    const s = fillAll(createGame(3));
    expect(s.placed).toBe(0);
    expect(s.spent).toBe(0);
  });

  it('keeps the tiles that were already on the board', () => {
    const s = createGame(1);
    setCell(s.grid, BOARD_H - 1, 3, { kind: 'letter', letter: 'Q' });
    const end = fillAll(s);
    expect(cellAt(end.grid, BOARD_H - 1, 3)).toEqual({ kind: 'letter', letter: 'Q' });
  });

  it('never changes the state it was given', () => {
    const s = createGame(4);
    const snapshot = JSON.stringify(s);
    step(s, fill);
    expect(JSON.stringify(s)).toBe(snapshot);
  });

  it('does nothing once the game is over', () => {
    const end = fillAll(createGame(2));
    expect(step(end, fill)).toBe(end);
  });

  it('ends a game that was already part way through, from any seed', () => {
    for (let seed = 0; seed < 20; seed++) {
      let s = createGame(seed);
      for (let i = 0; i < 30; i++) s = step(s, i % 3 === 0 ? { type: 'moveLeft' } : { type: 'drop' });
      expect(fillAll(s).over, `seed ${seed}`).toBe(true);
    }
  });

  it('is plain data: a game saved as JSON half way through filling finishes the same way', () => {
    let s = createGame(5);
    for (let i = 0; i < 25; i++) s = step(s, fill);
    const restored = JSON.parse(JSON.stringify(s)) as GameState;
    expect(fillAll(restored)).toEqual(fillAll(s));
  });
});

describe('what finishing early does to the score', () => {
  /** CAT on the bottom row with an empty cell after it: valid, but not closed, so it does not score yet. */
  function openCat(): GameState {
    const s = createGame(1);
    'CAT'.split('').forEach((letter, col) => setCell(s.grid, BOARD_H - 1, col, { kind: 'letter', letter }));
    return s;
  }

  it('closes a pending word, so it scores (the fillers act as walls)', () => {
    const s = openCat();
    expect(evaluate(s, dict).words[0]?.closed).toBe(false);
    expect(evaluate(s, dict).score).toBe(0);
    const end = fillAll(s);
    const cat = evaluate(end, dict).words.find((w) => w.text === 'CAT');
    expect(cat?.closed).toBe(true);
    expect(cat?.points).toBeGreaterThan(0);
  });

  it('is free: the fill-in fillers are not charged, even if a filler normally costs points', () => {
    const end = fillAll(createGame(1));
    const normal = evaluate(end, dict, { fillerCost: 2 });
    expect(normal.fillerCount).toBe(BOARD_W * BOARD_H);
    expect(normal.boardScore).toBe(0);
  });

  it('still charges the fillers the player placed, and only those', () => {
    const s = createGame(1);
    setCell(s.grid, BOARD_H - 1, 0, { kind: 'filler' }); // placed by the player
    const end = fillAll(s);
    const result = evaluate(end, dict, { fillerCost: 2 });
    expect(result.boardScore).toBe(-2);
  });

  it('charges every filler as before when nothing was filled in', () => {
    const s = createGame(1);
    setCell(s.grid, BOARD_H - 1, 0, { kind: 'filler' });
    setCell(s.grid, BOARD_H - 1, 1, { kind: 'filler' });
    expect(evaluate(s, dict, { fillerCost: 3 }).boardScore).toBe(-6);
  });
});
