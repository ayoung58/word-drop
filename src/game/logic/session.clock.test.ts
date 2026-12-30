import { describe, expect, it } from 'vitest';
import { FALL_INTERVAL_MS } from '../../core/config';
import { createDictionary } from '../../core/words';
import { BUTTON_COMMANDS } from './controls';
import { PlaySession } from './session';
import type { SessionEvent } from './session';
import { fakeStore } from './testkit';
import type { FakeStore } from './testkit';

const dict = createDictionary(['CAT', 'DOG', 'STARE']);
const DAY = '2026-11-28';
const make = (store: FakeStore = fakeStore(), resume = false): PlaySession => new PlaySession({ dict, store, seed: 7, resume });

/** Lets `ms` of playing time go by, in short frames like a real screen. */
function wait(s: PlaySession, ms: number): void {
  for (let left = ms; left > 0; left -= 50) s.frame(Math.min(50, left));
}

/** Plays for `ms`, then soft-drops until the board is full, and returns what the Game Over screen is told. */
function finishAfter(s: PlaySession, ms: number): Extract<SessionEvent, { type: 'showGameOver' }> {
  wait(s, ms);
  while (!s.state.over) s.act({ type: 'drop' });
  const e = s.frame(5000).events.find((x) => x.type === 'showGameOver');
  if (!e || e.type !== 'showGameOver') throw new Error('no game over screen');
  return e;
}

describe('the clock', () => {
  it('starts at 0:00 and counts the playing time', () => {
    const s = make();
    expect(s.clock).toBe('0:00');
    wait(s, 3000);
    expect(s.clock).toBe('0:03');
  });

  it('stops while the pause menu is open, and carries on after it', () => {
    const s = make();
    wait(s, 2000);
    s.togglePause();
    wait(s, 60_000);
    expect(s.clock).toBe('0:02');
    s.togglePause();
    wait(s, 1000);
    expect(s.clock).toBe('0:03');
  });

  it('stops while the shovel waits for a tile', () => {
    const s = make();
    wait(s, 1000);
    s.toggleShovel();
    wait(s, 60_000);
    expect(s.clock).toBe('0:01');
  });

  it('keeps running during Freeze, which stops the piece and not the game', () => {
    const s = make();
    s.press(BUTTON_COMMANDS.freeze);
    wait(s, 2000);
    expect(s.state.freezeTicksLeft).toBeGreaterThan(0);
    expect(s.clock).toBe('0:02');
  });

  it('does not count the time a tab spent in the background (one very long frame)', () => {
    const s = make();
    s.frame(600_000);
    expect(s.clock).toBe(`0:0${Math.floor(FALL_INTERVAL_MS / 1000)}`);
  });

  it('is saved with the game, and waits for the first touch when it is continued', () => {
    const store = fakeStore();
    const s = make(store);
    while (s.state.placed < 1) s.act({ type: 'drop' });
    wait(s, 5000);
    s.togglePause();
    s.menu('exit');
    expect(store.games.classic?.elapsedMs).toBe(5000);

    const back = make(store, true);
    expect(back.clock).toBe('0:05');
    wait(back, 10_000);
    expect(back.clock).toBe('0:05');
    back.act({ type: 'moveLeft' });
    wait(back, 1000);
    expect(back.clock).toBe('0:06');
  });

  it('starts again at 0:00 for a new game, even when there was a saved one', () => {
    const store = fakeStore();
    const s = make(store);
    while (s.state.placed < 1) s.act({ type: 'drop' });
    wait(s, 5000);
    s.togglePause();
    s.menu('exit');
    expect(make(store).clock).toBe('0:00');
  });

  it('stops when the game ends, and is part of the result', () => {
    const s = make();
    const shown = finishAfter(s, 4000);
    expect(shown.timeMs).toBe(4000);
    expect(s.clock).toBe('0:04');
  });
});

describe('the time breaks a tie in Classic', () => {
  // The same seed and the same drops give the same score every time, so only the clock differs.
  const score = finishAfter(make(), 0).score;

  it('stores the time with a new best score', () => {
    const store = fakeStore({ bestScore: score - 1, bestTimeMs: 1 });
    expect(finishAfter(make(store), 700)).toMatchObject({ newBest: true, best: score, bestTimeMs: 700 });
    expect(store.data).toMatchObject({ bestScore: score, bestTimeMs: 700 });
  });

  it('takes a faster game with an equal score as the new best', () => {
    const store = fakeStore({ bestScore: score, bestTimeMs: 90_000 });
    expect(finishAfter(make(store), 700).newBest).toBe(true);
    expect(store.data).toMatchObject({ bestScore: score, bestTimeMs: 700 });
  });

  it('keeps the old best against a slower game with an equal score', () => {
    const store = fakeStore({ bestScore: score, bestTimeMs: 100 });
    expect(finishAfter(make(store), 700)).toMatchObject({ newBest: false, best: score, timeMs: 700, bestTimeMs: 100 });
    expect(store.saves).toEqual([]);
  });

  it('beats an equal best from before the game had a clock', () => {
    const store = fakeStore({ bestScore: score, bestTimeMs: null });
    // (Not for a 0: that is the value a new player starts with, see the next test.)
    expect(score).not.toBe(0);
    expect(finishAfter(make(store), 700).newBest).toBe(true);
  });

  it('does not call a first game that ends at 0 a new best', () => {
    const store = fakeStore();
    const s = make(store);
    s.endGame();
    s.endGame();
    s.frame(10_000);
    const shown = s.frame(5000).events[0];
    expect(shown).toMatchObject({ type: 'showGameOver', score: 0, newBest: false });
    expect(store.saves).toEqual([]);
  });
});

describe('the time breaks a tie in Daily', () => {
  const daily = (store: FakeStore): PlaySession => new PlaySession({ dict, store, seed: 1, mode: 'daily', date: DAY });

  it('keeps the faster of two tries with the same score, in either order', () => {
    const store = fakeStore();
    expect(finishAfter(daily(store), 900)).toMatchObject({ newBest: true, bestTimeMs: 900 });
    expect(finishAfter(daily(store), 950)).toMatchObject({ newBest: false, timeMs: 950, bestTimeMs: 900 });
    expect(finishAfter(daily(store), 300)).toMatchObject({ newBest: true, bestTimeMs: 300 });
    expect(store.data.daily?.best?.timeMs).toBe(300);
  });
});
