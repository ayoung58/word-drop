// Persistent storage for best score, streak, settings and the game in progress.
// Everything goes through this module so the backend (localStorage, Capacitor
// Preferences, cloud) can be swapped without touching game logic.
import type { GameState } from '../core/types';
import { DEFAULT_KEY_BINDINGS, readKeyBindings } from '../game/logic/keyBindings';
import type { KeyBindings } from '../game/logic/keyBindings';

export type { KeyBindings };

export interface Settings {
  /** All sound off. */
  muted: boolean;
  /** No squash, pulse, count-up or glide animations. */
  reducedMotion: boolean;
  /** Board swipe gestures enabled (useful to toggle off on mobile when using a keyboard). */
  swipeEnabled: boolean;
  /** Which keyboard key fires each bindable action. */
  keyBindings: KeyBindings;
}

/** What is kept of a finished Daily game, enough to show and share it without the board. */
export interface DailyShare {
  score: number;
  /** Playing time, which breaks a tie. Null for a result from before the game had a clock. */
  timeMs: number | null;
  /** Closed (scored) words. */
  words: number;
  /** Letters in the longest closed word, 0 if there was none. A length, not the word, so sharing spoils nothing. */
  longest: number;
  /** The final board, top row first, one character per cell (see logic/share.ts). No letters, so sharing spoils nothing. */
  rows: string[];
}

/** Today's Daily: tries so far and the best finished result. */
export interface DailyRecord {
  /** ISO date this record is for. */
  date: string;
  tries: number;
  best: DailyShare | null;
}

export interface StoredData {
  /** The Classic best. Daily has its own result in `daily`. */
  bestScore: number;
  /** Playing time of the Classic best. Null when there is none, or when it is from before the game had a clock. */
  bestTimeMs: number | null;
  /** Consecutive days with a finished Daily, as of `lastPlayedDate` (see streak.ts for what to show). */
  streak: number;
  /** The longest streak ever. */
  longestStreak: number;
  /** ISO date string of the last finished Daily, e.g. '2026-11-23'. */
  lastPlayedDate: string;
  daily: DailyRecord | null;
  settings: Settings;
  /** The player has finished or skipped the tutorial, so it no longer starts by itself. */
  tutorialSeen: boolean;
}

/** The game modes that can have a game in progress. */
export type ModeId = 'classic' | 'daily';

/** A game in progress. `state` is plain data (core guarantees it), so it is saved as it is. */
export interface SavedGame {
  /** STATE_VERSION when it was saved. A game from another version is not resumed (see logic/saves.ts). */
  version: number;
  /** The score at the time, for the Continue prompt. */
  score: number;
  /** Playing time so far, so the clock carries on where it stopped. */
  elapsedMs: number;
  state: GameState;
}

const KEY = 'word-drop';
// The game in progress has its own keys: it changes on every landing, and writing it must never touch the best score or settings.
const gameKey = (mode: ModeId): string => `${KEY}-game-${mode}`;

const DEFAULT_SETTINGS: Settings = { muted: false, reducedMotion: false, swipeEnabled: true, keyBindings: DEFAULT_KEY_BINDINGS };
const DEFAULTS: StoredData = { bestScore: 0, bestTimeMs: null, streak: 0, longestStreak: 0, lastPlayedDate: '', daily: null, settings: DEFAULT_SETTINGS, tutorialSeen: false };

/** A fresh copy each time, so nobody can change the defaults by changing what they were given. */
const defaults = (): StoredData => ({ ...DEFAULTS, settings: { ...DEFAULT_SETTINGS } });

/** Keeps only the settings that have the right type, so a damaged or older save cannot put a wrong value in. */
function readSettings(raw: unknown): Settings {
  const found = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    muted: typeof found.muted === 'boolean' ? found.muted : DEFAULT_SETTINGS.muted,
    reducedMotion: typeof found.reducedMotion === 'boolean' ? found.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
    swipeEnabled: typeof found.swipeEnabled === 'boolean' ? found.swipeEnabled : DEFAULT_SETTINGS.swipeEnabled,
    keyBindings: readKeyBindings(found.keyBindings),
  };
}

const isCount = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0;

/** A time that is missing (an older save) or damaged is unknown; the score it belongs to is still good. */
const readTime = (v: unknown): number | null => (isCount(v) ? v : null);

/** A damaged Daily record is dropped (the player loses today's tries, nothing else) rather than shown wrongly. */
function readDaily(raw: unknown): DailyRecord | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.date !== 'string' || !isCount(r.tries)) return null;
  if (r.best === null) return { date: r.date, tries: r.tries, best: null };
  const b = r.best as Record<string, unknown> | undefined;
  const ok =
    typeof b === 'object' &&
    b !== null &&
    typeof b.score === 'number' &&
    Number.isFinite(b.score) &&
    isCount(b.words) &&
    isCount(b.longest) &&
    Array.isArray(b.rows) &&
    b.rows.every((row) => typeof row === 'string');
  return ok ? { date: r.date, tries: r.tries, best: { ...(r.best as DailyShare), timeMs: readTime(b.timeMs) } } : null;
}

export function load(): StoredData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw) as Partial<StoredData>;
    // Spread over the defaults so a save from an older version still has every field.
    const merged = { ...defaults(), ...parsed };
    return {
      ...merged,
      bestTimeMs: readTime(parsed.bestTimeMs),
      // A save from before the longest streak was kept starts it at the current streak.
      longestStreak: Math.max(isCount(parsed.longestStreak) ? parsed.longestStreak : 0, isCount(merged.streak) ? merged.streak : 0),
      daily: readDaily(parsed.daily),
      settings: readSettings(parsed.settings),
      tutorialSeen: parsed.tutorialSeen === true,
    };
  } catch {
    // Corrupted data or storage unavailable: start fresh.
    return defaults();
  }
}

export function save(data: StoredData): void {
  localStorage.setItem(KEY, JSON.stringify(data));
}

/** The game in progress for a mode, or null if there is none or it cannot be read. */
export function loadGame(mode: ModeId): SavedGame | null {
  try {
    const raw = localStorage.getItem(gameKey(mode));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedGame> | null;
    const ok = typeof parsed === 'object' && parsed !== null && typeof parsed.version === 'number' && typeof parsed.score === 'number' && typeof parsed.state === 'object' && parsed.state !== null;
    return ok ? (parsed as SavedGame) : null;
  } catch {
    return null;
  }
}

/** Autosave must never crash the game, so a full or blocked storage is ignored: the player just loses the resume. */
export function saveGame(mode: ModeId, game: SavedGame): void {
  try {
    localStorage.setItem(gameKey(mode), JSON.stringify(game));
  } catch {
    // Nothing useful to do.
  }
}

export function clearGame(mode: ModeId): void {
  try {
    localStorage.removeItem(gameKey(mode));
  } catch {
    // Nothing useful to do.
  }
}
