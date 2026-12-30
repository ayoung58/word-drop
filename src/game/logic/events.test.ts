import { describe, expect, it } from 'vitest';
import { setCell } from '../../core/board';
import { createGame, step } from '../../core/game';
import { evaluate } from '../../core/scoring';
import type { Action, GameState, WordHit } from '../../core/types';
import { createDictionary } from '../../core/words';
import { describeChange, LONG_WORD } from './events';

const dict = createDictionary(['CAT', 'CATS', 'STARE']);

const hit = (text: string, closed: boolean, row = 9, col = 0): WordHit => ({
  text,
  cells: Array.from({ length: text.length }, (_, i) => [row, col + i] as [number, number]),
  direction: 'across',
  closed,
  points: 0,
});

/** Runs one action and describes it, the way the session does. */
function change(before: GameState, action: Action) {
  const after = step(before, action);
  return { after, events: describeChange(before, after, action, evaluate(before, dict).words, evaluate(after, dict).words) };
}

/** A fresh game whose piece is one row above the floor, so the next drop lands it. */
function aboutToLand(seed = 1): GameState {
  const s = structuredClone(createGame(seed));
  if (!s.piece) throw new Error('no piece');
  s.piece.row = 9;
  return s;
}

describe('landed', () => {
  it('is reported only when a piece lands, at the cell where it came to rest', () => {
    const s = aboutToLand();
    const { events } = change(s, { type: 'drop' });
    expect(events).toContainEqual({ type: 'landed', row: 9, col: 3 });
  });

  it('is not reported for a step that only moves the piece down', () => {
    const { events } = change(createGame(1), { type: 'drop' });
    expect(events.some((e) => e.type === 'landed')).toBe(false);
  });

  it('is also reported when gravity lands the piece', () => {
    expect(change(aboutToLand(), { type: 'tick' }).events.some((e) => e.type === 'landed')).toBe(true);
  });

  it('is not reported while the board is frozen and a tick is skipped', () => {
    const frozen = step(aboutToLand(), { type: 'freeze' });
    expect(change(frozen, { type: 'tick' }).events).toEqual([]);
  });
});

describe('words', () => {
  it('reports a word that has just closed, with its cells and length', () => {
    // C A T and a filler to close it: dropping T completes row 9 as CAT between the edge and the filler.
    const s = aboutToLand();
    setCell(s.grid, 9, 0, { kind: 'letter', letter: 'C' });
    setCell(s.grid, 9, 1, { kind: 'letter', letter: 'A' });
    setCell(s.grid, 9, 3, { kind: 'filler' });
    if (!s.piece) throw new Error('no piece');
    s.piece.col = 2;
    s.piece.kind = 'consonant';
    s.piece.letter = 'T';
    const { events } = change(s, { type: 'drop' });
    expect(events).toContainEqual({
      type: 'wordScored',
      cells: [
        [9, 0],
        [9, 1],
        [9, 2],
      ],
      length: 3,
      pulse: 1,
    });
    expect(events).toContainEqual({ type: 'chime', length: 3 });
  });

  it('does not report a word that was already closed', () => {
    const before = [hit('CAT', true)];
    const s = createGame(1);
    expect(describeChange(s, s, { type: 'moveLeft' }, before, before)).toEqual([]);
  });

  it('does not report a word that is still open', () => {
    const s = createGame(1);
    expect(describeChange(s, s, { type: 'drop' }, [], [hit('CAT', false)])).toEqual([]);
  });

  it('reports a word that was open and has now closed', () => {
    const s = createGame(1);
    const events = describeChange(s, s, { type: 'drop' }, [hit('CAT', false)], [hit('CAT', true)]);
    expect(events.map((e) => e.type)).toEqual(['wordScored', 'chime']);
  });

  it('treats the same letters in another place as a new word', () => {
    const s = createGame(1);
    const events = describeChange(s, s, { type: 'drop' }, [hit('CAT', true, 9, 0)], [hit('CAT', true, 9, 0), hit('CAT', true, 5, 0)]);
    expect(events.filter((e) => e.type === 'wordScored')).toHaveLength(1);
  });

  it('gives a long word the bigger pulse', () => {
    const s = createGame(1);
    const short = describeChange(s, s, { type: 'drop' }, [], [hit('CATS', true)]);
    const long = describeChange(s, s, { type: 'drop' }, [], [hit('STARE', true)]);
    expect(LONG_WORD).toBe(5);
    expect(short[0]).toMatchObject({ type: 'wordScored', pulse: 1 });
    expect(long[0]).toMatchObject({ type: 'wordScored', pulse: 2 });
  });

  it('plays one chime for several new words, as long as the longest', () => {
    const s = createGame(1);
    const events = describeChange(s, s, { type: 'drop' }, [], [hit('CAT', true, 9, 0), hit('STARE', true, 5, 0), hit('CATS', true, 2, 0)]);
    expect(events.filter((e) => e.type === 'wordScored')).toHaveLength(3);
    expect(events.filter((e) => e.type === 'chime')).toEqual([{ type: 'chime', length: 5 }]);
  });
});

