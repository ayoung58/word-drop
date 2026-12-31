import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createGame } from '../core/game';
import { DEFAULT_KEY_BINDINGS } from '../game/logic/keyBindings';
import { clearGame, load, loadGame, save, saveGame } from './index';
import type { SavedGame } from './index';

/** A stand-in for the browser's localStorage, so these tests need no DOM library. */
function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string): string | null => data.get(k) ?? null,
    setItem: (k: string, v: string): void => void data.set(k, v),
    removeItem: (k: string): void => void data.delete(k),
  };
}

const DEFAULTS = { bestScore: 0, bestTimeMs: null, streak: 0, longestStreak: 0, lastPlayedDate: '', daily: null, settings: { muted: false, reducedMotion: false, swipeEnabled: true, keyBindings: DEFAULT_KEY_BINDINGS }, tutorialSeen: false };

let fake: ReturnType<typeof fakeStorage>;
const use = (initial?: Record<string, string>): void => {
  fake = fakeStorage(initial);
  vi.stubGlobal('localStorage', fake);
};

beforeEach(() => use());
afterEach(() => vi.unstubAllGlobals());

describe('load', () => {
  it('gives the defaults when nothing has been saved', () => {
    expect(load()).toEqual(DEFAULTS);
  });

  it('gives the defaults when the saved text is not valid JSON', () => {
    use({ 'word-drop': '{not json' });
    expect(load()).toEqual(DEFAULTS);
  });

  it('gives the defaults when the saved text is empty', () => {
    use({ 'word-drop': '' });
    expect(load()).toEqual(DEFAULTS);
  });

  it('gives the defaults when storage cannot be read (private mode, blocked)', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
    });
    expect(load()).toEqual(DEFAULTS);
  });

  it('fills in a field that an older save does not have', () => {
    use({ 'word-drop': JSON.stringify({ bestScore: 42 }) });
    expect(load()).toEqual({ ...DEFAULTS, bestScore: 42 });
  });

  it('keeps every field of a complete save', () => {
    const saved = { bestScore: 120, bestTimeMs: 184_000, streak: 3, longestStreak: 7, lastPlayedDate: '2026-11-25', daily: { date: '2026-11-25', tries: 2, best: { score: 9, timeMs: 61_000, words: 1, longest: 3, rows: ['GGG'] } }, settings: { muted: true, reducedMotion: true, swipeEnabled: false, keyBindings: { ...DEFAULT_KEY_BINDINGS, left: 'A' } }, tutorialSeen: true };
    use({ 'word-drop': JSON.stringify(saved) });
    expect(load()).toEqual(saved);
  });

  it('returns a new object on every call, so changing one cannot change the defaults or the next load', () => {
    const a = load();
    a.bestScore = 999;
    a.settings.muted = true;
    expect(load()).toEqual(DEFAULTS);
    expect(load()).not.toBe(load());
    expect(load().settings).not.toBe(load().settings);
  });
});

describe('the time of the Classic best', () => {
  it('is unknown for a save from before the game had a clock, or a damaged one, and the score is kept', () => {
    for (const bestTimeMs of [undefined, 'x', -5, null]) {
      use({ 'word-drop': JSON.stringify({ bestScore: 42, bestTimeMs }) });
      expect(load()).toMatchObject({ bestScore: 42, bestTimeMs: null });
    }
  });
});

describe('settings in the saved data', () => {
  it('defaults to sound on, full motion, swipe on, and the default key bindings', () => {
    expect(load().settings).toMatchObject({ muted: false, reducedMotion: false, swipeEnabled: true });
    expect(load().settings.keyBindings).toEqual(DEFAULT_KEY_BINDINGS);
  });

  it('fills in a setting that an older save does not have, keeping the ones it has', () => {
    use({ 'word-drop': JSON.stringify({ bestScore: 5, settings: { muted: true } }) });
    expect(load().settings).toMatchObject({ muted: true, reducedMotion: false, swipeEnabled: true });
  });

  it('ignores a setting with the wrong type, and a settings field that is not an object', () => {
    use({ 'word-drop': JSON.stringify({ settings: { muted: 'yes', reducedMotion: 1 } }) });
    expect(load().settings).toMatchObject({ muted: false, reducedMotion: false });
    use({ 'word-drop': JSON.stringify({ settings: 'loud' }) });
    expect(load().settings).toMatchObject({ muted: false, reducedMotion: false });
    use({ 'word-drop': JSON.stringify({ settings: null }) });
    expect(load().settings).toMatchObject({ muted: false, reducedMotion: false });
  });

  it('are saved and read back (boolean settings)', () => {
    save({ ...DEFAULTS, settings: { ...DEFAULTS.settings, muted: true, reducedMotion: false } });
    expect(load().settings).toMatchObject({ muted: true, reducedMotion: false });
  });

  it('key bindings are saved and read back', () => {
    const custom = { ...DEFAULT_KEY_BINDINGS, left: 'A', right: 'D' };
    save({ ...DEFAULTS, settings: { ...DEFAULTS.settings, keyBindings: custom } });
    expect(load().settings.keyBindings).toEqual(custom);
  });
});

