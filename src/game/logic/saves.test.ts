import { describe, expect, it } from 'vitest';
import { BOARD_H, BOARD_W, STATE_VERSION } from '../../core/config';
import { createGame, step } from '../../core/game';
import type { GameState } from '../../core/types';
import type { SavedGame } from '../../storage';
import { dailySeed } from '../../core/rng';
import { restorableDaily, restorableGame, toSavedGame } from './saves';

const played = (): GameState => {
  let s = createGame(11);
  for (let i = 0; i < 25; i++) s = step(s, i % 4 === 0 ? { type: 'moveRight' } : { type: 'drop' });
  return s;
};

const saved = (state: GameState = played()): SavedGame => ({ version: STATE_VERSION, score: 3, elapsedMs: 4000, state });
/** A deep copy that tests may damage. */
const copy = (s: GameState): GameState => JSON.parse(JSON.stringify(s)) as GameState;

describe('toSavedGame', () => {
  it('stamps the current version, the score and the playing time, and keeps the state as it is', () => {
    const s = played();
    expect(toSavedGame(s, 17, 9000)).toEqual({ version: STATE_VERSION, score: 17, elapsedMs: 9000, state: s });
  });
});

describe('restorableGame', () => {
  it('gives back the state of a good save', () => {
    const s = played();
    expect(restorableGame(saved(s))).toEqual(s);
  });

  it('survives a round trip through JSON (which is how it is stored)', () => {
    const s = played();
    expect(restorableGame(JSON.parse(JSON.stringify(saved(s))) as SavedGame)).toEqual(s);
  });

  it('accepts a game that has used the finish-early fillers', () => {
    const s = { ...played(), freeFillers: 4 };
    expect(restorableGame(saved(s))).toEqual(s);
  });

  it('is null when there is no save', () => {
    expect(restorableGame(null)).toBeNull();
  });

  it('is null for a save from another version, so a rules change cannot resume a game it cannot play', () => {
    expect(restorableGame({ ...saved(), version: STATE_VERSION + 1 })).toBeNull();
    expect(restorableGame({ ...saved(), version: 0 })).toBeNull();
  });

  it('is null for a game that is over (a finished game is never continued)', () => {
    const s = copy(played());
    s.over = true;
    expect(restorableGame(saved(s))).toBeNull();
  });

  it('is null when the board is not the current size', () => {
    const fewerRows = copy(played());
    fewerRows.grid.pop();
    expect(restorableGame(saved(fewerRows))).toBeNull();
    const shortRow = copy(played());
    shortRow.grid[0]?.pop();
    expect(restorableGame(saved(shortRow))).toBeNull();
    const premium = copy(played());
    premium.premium.pop();
    expect(restorableGame(saved(premium))).toBeNull();
  });

  it('is null when a cell is not empty, a letter or a filler', () => {
    const s = copy(played());
    (s.grid[0] as unknown[])[0] = { kind: 'banana' };
    expect(restorableGame(saved(s))).toBeNull();
    const noLetter = copy(played());
    (noLetter.grid[1] as unknown[])[1] = { kind: 'letter' };
    expect(restorableGame(saved(noLetter))).toBeNull();
  });

  it('is null when the falling piece is missing or off the board', () => {
    const gone = copy(played());
    gone.piece = null;
    expect(restorableGame(saved(gone))).toBeNull();
    const off = copy(played());
    if (off.piece) off.piece.col = BOARD_W;
    expect(restorableGame(saved(off))).toBeNull();
    const below = copy(played());
    if (below.piece) below.piece.row = BOARD_H;
    expect(restorableGame(saved(below))).toBeNull();
  });

  it('is null when a piece sits inside a tile', () => {
    const s = copy(played());
    if (s.piece) s.grid[s.piece.row]![s.piece.col] = { kind: 'filler' };
    expect(restorableGame(saved(s))).toBeNull();
  });

  it('is null when other parts of the state are missing or the wrong type', () => {
    const fields: (keyof GameState)[] = ['rng', 'vowelQueue', 'consonantQueue', 'charges', 'lastType', 'placed', 'spent', 'reserve', 'reserveLocked', 'freezeTicksLeft', 'seed'];
    for (const field of fields) {
      const s = copy(played()) as unknown as Record<string, unknown>;
      delete s[field];
      expect(restorableGame(saved(s as unknown as GameState)), `missing ${field}`).toBeNull();
    }
    const badQueue = copy(played()) as unknown as Record<string, unknown>;
    badQueue.vowelQueue = 'AEI';
    expect(restorableGame(saved(badQueue as unknown as GameState))).toBeNull();
  });

  it('accepts a full reserve, letter or filler', () => {
    const letter = step(createGame(11), { type: 'reserve' });
    expect(restorableGame(saved(letter))).toEqual(letter);
    const filler = step(step(createGame(11), { type: 'switch', to: 'filler' }), { type: 'reserve' });
    expect(restorableGame(saved(filler))).toEqual(filler);
  });

  it('is null for a damaged reserve, piece or letter generator', () => {
    const damage: ((s: Record<string, unknown>) => void)[] = [
      (s) => void (s.reserve = { kind: 'banana', letter: 'A' }),
      (s) => void (s.reserve = { kind: 'vowel', letter: null }),
      (s) => void (s.reserve = 'A'),
      (s) => void (s.reserveLocked = 1),
      (s) => void (s.rng = { s: 5 }), // how it was saved before each bag had its own generator
      (s) => void delete (s.piece as Record<string, unknown>).fromReserve,
    ];
    damage.forEach((hurt, i) => {
      const s = copy(played()) as unknown as Record<string, unknown>;
      hurt(s);
      expect(restorableGame(saved(s as unknown as GameState)), `damage ${i}`).toBeNull();
    });
  });

  it('is null without a sensible playing time', () => {
    for (const elapsedMs of [undefined, -1, Number.NaN, '5']) expect(restorableGame({ ...saved(), elapsedMs } as unknown as SavedGame)).toBeNull();
  });

  it('is null for anything that is not a game at all', () => {
    expect(restorableGame({ version: STATE_VERSION, score: 0, elapsedMs: 0, state: {} as GameState })).toBeNull();
    expect(restorableGame({ version: STATE_VERSION, score: 0, elapsedMs: 0, state: [] as unknown as GameState })).toBeNull();
  });
});

describe('restorableDaily', () => {
  const dailyGame = (date: string): GameState => {
    let s = createGame(dailySeed(date), 'daily');
    for (let i = 0; i < 25; i++) s = step(s, { type: 'drop' });
    return s;
  };

  it('gives back a Daily game saved today', () => {
    const s = dailyGame('2026-11-28');
    expect(restorableDaily(saved(s), '2026-11-28')).toEqual(s);
  });

  it('lets a Daily game expire the next day: its board belongs to the day before', () => {
    expect(restorableDaily(saved(dailyGame('2026-11-27')), '2026-11-28')).toBeNull();
  });

  it('does not accept a Classic game in the Daily slot, even if it has the right seed', () => {
    expect(restorableDaily(saved(createGame(dailySeed('2026-11-28'))), '2026-11-28')).toBeNull();
  });

  it('is null for no save and for a save that cannot be played', () => {
    expect(restorableDaily(null, '2026-11-28')).toBeNull();
    expect(restorableDaily({ ...saved(dailyGame('2026-11-28')), version: STATE_VERSION + 1 }, '2026-11-28')).toBeNull();
  });
});