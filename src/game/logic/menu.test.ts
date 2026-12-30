import { describe, expect, it } from 'vitest';
import { STATE_VERSION } from '../../core/config';
import { createGame, step } from '../../core/game';
import { dailySeed } from '../../core/rng';
import { classicChoice, dailyChoice, menuModel as model, TITLE, triesToday } from './menu';
import type { MenuStore } from './menu';
import { toSavedGame } from './saves';
import { fakeStore } from './testkit';

const playedState = () => {
  let s = createGame(3);
  for (let i = 0; i < 30; i++) s = step(s, { type: 'drop' });
  return s;
};

const TODAY = '2026-11-28';
const menuModel = (store: MenuStore, today = TODAY) => model(store, today);

describe('menuModel', () => {
  it('shows the title and the best score and streak from storage', () => {
    const m = menuModel(fakeStore({ bestScore: 120, streak: 4, longestStreak: 9, lastPlayedDate: '2026-11-27' }));
    expect(TITLE).toBe('WORDROP');
    expect(m.bestLine).toBe('BEST SCORE 120');
    expect(m.streakLine).toBe('DAILY STREAK 4 \u00b7 LONGEST 9');
  });

  it('starts with a best of 0 and a streak of 0', () => {
    const m = menuModel(fakeStore());
    expect(m.bestLine).toBe('BEST SCORE 0');
    expect(m.streakLine).toBe('DAILY STREAK 0');
  });

  it('shows a negative best score as it is', () => {
    expect(menuModel(fakeStore({ bestScore: -7 })).bestLine).toBe('BEST SCORE -7');
  });

  it('has no saved Classic game when nothing was saved', () => {
    expect(menuModel(fakeStore()).classic.saved).toBeNull();
  });

  it('describes a saved Classic game with its score and pieces', () => {
    const store = fakeStore();
    const state = playedState();
    store.saveGame('classic', toSavedGame(state, 14, 0));
    expect(menuModel(store).classic.saved).toEqual({ score: 14, placed: state.placed, line: `Score 14 \u00b7 ${state.placed} pieces placed` });
  });

  it('says "1 piece placed" in the singular', () => {
    const store = fakeStore();
    const state = { ...playedState(), placed: 1 };
    store.saveGame('classic', toSavedGame(state, 0, 0));
    expect(menuModel(store).classic.saved?.line).toBe('Score 0 \u00b7 1 piece placed');
  });

  it('ignores a saved game that cannot be continued, so Continue is never offered for it', () => {
    const store = fakeStore();
    store.saveGame('classic', { ...toSavedGame(playedState(), 5, 0), version: STATE_VERSION + 1 });
    expect(menuModel(store).classic.saved).toBeNull();
  });

  it('does not use a saved Daily game for the Classic card', () => {
    const store = fakeStore();
    store.saveGame('daily', toSavedGame(playedState(), 5, 0));
    expect(menuModel(store).classic.saved).toBeNull();
  });
});

describe('the streak line', () => {
  it('shows 0 once a day was missed, but keeps the longest', () => {
    const m = menuModel(fakeStore({ streak: 4, longestStreak: 4, lastPlayedDate: '2026-11-25' }));
    expect(m.streakLine).toBe('DAILY STREAK 0 \u00b7 LONGEST 4');
  });

  it('keeps the streak on the day it was earned', () => {
    expect(menuModel(fakeStore({ streak: 2, longestStreak: 2, lastPlayedDate: TODAY })).streakLine).toBe('DAILY STREAK 2');
  });
});

