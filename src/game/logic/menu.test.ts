import { describe, expect, it } from 'vitest';
import { STATE_VERSION } from '../../core/config';
import { createGame, step } from '../../core/game';
import { classicChoice, DAILY_NOTE, menuModel, TITLE } from './menu';
import { toSavedGame } from './saves';
import { fakeStore } from './testkit';

const playedState = () => {
  let s = createGame(3);
  for (let i = 0; i < 30; i++) s = step(s, { type: 'drop' });
  return s;
};

describe('menuModel', () => {
  it('shows the title and the best score and streak from storage', () => {
    const m = menuModel(fakeStore({ bestScore: 120, streak: 4 }));
    expect(TITLE).toBe('WORDROP');
    expect(m.bestLine).toBe('BEST 120');
    expect(m.streakLine).toBe('STREAK 4');
  });

  it('starts with a best of 0 and a streak of 0', () => {
    const m = menuModel(fakeStore());
    expect(m.bestLine).toBe('BEST 0');
    expect(m.streakLine).toBe('STREAK 0');
  });

  it('shows a negative best score as it is', () => {
    expect(menuModel(fakeStore({ bestScore: -7 })).bestLine).toBe('BEST -7');
  });

  it('has no saved Classic game when nothing was saved', () => {
    expect(menuModel(fakeStore()).classic.saved).toBeNull();
  });

  it('describes a saved Classic game with its score and pieces', () => {
    const store = fakeStore();
    const state = playedState();
    store.saveGame('classic', toSavedGame(state, 14));
    expect(menuModel(store).classic.saved).toEqual({ score: 14, placed: state.placed, line: `Score 14 \u00b7 ${state.placed} pieces placed` });
  });

  it('says "1 piece placed" in the singular', () => {
    const store = fakeStore();
    const state = { ...playedState(), placed: 1 };
    store.saveGame('classic', toSavedGame(state, 0));
    expect(menuModel(store).classic.saved?.line).toBe('Score 0 \u00b7 1 piece placed');
  });

  it('ignores a saved game that cannot be continued, so Continue is never offered for it', () => {
    const store = fakeStore();
    store.saveGame('classic', { ...toSavedGame(playedState(), 5), version: STATE_VERSION + 1 });
    expect(menuModel(store).classic.saved).toBeNull();
  });

  it('keeps Daily switched off until M4.3, with a note saying so', () => {
    const m = menuModel(fakeStore());
    expect(m.daily.available).toBe(false);
    expect(m.daily.note).toBe(DAILY_NOTE);
    expect(DAILY_NOTE).toMatch(/soon/i);
  });

  it('does not use a saved Daily game for the Classic card', () => {
    const store = fakeStore();
    store.saveGame('daily', toSavedGame(playedState(), 5));
    expect(menuModel(store).classic.saved).toBeNull();
  });
});

describe('classicChoice', () => {
  it('starts a new game straight away when the tutorial is done and there is nothing to continue', () => {
    expect(classicChoice(menuModel(fakeStore({ tutorialSeen: true })))).toBe('new');
  });

  it('asks Continue or New game when a game was saved', () => {
    const store = fakeStore({ tutorialSeen: true });
    store.saveGame('classic', toSavedGame(playedState(), 5));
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
    store.saveGame('classic', toSavedGame(playedState(), 5));
    expect(classicChoice(menuModel(store))).toBe('ask');
  });
});