import { describe, expect, it } from 'vitest';
import { createGame } from '../../core/game';
import { dailySeed } from '../../core/rng';
import { createDictionary } from '../../core/words';
import { dailyToday } from '../../storage/daily';
import { PlaySession } from './session';
import type { SessionEvent, Update } from './session';
import { toSavedGame } from './saves';
import { fakeStore } from './testkit';
import type { FakeStore } from './testkit';

const dict = createDictionary(['CAT', 'DOG', 'STARE']);
const DAY = '2026-11-28';
const daily = (store: FakeStore, over: { date?: string; resume?: boolean } = {}): PlaySession =>
  new PlaySession({ dict, store, seed: 999, mode: 'daily', date: over.date ?? DAY, resume: over.resume });

/** Plays until the board is full and the game is over. Returns the events of the last action. */
function playOut(s: PlaySession): SessionEvent[] {
  let last: Update = { events: [], redraw: 'none' };
  while (!s.state.over) last = s.act({ type: 'drop' });
  return last.events;
}

const shown = (s: PlaySession): Extract<SessionEvent, { type: 'showGameOver' }> => {
  const u = s.frame(5000);
  const e = u.events.find((x) => x.type === 'showGameOver');
  if (!e || e.type !== 'showGameOver') throw new Error('no game over screen');
  return e;
};

describe('a new Daily game', () => {
  it('uses the board of the date, whatever seed the scene gave', () => {
    const s = daily(fakeStore());
    expect(s.state.seed).toBe(dailySeed(DAY));
    expect(s.state.mode).toBe('daily');
    expect(s.state.premium).toEqual(createGame(dailySeed(DAY), 'daily').premium);
  });

  it('gives the same first pieces on two devices on the same date', () => {
    const a = daily(fakeStore());
    const b = daily(fakeStore());
    expect(a.state).toEqual(b.state);
    for (const s of [a, b]) for (let i = 0; i < 30; i++) s.act({ type: 'drop' });
    expect(a.state).toEqual(b.state);
  });

  it('gives a different board on another date', () => {
    expect(daily(fakeStore(), { date: '2026-11-29' }).state.premium).not.toEqual(daily(fakeStore()).state.premium);
  });

  it('does not count a try until the first piece lands', () => {
    const store = fakeStore();
    const s = daily(store);
    expect(dailyToday(store.data, DAY).tries).toBe(0);
    while (s.state.placed < 1) s.act({ type: 'drop' });
    expect(dailyToday(store.data, DAY).tries).toBe(1);
  });

  it('counts a try for each new game once a piece lands, so choosing New game over a saved one is another try', () => {
    const store = fakeStore();
    const first = daily(store);
    for (let i = 0; i < 12; i++) first.act({ type: 'drop' });
    const second = daily(store, { resume: false });
    while (second.state.placed < 1) second.act({ type: 'drop' });
    expect(dailyToday(store.data, DAY).tries).toBe(2);
  });

  it('forgets the saved Daily game, and leaves the Classic one alone', () => {
    const store = fakeStore();
    store.saveGame('classic', toSavedGame(createGame(5), 0, 0));
    daily(store);
    expect(store.clears).toEqual(['daily']);
    expect(store.games.classic).toBeDefined();
  });

  it('needs a date', () => {
    expect(() => new PlaySession({ dict, store: fakeStore(), seed: 1, mode: 'daily' })).toThrow();
  });

  it('saves to the Daily slot, not the Classic one', () => {
    const store = fakeStore();
    const s = daily(store);
    while (s.state.placed < 1) s.act({ type: 'drop' });
    expect(store.games.daily?.state.mode).toBe('daily');
    expect(store.games.classic).toBeUndefined();
  });
});

