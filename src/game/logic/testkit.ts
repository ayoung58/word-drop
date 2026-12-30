// Helpers shared by the screen-logic tests. Not game code: only *.test.ts files import it.
import type { ModeId, SavedGame, StoredData } from '../../storage';
import type { Store } from './session';

export interface FakeStore extends Store {
  /** Every record written with `save`, in order. */
  saves: StoredData[];
  data: StoredData;
  /** The game in progress for each mode. */
  games: Partial<Record<ModeId, SavedGame>>;
  /** Every game written with `saveGame`. */
  gameSaves: SavedGame[];
  /** How many times `clearGame` was called. */
  clears: ModeId[];
}

/** A store that lives in memory and remembers what was written, so tests need no browser storage. */
export function fakeStore(initial: Partial<StoredData> = {}): FakeStore {
  const store: FakeStore = {
    saves: [],
    data: { bestScore: 0, bestTimeMs: null, streak: 0, longestStreak: 0, lastPlayedDate: '', daily: null, settings: { muted: false, reducedMotion: false }, tutorialSeen: false, ...initial },
    games: {},
    gameSaves: [],
    clears: [],
    load: (): StoredData => ({ ...store.data, settings: { ...store.data.settings } }),
    save: (d: StoredData): void => {
      store.data = { ...d, settings: { ...d.settings } };
      store.saves.push({ ...d });
    },
    loadGame: (mode: ModeId): SavedGame | null => {
      const g = store.games[mode];
      return g ? structuredClone(g) : null;
    },
    saveGame: (mode: ModeId, game: SavedGame): void => {
      store.games[mode] = structuredClone(game);
      store.gameSaves.push(structuredClone(game));
    },
    clearGame: (mode: ModeId): void => {
      delete store.games[mode];
      store.clears.push(mode);
    },
  };
  return store;
}
