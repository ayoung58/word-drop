// Persistent storage for best score, streak, settings and the game in progress.
// Everything goes through this module so the backend (localStorage, Capacitor
// Preferences, cloud) can be swapped without touching game logic.
import type { GameState } from '../core/types';

export interface Settings {
  /** All sound off. */
  muted: boolean;
  /** No squash, pulse, count-up or glide animations. */
  reducedMotion: boolean;
}

export interface StoredData {
  bestScore: number;
  streak: number;
  /** ISO date string of the last completed game, e.g. '2026-11-23'. */
  lastPlayedDate: string;
  settings: Settings;
  /** The player has finished or skipped the tutorial, so it no longer starts by itself. */
  tutorialSeen: boolean;
}

/** The game modes that can have a game in progress. Daily arrives in M4.3. */
export type ModeId = 'classic' | 'daily';

/** A game in progress. `state` is plain data (core guarantees it), so it is saved as it is. */
export interface SavedGame {
  /** STATE_VERSION when it was saved. A game from another version is not resumed (see logic/saves.ts). */
  version: number;
  /** The score at the time, for the Continue prompt. */
  score: number;
  state: GameState;
}

const KEY = 'word-drop';
// The game in progress has its own keys: it changes on every landing, and writing it must never touch the best score or settings.
const gameKey = (mode: ModeId): string => `${KEY}-game-${mode}`;

const DEFAULT_SETTINGS: Settings = { muted: false, reducedMotion: false };
const DEFAULTS: StoredData = { bestScore: 0, streak: 0, lastPlayedDate: '', settings: DEFAULT_SETTINGS, tutorialSeen: false };

/** A fresh copy each time, so nobody can change the defaults by changing what they were given. */
const defaults = (): StoredData => ({ ...DEFAULTS, settings: { ...DEFAULT_SETTINGS } });

/** Keeps only the settings that have the right type, so a damaged or older save cannot put a wrong value in. */
function readSettings(raw: unknown): Settings {
  const found = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};
  return {
    muted: typeof found.muted === 'boolean' ? found.muted : DEFAULT_SETTINGS.muted,
    reducedMotion: typeof found.reducedMotion === 'boolean' ? found.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
  };
}

export function load(): StoredData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw) as Partial<StoredData>;
    // Spread over the defaults so a save from an older version still has every field.
    return { ...defaults(), ...parsed, settings: readSettings(parsed.settings), tutorialSeen: parsed.tutorialSeen === true };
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
