import { describe, expect, it } from 'vitest';
import { BOARD_H, FALL_INTERVAL_MS, STATE_VERSION } from '../../core/config';
import { createDictionary } from '../../core/words';
import type { GameState } from '../../core/types';
import { BUTTON_COMMANDS, FINISH_COMMAND, RESTART_COMMAND } from './controls';
import { FINISH_STEP_MS, GAME_OVER_DELAY_MS, PlaySession } from './session';
import type { Update } from './session';
import { fakeStore } from './testkit';
import type { FakeStore } from './testkit';

const dict = createDictionary(['CAT', 'DOG', 'STARE']);
const NOTHING: Update = { events: [], redraw: 'none' };
const make = (store: FakeStore, seed = 1, resume = false): PlaySession => new PlaySession({ dict, store, seed, resume });
const types = (u: Update): string[] => u.events.map((e) => e.type);

function land(s: PlaySession, n: number): void {
  while (s.state.placed < n) s.act({ type: 'drop' });
}

describe('autosave', () => {
  it('saves after every landing, with the current state and score', () => {
    const store = fakeStore();
    const s = make(store);
    land(s, 1);
    expect(store.gameSaves).toHaveLength(1);
    expect(store.games.classic).toEqual({ version: STATE_VERSION, score: s.evaluated.score, elapsedMs: 0, state: s.state });
    land(s, 3);
    expect(store.gameSaves).toHaveLength(3);
  });

  it('saves after a gravity landing too, not only after a soft drop', () => {
    const store = fakeStore();
    const s = make(store);
    for (let i = 0; i < BOARD_H; i++) s.frame(FALL_INTERVAL_MS);
    expect(s.state.placed).toBe(1);
    expect(store.gameSaves).toHaveLength(1);
  });

  it('saves after the shovel is used', () => {
    const store = fakeStore();
    const s = make(store);
    land(s, 1);
    const before = store.gameSaves.length;
    s.toggleShovel();
    s.tapCell(BOARD_H - 1, 3);
    expect(store.gameSaves).toHaveLength(before + 1);
    expect(store.games.classic?.state.spent).toBe(5);
  });

  it('does not save for moves, switches or an empty shovel tap (nothing landed)', () => {
    const store = fakeStore();
    const s = make(store);
    s.act({ type: 'moveLeft' });
    s.press(BUTTON_COMMANDS.consonant);
    s.frame(FALL_INTERVAL_MS);
    s.toggleShovel();
    s.tapCell(0, 0);
    expect(store.gameSaves).toEqual([]);
  });

  it('is gone when the game ends, so a finished game is never offered again', () => {
    const store = fakeStore();
    const s = make(store);
    land(s, 3);
    expect(store.games.classic).toBeDefined();
    for (let i = 0; i < 5000 && !s.state.over; i++) s.act({ type: 'drop' });
    expect(store.games.classic).toBeUndefined();
  });

  it('is gone when the player ends the game early', () => {
    const store = fakeStore();
    const s = make(store);
    land(s, 3);
    s.press(FINISH_COMMAND);
    s.press(FINISH_COMMAND);
    for (let i = 0; i < 500 && !s.state.over; i++) s.frame(FINISH_STEP_MS);
    expect(store.games.classic).toBeUndefined();
  });

  it('never saves a game that is over, even for the landing that ended it', () => {
    const store = fakeStore();
    const s = make(store);
    for (let i = 0; i < 5000 && !s.state.over; i++) s.act({ type: 'drop' });
    expect(store.gameSaves.every((g) => !g.state.over)).toBe(true);
  });

  it('is thrown away when a restart is confirmed, because restarting does not keep the old game', () => {
    const store = fakeStore();
    const s = make(store);
    land(s, 2);
    s.press(RESTART_COMMAND);
    expect(store.games.classic).toBeDefined(); // only armed so far
    s.press(RESTART_COMMAND);
    expect(store.games.classic).toBeUndefined();
  });

  it('does not touch the best score, which is saved only when a game ends', () => {
    const store = fakeStore({ bestScore: 12 });
    const s = make(store);
    land(s, 4);
    expect(store.saves).toEqual([]);
    expect(store.data.bestScore).toBe(12);
  });
});

describe('a new game', () => {
  it('throws away the saved game, so Continue is not offered for a game that was replaced', () => {
    const store = fakeStore();
    land(make(store), 3);
    expect(store.games.classic).toBeDefined();
    make(store, 2);
    expect(store.games.classic).toBeUndefined();
  });

  it('does not touch the best score or the settings', () => {
    const store = fakeStore({ bestScore: 80, streak: 2, settings: { muted: true, reducedMotion: false } });
    make(store);
    expect(store.data).toMatchObject({ bestScore: 80, streak: 2, settings: { muted: true } });
  });
});

describe('exit to menu', () => {
  it('saves the game as it is, with the piece where it was', () => {
    const store = fakeStore();
    const s = make(store);
    land(s, 3);
    s.act({ type: 'moveLeft' });
    s.frame(FALL_INTERVAL_MS);
    s.togglePause();
    s.menu('exit');
    expect(store.games.classic?.state).toEqual(s.state);
  });

  it('does not offer a game that has not had a single landing', () => {
    const store = fakeStore();
    const s = make(store);
    s.act({ type: 'moveLeft' });
    s.togglePause();
    s.menu('exit');
    expect(store.games.classic).toBeUndefined();
  });

  it('removes an older save when there is nothing worth saving', () => {
    const store = fakeStore();
    const s = make(store);
    s.togglePause();
    s.menu('exit');
    expect(store.clears.length).toBeGreaterThan(0);
  });

  it('does not save a score as a best score (only ending the game does that)', () => {
    const store = fakeStore({ bestScore: 0 });
    const s = make(store);
    land(s, 5);
    s.togglePause();
    s.menu('exit');
    expect(store.saves).toEqual([]);
  });
});