describe('continuing a Daily game', () => {
  const inProgress = (): FakeStore => {
    const store = fakeStore();
    const s = daily(store);
    while (s.state.placed < 3) s.act({ type: 'drop' });
    return store;
  };

  it('does not count another try', () => {
    const store = inProgress();
    daily(store, { resume: true });
    expect(dailyToday(store.data, DAY).tries).toBe(1);
  });

  it('continues the saved board', () => {
    const store = inProgress();
    const saved = store.games.daily?.state;
    expect(daily(store, { resume: true }).state.grid).toEqual(saved?.grid);
  });

  it('lets yesterday\'s game expire: a new game of the new day starts, and it is a try once a piece lands', () => {
    const store = inProgress();
    const s = daily(store, { resume: true, date: '2026-11-29' });
    expect(s.state.seed).toBe(dailySeed('2026-11-29'));
    expect(s.state.placed).toBe(0);
    expect(dailyToday(store.data, '2026-11-29').tries).toBe(0);
    expect(store.games.daily).toBeUndefined();
    while (s.state.placed < 1) s.act({ type: 'drop' });
    expect(dailyToday(store.data, '2026-11-29').tries).toBe(1);
    expect(store.games.daily?.state.mode).toBe('daily');
  });
});

describe('the falling piece when a game is continued', () => {
  it('goes back to the top, in Classic and in Daily', () => {
    for (const mode of ['classic', 'daily'] as const) {
      const store = fakeStore();
      const first = new PlaySession({ dict, store, seed: 4, mode, date: DAY });
      while (first.state.placed < 2) first.act({ type: 'drop' });
      // Two more rows down, then leave from the pause menu, which saves the game with the piece part way down.
      first.act({ type: 'drop' });
      first.act({ type: 'drop' });
      first.togglePause();
      first.menu('exit');
      if (mode === 'daily') first.menu('exit');
      expect(store.games[mode]?.state.piece?.row).toBe(2);

      const again = new PlaySession({ dict, store, seed: 4, mode, date: DAY, resume: true });
      expect(again.state.piece?.row).toBe(0);
      expect(again.state.piece?.col).toBe(store.games[mode]?.state.piece?.col);
      expect(again.state.grid).toEqual(store.games[mode]?.state.grid);
    }
  });

  it('is not about to land: it takes a full gravity interval for the first step after the first touch', () => {
    const store = fakeStore();
    const first = new PlaySession({ dict, store, seed: 4 });
    while (first.state.placed < 1) first.act({ type: 'drop' });
    first.act({ type: 'drop' });
    first.togglePause();
    first.menu('exit');
    const again = new PlaySession({ dict, store, seed: 4, resume: true });
    expect(again.waiting).toBe(true);
    expect(again.state.piece?.row).toBe(0);
  });
});