describe('the Daily card', () => {
  const dailyGame = (date: string) => {
    let s = createGame(dailySeed(date), 'daily');
    for (let i = 0; i < 30; i++) s = step(s, { type: 'drop' });
    return s;
  };
  const best = { score: 12, timeMs: 60_000, words: 1, longest: 3, rows: ['GGG'] };

  it('has no tries line before the first try', () => {
    const d = menuModel(fakeStore()).daily;
    expect(d.tries).toBe(0);
    expect(d.triesLine).toBeNull();
    expect(d.saved).toBeNull();
  });

  it('shows the tries today once there is at least one', () => {
    expect(menuModel(fakeStore({ daily: { date: TODAY, tries: 1, best: null } })).daily.triesLine).toBe('1 try today');
    expect(menuModel(fakeStore({ daily: { date: TODAY, tries: 3, best } })).daily.triesLine).toBe('3 tries today');
    expect(triesToday(2)).toBe('2 tries today');
  });

  it('starts the tries again on a new day', () => {
    const d = menuModel(fakeStore({ daily: { date: '2026-11-27', tries: 5, best } })).daily;
    expect(d.tries).toBe(0);
    expect(d.triesLine).toBeNull();
  });

  it('offers Continue for a Daily game started today', () => {
    const store = fakeStore();
    const s = dailyGame(TODAY);
    store.saveGame('daily', toSavedGame(s, 8, 0));
    expect(menuModel(store).daily.saved).toEqual({ score: 8, placed: s.placed, line: `Score 8 \u00b7 ${s.placed} pieces placed` });
  });

  it('does not offer Continue for yesterday\'s Daily game: it has expired', () => {
    const store = fakeStore();
    store.saveGame('daily', toSavedGame(dailyGame('2026-11-27'), 8, 0));
    expect(menuModel(store).daily.saved).toBeNull();
  });

  it('keeps the Daily and Classic saves apart', () => {
    const store = fakeStore();
    store.saveGame('classic', toSavedGame(playedState(), 5, 0));
    expect(menuModel(store).daily.saved).toBeNull();
  });
});

describe('dailyChoice', () => {
  it('starts the tutorial the first time ever, then a new game straight away', () => {
    expect(dailyChoice(menuModel(fakeStore()))).toBe('tutorial');
    expect(dailyChoice(menuModel(fakeStore({ tutorialSeen: true })))).toBe('new');
  });

  it('asks Continue or New game when today has a game in progress', () => {
    const store = fakeStore({ tutorialSeen: true });
    store.saveGame('daily', toSavedGame(createGame(dailySeed(TODAY), 'daily'), 0, 0));
    // A game with no landed piece is still a game in progress for Daily: the try was already counted.
    expect(dailyChoice(menuModel(store))).toBe('ask');
  });

  it('does not ask for an expired game', () => {
    const store = fakeStore({ tutorialSeen: true });
    store.saveGame('daily', toSavedGame(createGame(dailySeed('2026-11-27'), 'daily'), 0, 0));
    expect(dailyChoice(menuModel(store))).toBe('new');
  });
});

describe('classicChoice', () => {
  it('starts a new game straight away when the tutorial is done and there is nothing to continue', () => {
    expect(classicChoice(menuModel(fakeStore({ tutorialSeen: true })))).toBe('new');
  });

  it('asks Continue or New game when a game was saved', () => {
    const store = fakeStore({ tutorialSeen: true });
    store.saveGame('classic', toSavedGame(playedState(), 5, 0));
    expect(classicChoice(menuModel(store))).toBe('ask');
  });

  // M4.2: the tutorial starts by itself the first time Classic is pressed, and never again once it was finished or skipped.
  it('starts the tutorial the first time, before any game', () => {
    expect(classicChoice(menuModel(fakeStore()))).toBe('tutorial');
  });

  it('does not offer the tutorial again once it was seen', () => {
    expect(menuModel(fakeStore({ tutorialSeen: true })).tutorialSeen).toBe(true);
    expect(classicChoice(menuModel(fakeStore({ tutorialSeen: true })))).not.toBe('tutorial');
  });

  it('lets a player with a saved game continue it, even if the tutorial was never seen', () => {
    const store = fakeStore({ tutorialSeen: false });
    store.saveGame('classic', toSavedGame(playedState(), 5, 0));
    expect(classicChoice(menuModel(store))).toBe('ask');
  });
});