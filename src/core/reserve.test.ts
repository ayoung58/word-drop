import { describe, expect, it } from 'vitest';
import { cellAt } from './board';
import { createGame, step } from './game';
import { buttonPreview, canUseReserve } from './pieces';
import type { Action, GameState, Piece } from './types';

const RESERVE: Action = { type: 'reserve' };
const run = (s: GameState, ...actions: Action[]): GameState => actions.reduce((acc, a) => step(acc, a), s);
const to = (kind: 'vowel' | 'consonant' | 'filler'): Action => ({ type: 'switch', to: kind });

function piece(s: GameState): Piece {
  if (!s.piece) throw new Error('no piece');
  return s.piece;
}

/** Drops the falling piece until it lands. */
function land(state: GameState): GameState {
  let s = state;
  while (s.placed === state.placed && !s.over) s = step(s, { type: 'drop' });
  return s;
}

/** A game whose next letters are known: vowels A E I..., consonants B C D... The falling piece is the A. */
function known(): GameState {
  const s = createGame(1);
  piece(s).letter = 'A';
  s.vowelQueue = [...'EIOUAE'];
  s.consonantQueue = [...'BCDFGH'];
  return s;
}

describe('putting a piece in the reserve', () => {
  it('starts empty and available', () => {
    const s = createGame(1);
    expect(s.reserve).toBeNull();
    expect(canUseReserve(s)).toBe(true);
  });

  it("follows the design example: A falls, switch to B, reserve B, and C falls", () => {
    const s = run(known(), to('consonant'), RESERVE);
    expect(s.reserve).toEqual({ kind: 'consonant', letter: 'B' });
    expect(piece(s)).toMatchObject({ kind: 'consonant', letter: 'C' });
    // The vowel that was left is still shown, and still cannot be chosen for this piece.
    expect(buttonPreview(s).vowel.now).toBe('A');
    expect(piece(step(s, to('vowel'))).letter).toBe('C');
  });

  it('restarts the drop from the top, like a switch', () => {
    const s = run(known(), { type: 'drop' }, { type: 'drop' }, RESERVE);
    expect(piece(s).row).toBe(0);
  });

  it('does not put the reserved letter back in its queue', () => {
    const s = step(known(), RESERVE);
    expect(s.vowelQueue.slice(0, 2)).toEqual(['I', 'O']);
    expect(piece(s).letter).toBe('E');
  });

  it('locks the reserve until the turn is over', () => {
    const s = step(known(), RESERVE);
    expect(canUseReserve(s)).toBe(false);
    expect(step(s, RESERVE)).toEqual(s);
    expect(canUseReserve(land(s))).toBe(true);
  });

  it('is also unlocked by placing a filler', () => {
    const s = land(run(known(), RESERVE, to('filler')));
    expect(cellAt(s.grid, 9, 3)).toEqual({ kind: 'filler' });
    expect(canUseReserve(s)).toBe(true);
  });

  it('takes a filler, and another filler falls', () => {
    const s = run(known(), to('filler'), RESERVE);
    expect(s.reserve).toEqual({ kind: 'filler', letter: null });
    expect(piece(s).kind).toBe('filler');
  });

  it('takes a wildcard that fell from a bag, keeping the bag it came from', () => {
    const s = known();
    piece(s).letter = '?';
    const after = step(s, RESERVE);
    expect(after.reserve).toEqual({ kind: 'vowel', letter: '?' });
    expect(after.charges).toEqual(s.charges);
  });

  it('does not take the wildcard powerup, and costs nothing for trying', () => {
    const s = step(known(), { type: 'wildcard' });
    expect(canUseReserve(s)).toBe(false);
    expect(step(s, RESERVE)).toEqual(s);
  });
});

describe('using the reserve', () => {
  /** C waits in the reserve, and the next piece (a consonant, D) is falling. */
  const withReserve = (): GameState => land(run(known(), to('consonant'), { type: 'drop' }, RESERVE));

  it('swaps the reserved piece in, from the top, and empties the reserve', () => {
    const before = run(withReserve(), { type: 'drop' });
    const s = step(before, RESERVE);
    expect(piece(s)).toMatchObject({ kind: 'consonant', letter: 'B', row: 0, fromReserve: true });
    expect(s.reserve).toBeNull();
  });

  it('puts the letter that was falling back at the front of its queue', () => {
    const before = withReserve();
    const falling = piece(before).letter;
    const s = step(before, RESERVE);
    expect(s.consonantQueue[0]).toBe(falling);
    expect(buttonPreview(s).consonant.now).toBe(falling);
  });

  it('must then be placed: no switch, no wildcard and no second reserve', () => {
    const s = step(withReserve(), RESERVE);
    for (const action of [to('vowel'), to('consonant'), to('filler'), { type: 'wildcard' }, RESERVE] as Action[]) {
      expect(step(s, action), JSON.stringify(action)).toEqual(s);
    }
  });

  it('can still be moved, dropped and frozen', () => {
    const s = step(withReserve(), RESERVE);
    expect(piece(step(s, { type: 'moveLeft' })).col).toBe(piece(s).col - 1);
    expect(piece(step(s, { type: 'drop' })).row).toBe(1);
    expect(step(s, { type: 'freeze' }).freezeTicksLeft).toBeGreaterThan(0);
  });

  it('frees everything once it lands: the reserve is empty and can be filled again', () => {
    const s = land(step(withReserve(), RESERVE));
    expect(piece(s).fromReserve).toBe(false);
    expect(s.reserve).toBeNull();
    expect(canUseReserve(s)).toBe(true);
    expect(piece(step(s, to('vowel'))).kind).toBe('vowel');
  });

  it('does not count as choosing a type: the next piece is the type used before it', () => {
    let s = land(step(known(), RESERVE)); // the A is reserved
    s = step(s, to('consonant'));
    s = land(step(s, RESERVE)); // the vowel is placed
    expect(piece(s).kind).toBe('consonant');
  });

  it('works on a turn where types were already left', () => {
    const s = run(withReserve(), to('vowel'), to('filler'), RESERVE);
    expect(piece(s)).toMatchObject({ letter: 'B', fromReserve: true });
  });

  it('gives the charge back when it replaces the wildcard powerup', () => {
    const s = step(withReserve(), { type: 'wildcard' });
    expect(s.charges.wildcard).toBe(1);
    const after = step(s, RESERVE);
    expect(after.charges.wildcard).toBe(2);
    expect(piece(after).letter).toBe('B');
  });

  it('places a reserved filler as a filler', () => {
    let s = land(run(known(), to('filler'), RESERVE));
    s = step(s, to('vowel'));
    s = land(step(s, RESERVE));
    expect(s.grid.flat().filter((c) => c?.kind === 'filler')).toHaveLength(2);
  });
});

describe('the reserve and the rest of the game', () => {
  it('never changes the state it was given', () => {
    const s = known();
    const snapshot = JSON.stringify(s);
    step(s, RESERVE);
    expect(JSON.stringify(s)).toBe(snapshot);
  });

  it('does nothing with no piece on the board', () => {
    const s = { ...createGame(1), piece: null };
    expect(canUseReserve(s)).toBe(false);
    expect(step(s, RESERVE)).toEqual(s);
  });
});