describe('the Daily fields', () => {
  const best = { score: 9, timeMs: 61_000, words: 1, longest: 3, rows: ['GGG'] };

  it('start with no Daily record and a longest streak of 0', () => {
    expect(load().daily).toBeNull();
    expect(load().longestStreak).toBe(0);
  });

  it('start the longest streak at the current streak for a save from before it was kept', () => {
    use({ 'word-drop': JSON.stringify({ streak: 4, lastPlayedDate: '2026-11-25' }) });
    expect(load().longestStreak).toBe(4);
  });

  it('never let the longest streak be lower than the current one', () => {
    use({ 'word-drop': JSON.stringify({ streak: 6, longestStreak: 2 }) });
    expect(load().longestStreak).toBe(6);
  });

  it('read back a Daily record, with or without a finished result', () => {
    use({ 'word-drop': JSON.stringify({ daily: { date: '2026-11-25', tries: 1, best } }) });
    expect(load().daily).toEqual({ date: '2026-11-25', tries: 1, best });
    use({ 'word-drop': JSON.stringify({ daily: { date: '2026-11-25', tries: 1, best: null } }) });
    expect(load().daily).toEqual({ date: '2026-11-25', tries: 1, best: null });
  });

  it('read a Daily result from before the game had a clock as one with an unknown time', () => {
    for (const timeMs of [undefined, 'fast', -1]) {
      use({ 'word-drop': JSON.stringify({ daily: { date: '2026-11-25', tries: 1, best: { ...best, timeMs } } }) });
      expect(load().daily?.best).toEqual({ ...best, timeMs: null });
    }
  });

  it('drop a damaged Daily record instead of showing wrong numbers', () => {
    for (const daily of ['x', 5, { date: 3, tries: 1, best: null }, { date: 'd', tries: -1, best: null }, { date: 'd', tries: 1, best: { score: 'a' } }, { date: 'd', tries: 1 }, { date: 'd', tries: 1, best: { ...best, rows: [1] } }]) {
      use({ 'word-drop': JSON.stringify({ bestScore: 3, daily }) });
      expect(load()).toEqual({ ...DEFAULTS, bestScore: 3 });
    }
  });
});

describe('the tutorial-seen flag', () => {
  it('starts false, so a first-time player is offered the tutorial', () => {
    expect(load().tutorialSeen).toBe(false);
  });

  it('is saved and read back', () => {
    save({ ...DEFAULTS, tutorialSeen: true });
    expect(load().tutorialSeen).toBe(true);
  });

  it('is false for a save from before the tutorial existed, and for a value of the wrong type', () => {
    use({ 'word-drop': JSON.stringify({ bestScore: 9 }) });
    expect(load().tutorialSeen).toBe(false);
    use({ 'word-drop': JSON.stringify({ tutorialSeen: 'yes' }) });
    expect(load().tutorialSeen).toBe(false);
  });
});

describe('save', () => {
  it('writes under the "word-drop" key as JSON', () => {
    const data = { ...DEFAULTS, bestScore: 55, streak: 2, longestStreak: 2, lastPlayedDate: '2026-11-26' };
    save(data);
    expect(JSON.parse(fake.data.get('word-drop') ?? 'null')).toEqual(data);
  });

  it('can be read back by load', () => {
    const data = { ...DEFAULTS, bestScore: -4, streak: 1, longestStreak: 1, lastPlayedDate: '2026-11-26' };
    save(data);
    expect(load()).toEqual(data);
  });

  it('replaces an earlier save', () => {
    save({ ...DEFAULTS, bestScore: 10 });
    save({ ...DEFAULTS, bestScore: 30 });
    expect(load().bestScore).toBe(30);
  });
});

describe('saved games', () => {
  const game = (): SavedGame => ({ version: 1, score: 12, elapsedMs: 30_000, state: createGame(7) });

  it('is empty when nothing was saved', () => {
    expect(loadGame('classic')).toBeNull();
  });

  it('saves and loads a game, state and all', () => {
    saveGame('classic', game());
    expect(loadGame('classic')).toEqual(game());
  });

  it('keeps one game per mode', () => {
    saveGame('classic', game());
    expect(loadGame('daily')).toBeNull();
    saveGame('daily', { ...game(), score: 99 });
    expect(loadGame('classic')?.score).toBe(12);
    expect(loadGame('daily')?.score).toBe(99);
  });

  it('keeps the best score and settings separate from the game, so one cannot overwrite the other', () => {
    save({ ...DEFAULTS, bestScore: 77 });
    saveGame('classic', game());
    expect(load().bestScore).toBe(77);
    save({ ...DEFAULTS, bestScore: 78 });
    expect(loadGame('classic')).toEqual(game());
  });

  it('replaces the earlier game in the same mode', () => {
    saveGame('classic', game());
    saveGame('classic', { ...game(), score: 40 });
    expect(loadGame('classic')?.score).toBe(40);
  });

  it('can be cleared, and clearing an empty slot is fine', () => {
    saveGame('classic', game());
    clearGame('classic');
    expect(loadGame('classic')).toBeNull();
    expect(() => clearGame('classic')).not.toThrow();
  });

  it('gives null (not a crash) for text that is not JSON, or has the wrong shape', () => {
    use({ 'word-drop-game-classic': '{broken' });
    expect(loadGame('classic')).toBeNull();
    for (const bad of ['null', '5', '"text"', '[]', '{}', JSON.stringify({ version: 1, score: 3 }), JSON.stringify({ version: 'x', score: 3, state: {} }), JSON.stringify({ version: 1, score: 3, state: null })]) {
      use({ 'word-drop-game-classic': bad });
      expect(loadGame('classic'), bad).toBeNull();
    }
  });

  it('gives null when storage cannot be read, and does not crash when it cannot be written', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('full');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    });
    expect(loadGame('classic')).toBeNull();
    expect(() => saveGame('classic', game())).not.toThrow();
    expect(() => clearGame('classic')).not.toThrow();
  });

  it('returns a new object on every load', () => {
    saveGame('classic', game());
    expect(loadGame('classic')).not.toBe(loadGame('classic'));
  });
});