describe('finishing a Daily game', () => {
  it('counts the day in the streak and records the score', () => {
    const store = fakeStore({ streak: 2, longestStreak: 2, lastPlayedDate: '2026-11-27' });
    const s = daily(store);
    playOut(s);
    const result = shown(s);
    expect(result.daily).toMatchObject({ date: DAY, tries: 1, streak: 3, longestStreak: 3, newBest: true, best: s.evaluated.score });
    expect(store.data).toMatchObject({ streak: 3, longestStreak: 3, lastPlayedDate: DAY });
    expect(dailyToday(store.data, DAY).best?.score).toBe(s.evaluated.score);
  });

  it('does not change the Classic best score, and keeps the game over screen about the Daily result', () => {
    const store = fakeStore({ bestScore: 77 });
    const s = daily(store);
    playOut(s);
    const result = shown(s);
    expect(store.data.bestScore).toBe(77);
    expect(result.mode).toBe('daily');
    expect(result.score).toBe(s.evaluated.score);
    // On this screen est is today's best for the Daily, not the Classic best.
    expect(result.best).toBe(result.daily?.best);
  });

  it('forgets the saved game', () => {
    const store = fakeStore();
    const s = daily(store);
    playOut(s);
    expect(store.games.daily).toBeUndefined();
  });

  it('counts finishing early the same as finishing by playing', () => {
    const store = fakeStore();
    const s = daily(store);
    while (s.state.placed < 2) s.act({ type: 'drop' });
    s.endGame();
    s.endGame();
    s.frame(10_000);
    const result = shown(s);
    expect(result.daily?.streak).toBe(1);
    expect(dailyToday(store.data, DAY).best).not.toBeNull();
  });

  it('does not count a game that was left half way: no streak, no score', () => {
    const store = fakeStore();
    const s = daily(store);
    while (s.state.placed < 3) s.act({ type: 'drop' });
    s.togglePause();
    s.menu('exit');
    s.menu('exit');
    expect(store.data.streak).toBe(0);
    expect(store.data.lastPlayedDate).toBe('');
    expect(dailyToday(store.data, DAY).best).toBeNull();
  });

  it('keeps the better result of two tries and counts both tries; a lower second score is not a new best', () => {
    const store = fakeStore();
    const first = daily(store);
    playOut(first);
    const a = shown(first);

    const second = daily(store);
    while (second.state.placed < 1) second.act({ type: 'drop' });
    second.endGame();
    second.endGame();
    second.frame(10_000);
    const b = shown(second);

    expect(dailyToday(store.data, DAY).tries).toBe(2);
    expect(b.daily?.tries).toBe(2);
    expect(b.daily?.best).toBe(Math.max(a.score, b.score));
    expect(b.daily?.newBest).toBe(b.score > a.score);
    // The streak counts the day once.
    expect(b.daily?.streak).toBe(1);
  });

  it('puts the share text in the result: date, score, tries, streak and a board with no letters', () => {
    const store = fakeStore();
    const s = daily(store);
    playOut(s);
    const text = shown(s).daily?.shareText ?? '';
    expect(text).toContain(`WORDROP Daily ${DAY}`);
    expect(text).toContain(`Score ${s.evaluated.score}`);
    expect(text).toContain('1 try');
    expect(text).toContain('Streak 1');
    expect(text.split('\n')).toHaveLength(3 + 10);
  });

  it('shares the best result of the day, not the last one', () => {
    const store = fakeStore();
    const first = daily(store);
    playOut(first);
    shown(first);
    const bestRows = dailyToday(store.data, DAY).best?.rows;

    const second = daily(store);
    while (second.state.placed < 1) second.act({ type: 'drop' });
    second.endGame();
    second.endGame();
    second.frame(10_000);
    const result = shown(second);
    const best = dailyToday(store.data, DAY).best;
    expect(result.daily?.shareText).toContain(`Score ${best?.score}`);
    if (best?.score === first.evaluated.score) expect(best?.rows).toEqual(bestRows);
  });
});

describe('Daily leave and restart without wasting a try', () => {
  it('does not count a try when the player leaves before any piece lands', () => {
    const store = fakeStore();
    const s = daily(store);
    s.togglePause();
    s.menu('exit');
    expect(dailyToday(store.data, DAY).tries).toBe(0);
    expect(store.clears).toContain('daily');
  });

  it('asks for a second press to leave once a piece has landed', () => {
    const store = fakeStore();
    const s = daily(store);
    while (s.state.placed < 1) s.act({ type: 'drop' });
    s.togglePause();
    expect(s.exitArmed).toBe(false);
    expect(s.menu('exit').events).toEqual([]);
    expect(s.exitArmed).toBe(true);
    expect(s.status()).toBe('USES A TRY');
    expect(s.menu('exit').events).toEqual([{ type: 'exitToMenu' }]);
  });

  it('restarts at once when no piece has landed, and still counts no try', () => {
    const store = fakeStore();
    const s = daily(store);
    expect(s.restart().events).toEqual([{ type: 'restart' }]);
    expect(dailyToday(store.data, DAY).tries).toBe(0);
  });

  it('asks for a second press to restart once a piece has landed', () => {
    const store = fakeStore();
    const s = daily(store);
    while (s.state.placed < 1) s.act({ type: 'drop' });
    expect(s.restart().events).toEqual([]);
    expect(s.restartArmed).toBe(true);
    expect(s.status()).toBe('USES A TRY');
    expect(s.restart().events).toEqual([{ type: 'restart' }]);
  });
});

describe('a Classic game is not changed by Daily', () => {
  it('has no Daily result, no tries and no streak', () => {
    const store = fakeStore();
    const s = new PlaySession({ dict, store, seed: 3 });
    playOut(s);
    const result = shown(s);
    expect(result.daily).toBeNull();
    expect(result.mode).toBe('classic');
    expect(store.data.streak).toBe(0);
    expect(store.data.daily).toBeNull();
  });

  it('still saves a new Classic best', () => {
    const store = fakeStore();
    const s = new PlaySession({ dict, store, seed: 3 });
    playOut(s);
    expect(store.data.bestScore).toBe(Math.max(0, s.evaluated.score));
  });
});