describe('shovel', () => {
  it('is reported when it removes a tile', () => {
    const s = structuredClone(createGame(1));
    setCell(s.grid, 9, 0, { kind: 'letter', letter: 'Q' });
    expect(change(s, { type: 'shovel', row: 9, col: 0 }).events).toEqual([{ type: 'shoveled', row: 9, col: 0 }]);
  });

  it('is not reported for an empty cell, which costs nothing', () => {
    expect(change(createGame(1), { type: 'shovel', row: 9, col: 0 }).events).toEqual([]);
  });

  it('is not reported for a cell outside the board', () => {
    expect(change(createGame(1), { type: 'shovel', row: 99, col: 99 }).events).toEqual([]);
  });
});

describe('switch', () => {
  it('is reported when the piece changes type', () => {
    expect(change(createGame(1), { type: 'switch', to: 'consonant' }).events).toEqual([{ type: 'switched' }]);
  });

  it('is not reported when the piece is already that type', () => {
    expect(change(createGame(1), { type: 'switch', to: 'vowel' }).events).toEqual([]);
  });

  it('is not reported for a type the player already left', () => {
    const left = step(createGame(1), { type: 'switch', to: 'consonant' });
    expect(change(left, { type: 'switch', to: 'vowel' }).events).toEqual([]);
  });
});

describe('reserve', () => {
  it('is reported as a switch when a piece goes in, and when it comes out', () => {
    const put = change(createGame(1), { type: 'reserve' });
    expect(put.events).toEqual([{ type: 'switched' }]);
    let s = put.after;
    while (s.placed < 1) s = step(s, { type: 'drop' });
    expect(change(s, { type: 'reserve' }).events).toEqual([{ type: 'switched' }]);
  });

  it('is not reported while the reserve is locked for this turn', () => {
    const put = step(createGame(1), { type: 'reserve' });
    expect(change(put, { type: 'reserve' }).events).toEqual([]);
  });
});

describe('powerups', () => {
  it.each(['wildcard', 'freeze'] as const)('reports %s when a charge is used', (type) => {
    expect(change(createGame(1), { type }).events).toEqual([{ type: 'powerup' }]);
  });

  it.each(['freeze', 'wildcard'] as const)('does not report %s when there is no charge left', (type) => {
    const s = structuredClone(createGame(1));
    s.charges[type] = 0;
    expect(change(s, { type }).events).toEqual([]);
  });

  it('does not report a wildcard on a filler piece', () => {
    const filler = step(createGame(1), { type: 'switch', to: 'filler' });
    expect(change(filler, { type: 'wildcard' }).events).toEqual([]);
  });
});

describe('invalid actions', () => {
  it('give no events', () => {
    const s = createGame(1);
    expect(change(s, { type: 'moveLeft' }).events).toEqual([]);
    const atWall = { ...structuredClone(s), piece: s.piece && { ...s.piece, col: 0 } };
    expect(change(atWall, { type: 'moveLeft' }).events).toEqual([]);
  });

  it('give no events once the game is over (core returns the same state)', () => {
    const over = { ...structuredClone(createGame(1)), over: true };
    expect(change(over, { type: 'drop' }).events).toEqual([]);
  });
});

describe('finishing early', () => {
  it('reports the cell that got a filler', () => {
    const { events } = change(createGame(1), { type: 'fill' });
    expect(events).toContainEqual({ type: 'filled', row: 9, col: 0 });
  });

  it('reports each fill-in at the next cell along', () => {
    const first = change(createGame(1), { type: 'fill' });
    const second = change(first.after, { type: 'fill' });
    expect(second.events).toContainEqual({ type: 'filled', row: 9, col: 1 });
  });

  it('reports no landing, and no switch, for a fill-in', () => {
    const types = change(createGame(1), { type: 'fill' }).events.map((e) => e.type);
    expect(types).not.toContain('landed');
    expect(types).not.toContain('switched');
  });

  it('reports the word that the filler just closed, with a chime', () => {
    const s = createGame(1);
    // CAT on the floor in columns 0 to 2: valid but open, and the next fill-in goes into column 3 (the wall that closes it).
    'CAT'.split('').forEach((letter, col) => setCell(s.grid, 9, col, { kind: 'letter', letter }));
    const { events } = change(s, { type: 'fill' });
    expect(events.map((e) => e.type)).toEqual(['wordScored', 'chime', 'filled']);
  });

  it('reports nothing when the game is already over', () => {
    let s = createGame(1);
    for (let i = 0; i < 80 && !s.over; i++) s = step(s, { type: 'fill' });
    expect(s.over).toBe(true);
    expect(change(s, { type: 'fill' }).events).toEqual([]);
  });
});
