// Helpers shared by the screen-logic tests. Not game code: only *.test.ts files import it.
import type { ModeId, SavedGame, Settings, StoredData } from '../../storage';
import type { Store } from './session';
import { DEFAULT_KEY_BINDINGS } from './keyBindings';

/** Accepts the full StoredData or a partial form where `settings` may omit new fields. */
export type FakeStoreInit = Partial<Omit<StoredData, 'settings'>> & { settings?: Partial<Settings> };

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

const DEFAULT_SETTINGS: Settings = { muted: false, reducedMotion: false, swipeEnabled: true, keyBindings: DEFAULT_KEY_BINDINGS };

/** A store that lives in memory and remembers what was written, so tests need no browser storage. */
export function fakeStore(initial: FakeStoreInit = {}): FakeStore {
  // Deep-merge settings so callers that only specify { muted: true } still get the full Settings object.
  const settings: Settings = { ...DEFAULT_SETTINGS, ...(initial.settings ?? {}) };
  const { settings: _ignored, ...rest } = initial;
  void _ignored;
  const store: FakeStore = {
    saves: [],
    data: { bestScore: 0, bestTimeMs: null, streak: 0, longestStreak: 0, lastPlayedDate: '', daily: null, settings, tutorialSeen: false, ...rest },
    games: {},
    gameSaves: [],
    clears: [],
    load: (): StoredData => ({ ...store.data, settings: { ...store.data.settings, keyBindings: { ...store.data.settings.keyBindings } } }),
    save: (d: StoredData): void => {
      store.data = { ...d, settings: { ...d.settings, keyBindings: { ...d.settings.keyBindings } } };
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