describe('continuing a saved game', () => {
  /** A store holding a game that was played for a while and left with Exit to menu. */
  function leftGame(): { store: FakeStore; original: PlaySession } {
    const store = fakeStore();
    const original = make(store, 9);
    land(original, 6);
    original.act({ type: 'moveRight' });
    original.togglePause();
    original.menu('exit');
    return { store, original };
  }

  it('brings back exactly the saved state', () => {
    const { store, original } = leftGame();
    const back = make(store, 123, true);
    expect(back.state).toEqual(original.state);
    expect(back.evaluated.score).toBe(original.evaluated.score);
  });

  it('keeps the saved game when it is continued (it is replaced only by the next landing)', () => {
    const { store } = leftGame();
    make(store, 123, true);
    expect(store.games.classic).toBeDefined();
  });

  it('waits for the first touch: the piece does not fall, and the header says TAP TO RESUME', () => {
    const { store } = leftGame();
    const back = make(store, 1, true);
    const row = back.state.piece?.row;
    expect(back.waiting).toBe(true);
    expect(back.status()).toBe('TAP TO RESUME');
    expect(back.frame(FALL_INTERVAL_MS * 10)).toEqual(NOTHING);
    expect(back.state.piece?.row).toBe(row);
  });

  it('starts on any button, which also does its action', () => {
    const { store } = leftGame();
    const back = make(store, 1, true);
    const col = back.state.piece?.col ?? 0;
    back.act({ type: 'moveLeft' });
    expect(back.waiting).toBe(false);
    expect(back.state.piece?.col).toBe(col - 1);
    back.frame(FALL_INTERVAL_MS);
    expect(back.state.piece?.row).toBe((leftGame().original.state.piece?.row ?? 0) + 1);
  });

  it('starts on a tap on the board, which does nothing else', () => {
    const { store } = leftGame();
    const back = make(store, 1, true);
    const before = JSON.stringify(back.state);
    expect(back.tapCell(2, 2).redraw).toBe('still');
    expect(back.waiting).toBe(false);
    expect(JSON.stringify(back.state)).toBe(before);
    expect(back.status()).toBe('');
  });

  it('starts with the shovel button too', () => {
    const { store } = leftGame();
    const back = make(store, 1, true);
    back.toggleShovel();
    expect(back.waiting).toBe(false);
    expect(back.status()).toBe('TAP A TILE');
  });

  it('starts when the pause menu is opened and then closed with Resume', () => {
    const { store } = leftGame();
    const back = make(store, 1, true);
    back.togglePause();
    expect(back.waiting).toBe(true);
    back.menu('resume');
    expect(back.waiting).toBe(false);
  });

  it('is an ordinary game from then on: the same actions give the same result as the game it came from', () => {
    const store = fakeStore();
    const straight = make(fakeStore(), 4);
    const played = make(store, 4);
    const script = (s: PlaySession): void => {
      for (let i = 0; i < 25; i++) s.act(i % 5 === 0 ? { type: 'moveLeft' } : { type: 'drop' });
    };
    script(played);
    script(straight);
    played.togglePause();
    played.menu('exit');
    const back = make(store, 999, true);
    for (const s of [back, straight]) for (let i = 0; i < 40; i++) s.act(i % 3 === 0 ? { type: 'moveRight' } : { type: 'drop' });
    expect(back.state).toEqual(straight.state);
  });

  it('can be finished early, and ends the game and the save like any other game', () => {
    const { store } = leftGame();
    const back = make(store, 1, true);
    back.press(FINISH_COMMAND);
    back.press(FINISH_COMMAND);
    for (let i = 0; i < 500 && !back.state.over; i++) back.frame(FINISH_STEP_MS);
    expect(back.state.over).toBe(true);
    expect(store.games.classic).toBeUndefined();
    expect(types(back.frame(GAME_OVER_DELAY_MS))).toEqual(['showGameOver']);
  });

  it('starts a new game from the seed, and clears the slot, when there is no saved game', () => {
    const store = fakeStore();
    const s = make(store, 33, true);
    expect(s.state.seed).toBe(33);
    expect(s.waiting).toBe(false);
  });

  it('starts a new game when the saved one cannot be used (another version, or damaged)', () => {
    const { store } = leftGame();
    const saved = store.games.classic;
    if (!saved) throw new Error('no saved game');
    store.games.classic = { ...saved, version: STATE_VERSION + 1 };
    const s = make(store, 55, true);
    expect(s.state.seed).toBe(55);
    expect(s.waiting).toBe(false);
    expect(store.games.classic).toBeUndefined();

    const broken = { ...saved, state: { ...saved.state, grid: [] } as unknown as GameState };
    store.games.classic = broken;
    expect(make(store, 56, true).state.seed).toBe(56);
  });

  it('does not continue a game when a new one was asked for', () => {
    const { store } = leftGame();
    const s = make(store, 77, false);
    expect(s.state.seed).toBe(77);
    expect(s.state.placed).toBe(0);
  });
});
