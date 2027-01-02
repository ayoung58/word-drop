// Key bindings: which keyboard key fires each bindable action.
// No Phaser here — pure data, so the Controls scene and Play.ts can both use it without coupling.

/** All game actions that can have a keyboard key assigned to them. */
export type BindableAction =
  | 'left'
  | 'right'
  | 'down'
  | 'vowel'
  | 'consonant'
  | 'filler'
  | 'pause'
  | 'reserve'
  | 'wildcard'
  | 'freeze'
  | 'shovel'
  | 'restart'
  | 'finish';

export type KeyBindings = Record<BindableAction, string>;

/** Default bindings shipped with the game. */
export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  left: 'LEFT',
  right: 'RIGHT',
  down: 'DOWN',
  vowel: 'Q',
  consonant: 'W',
  filler: 'E',
  pause: 'P',
  reserve: 'S',
  wildcard: 'ONE',
  freeze: 'TWO',
  shovel: 'THREE',
  restart: 'R',
  finish: 'F',
};

/**
 * All bindable actions in display order.
 * The first seven go in the left column of the Controls panel; the last six go in the right column.
 */
export const BINDABLE_ACTIONS: readonly BindableAction[] = [
  'left', 'right', 'down', 'vowel', 'consonant', 'filler', 'pause',
  'reserve', 'wildcard', 'freeze', 'shovel', 'restart', 'finish',
];

/** Number of actions in the left column of the Controls panel. */
export const LEFT_COL_COUNT = 7;

/** Human-readable label for each action, shown in the Controls panel. */
export const ACTION_LABELS: Record<BindableAction, string> = {
  left: 'Move Left',
  right: 'Move Right',
  down: 'Drop',
  vowel: 'Vowel',
  consonant: 'Consonant',
  filler: 'Filler',
  pause: 'Pause',
  reserve: 'Reserve',
  wildcard: 'Wildcard',
  freeze: 'Freeze',
  shovel: 'Shovel',
  restart: 'Restart',
  finish: 'Finish',
};

/** Short string shown on the key badge in the Controls panel, e.g. 'LEFT' → '←', 'ONE' → '1'. */
export function keyDisplay(phaserKey: string): string {
  const MAP: Record<string, string> = {
    LEFT: '←', RIGHT: '→', UP: '↑', DOWN: '↓',
    SPACE: 'SPC', ENTER: 'ENT', BACKSPACE: 'BSP', TAB: 'TAB',
    ZERO: '0', ONE: '1', TWO: '2', THREE: '3', FOUR: '4',
    FIVE: '5', SIX: '6', SEVEN: '7', EIGHT: '8', NINE: '9',
  };
  return MAP[phaserKey] ?? phaserKey;
}

/**
 * Keys that can never be re-assigned because the Controls scene uses them for its own navigation.
 * ESC cancels key listening and goes Back, so it must stay fixed.
 * P is now a user-configurable pause binding and is NOT reserved.
 */
export const RESERVED_KEYS = new Set(['ESC']);

/**
 * Assigns `newKey` to `action`, displacing any other action that already held that key.
 * The displaced action's key is set to '' (shown as MISSING in the Controls panel).
 * Returns a new object; the original is unchanged.
 */
export function assignKey(bindings: KeyBindings, action: BindableAction, newKey: string): KeyBindings {
  const next = { ...bindings };
  for (const a of BINDABLE_ACTIONS) {
    if (a !== action && next[a] === newKey) next[a] = '';
  }
  next[action] = newKey;
  return next;
}

/** Returns the set of actions that have an empty key (must all be fixed before the player can save). */
export function missingActions(bindings: KeyBindings): Set<BindableAction> {
  const missing = new Set<BindableAction>();
  for (const a of BINDABLE_ACTIONS) {
    if (!bindings[a]) missing.add(a);
  }
  return missing;
}

/**
 * Converts a DOM `KeyboardEvent.code` (e.g. 'KeyA', 'ArrowLeft', 'Digit1') to the matching
 * Phaser key name used in `kb.on('keydown-X', ...)`. Returns null for modifier keys and unknown codes.
 */
export function codeToKey(code: string): string | null {
  if (code.startsWith('Key') && code.length === 4) return code.slice(3); // 'KeyA' → 'A'
  if (code.startsWith('Digit')) {
    const idx = parseInt(code.slice(5));
    return ['ZERO', 'ONE', 'TWO', 'THREE', 'FOUR', 'FIVE', 'SIX', 'SEVEN', 'EIGHT', 'NINE'][idx] ?? null;
  }
  if (/^F\d{1,2}$/.test(code)) return code; // F1–F12
  const MAP: Record<string, string> = {
    ArrowLeft: 'LEFT', ArrowRight: 'RIGHT', ArrowUp: 'UP', ArrowDown: 'DOWN',
    Space: 'SPACE', Enter: 'ENTER', Backspace: 'BACKSPACE', Tab: 'TAB',
    Escape: 'ESC',
  };
  return MAP[code] ?? null;
}

/**
 * Reads a KeyBindings object from raw storage data.
 * Any missing or invalid fields fall back to the default value for that action.
 */
export function readKeyBindings(raw: unknown): KeyBindings {
  const result: KeyBindings = { ...DEFAULT_KEY_BINDINGS };
  if (typeof raw !== 'object' || raw === null) return result;
  const r = raw as Record<string, unknown>;
  for (const a of BINDABLE_ACTIONS) {
    const v = r[a];
    if (typeof v === 'string' && v.length > 0) result[a] = v;
  }
  return result;
}
