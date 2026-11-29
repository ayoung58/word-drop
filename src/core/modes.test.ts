import { describe, expect, it } from 'vitest';
import { createGame, restartDrop, step } from './game';
import { dailySeed } from './rng';

describe('createGame with a mode', () => {
  it('is Classic by default, and only Daily is marked in the state (so Classic states are unchanged)', () => {
    expect(createGame(5).mode).toBeUndefined();
    expect(createGame(5, 'classic')).toEqual(createGame(5));
    expect(createGame(5, 'daily').mode).toBe('daily');
  });

  it('does not change the board or the letters: the mode is a label, the seed does everything', () => {
    const { mode, ...daily } = createGame(7, 'daily');
    expect(mode).toBe('daily');
    expect(daily).toEqual(createGame(7));
  });

  it('gives the same pieces and premium squares for the same date, however it is played before', () => {
    const play = (): ReturnType<typeof createGame> => {
      let s = createGame(dailySeed('2026-11-28'), 'daily');
      for (let i = 0; i < 40; i++) s = step(s, { type: 'drop' });
      return s;
    };
    expect(play()).toEqual(play());
    expect(createGame(dailySeed('2026-11-28'), 'daily').premium).not.toEqual(createGame(dailySeed('2026-11-29'), 'daily').premium);
  });
});

describe('restartDrop', () => {
  it('puts the falling piece back at the top of its column, keeping its type and letter', () => {
    let s = createGame(3);
    s = step(step(step(s, { type: 'moveLeft' }), { type: 'drop' }), { type: 'drop' });
    expect(s.piece?.row).toBe(2);
    const r = restartDrop(s);
    expect(r.piece).toEqual({ ...s.piece, row: 0 });
    expect(r.grid).toEqual(s.grid);
  });

  it('keeps the types the player already left, so the switching rules still hold', () => {
    let s = createGame(3);
    s = step(s, { type: 'switch', to: 'consonant' });
    s = step(s, { type: 'drop' });
    expect(restartDrop(s).piece?.left).toEqual(['vowel']);
  });

  it('does not change the state it is given', () => {
    const s = step(createGame(3), { type: 'drop' });
    const copy = structuredClone(s);
    restartDrop(s);
    expect(s).toEqual(copy);
  });

  it('returns the state as it is when no piece is falling', () => {
    const s = { ...createGame(3), piece: null };
    expect(restartDrop(s)).toEqual(s);
  });
});
