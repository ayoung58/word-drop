// All visual tokens: colors, fonts, sizes, radii and layout.
// No other file may hard-code these. Values come from src/ui/NightGrid.dc.html
// (palette B, "Night Grid"). To try another palette, change PALETTE only.
import { BOARD_H, BOARD_W, LOOK_AHEAD } from '../core/config';

/** Logical canvas size. Phaser scales it to fit the phone (mobile first, 360 x 640). */
export const GAME_W = 360;
export const GAME_H = 640;

export const PALETTE = {
  bg: '#0E1320', // page and canvas background
  ink: '#E9EEF8', // text and icons
  tile: '#1D2535', // letter tile and button face
  line: '#2C364B', // tile and button border
  empty: '#151C2B', // empty board cell
  fill: '#04060B', // filler block (a wall)
  ok: '#1C6B58', // letter in a scored (closed) word
  okBorder: '#34E0B4',
  open: '#6B5A1F', // letter in a valid word that is not closed yet
  bad: '#E5484D', // border of a letter in a run of letters that is not a word (it costs points)
  x2: '#213A6E', // double-word square
  x3: '#5A2748', // triple-word square
  accent: '#2EE6D6', // the falling piece and the selected button
  glow: '#134A50', // ring around the falling piece
  shadow: '#0A0F1A', // the 2 px "edge" under tiles and buttons
  hint: '#9AA5B8', // light gray text on an empty button (the reserve)
  ice: '#A9DDF7', // the freeze icon
} as const;

export const FONT = {
  /** Loaded from Google Fonts in index.html. The fallback is used if it cannot load. */
  family: "'Chakra Petch', sans-serif",
  /** Weights the game uses, so Boot can wait for exactly these. */
  weights: [600, 700],
} as const;

/** Point values in small type, in the corner of a tile on the board. */
export const POINTS_SIZE = { tile: 9 } as const;

/** The small pictures of pieces: the side of the block and its two text sizes. */
export const BLOCK = {
  /** On the type and reserve buttons. */
  button: { size: 36, letter: 21, points: 10 },
  /** On the wildcard button, with the charges beside it. */
  power: { size: 28, letter: 17, points: 9 },
  /** In the look-ahead column. */
  ahead: { size: 26, letter: 15, points: 8 },
} as const;
export type BlockSize = (typeof BLOCK)[keyof typeof BLOCK];

/** One corner radius everywhere. */
export const RADIUS = 4;
/** Depth of the "edge" under a tile or button. */
export const EDGE = 2;

// Board geometry: the grid size comes from core, so the two can never disagree.
export const CELL = 32;
export const GAP = 3;
export const BOARD_PX_W = BOARD_W * CELL + (BOARD_W - 1) * GAP;
export const BOARD_PX_H = BOARD_H * CELL + (BOARD_H - 1) * GAP;

/** Left and right margin of the header and the button rows. */
export const PAD_X = 18;
/** Every touch target is at least this tall and wide (project rule: 44 px). */
export const TOUCH = 44;

/** Vertical layout, top to bottom. Each row starts where the previous one ends plus a gap. */
export const LAYOUT = {
  headerY: 20,
  headerH: TOUCH,
  /** The clock has a thin strip of its own between the header and the board, so no message is ever drawn over it. */
  timeY: 68,
  timeH: 20,
  /** The board starts at the left margin: the look-ahead column takes the space to its right. */
  boardX: PAD_X,
  boardY: 99,
  switchY: 466,
  switchH: 52,
  powerY: 524,
  powerH: TOUCH,
  moveY: 574,
  moveH: 48,
  rowGap: 8,
} as const;

/** X of the three header buttons, left to right: Restart, Finish, Pause, with a small gap between them. */
export const HEADER_BUTTONS = {
  pauseX: GAME_W - PAD_X - TOUCH,
  finishX: GAME_W - PAD_X - TOUCH - 6 - TOUCH,
  restartX: GAME_W - PAD_X - (TOUCH + 6) * 2 - TOUCH,
} as const;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** The title at the top of each look-ahead panel. The column is too narrow for the word "consonants". */
export const LOOK_AHEAD_LABEL = { h: 17, size: 9, consonant: 'CONS', vowel: 'VOWEL' } as const;

/** The faint highlight on the first letter of each panel (the one on its button): a ring around the block, and a see-through accent border. */
export const LOOK_AHEAD_NEXT = { ring: 2, borderAlpha: 0.6 } as const;

/**
 * The look-ahead column to the right of the board: one panel with the next consonants, and one below it with the next
 * vowels. Together they are exactly as tall as the board.
 */
export const LOOK_AHEAD_COLUMN = (() => {
  const w = 38;
  const x = GAME_W - PAD_X - w;
  const between = 7;
  const h = (BOARD_PX_H - between) / 2;
  const panel = (y: number): Rect => ({ x, y, w, h });
  return { consonant: panel(LAYOUT.boardY), vowel: panel(LAYOUT.boardY + h + between) } as const;
})();

/** Centre of the i-th block (0 = the soonest, at the top) in a look-ahead panel. */
export function lookAheadCenter(panel: Rect, i: number): { x: number; y: number } {
  // Whole pixels, so the thin borders stay sharp.
  const slot = Math.floor((panel.h - LOOK_AHEAD_LABEL.h) / LOOK_AHEAD);
  return { x: panel.x + panel.w / 2, y: panel.y + LOOK_AHEAD_LABEL.h + slot * i + Math.floor(slot / 2) };
}

/** Evenly spaced rectangles across the content width (between the side margins), for one row of buttons. */
export function rowRects(count: number, y: number, h: number, gap: number): Rect[] {
  const total = GAME_W - PAD_X * 2;
  const w = (total - gap * (count - 1)) / count;
  return Array.from({ length: count }, (_, i) => ({ x: PAD_X + i * (w + gap), y, w, h }));
}

/** The three button rows under the board, in the same order as the screen. */
export const BUTTON_ROWS = {
  switch: rowRects(4, LAYOUT.switchY, LAYOUT.switchH, LAYOUT.rowGap),
  power: rowRects(3, LAYOUT.powerY, LAYOUT.powerH, LAYOUT.rowGap),
  move: rowRects(3, LAYOUT.moveY, LAYOUT.moveH, LAYOUT.rowGap),
} as const;

/** How strongly a screen is dimmed behind a popup (0 to 1). */
export const DIM_ALPHA = 0.72;

/** Opacity of the board and score while the pause menu is open, so the menu is clearly what can be pressed. */
export const FADED_ALPHA = 0.35;

/** How long the falling piece takes to glide one step. Must stay under the fastest HOLD_REPEAT interval (tested). */
export const PIECE_GLIDE_MS = 40;

/** How long a held button waits before it repeats, and how often after that (feel, not rules). */
export const HOLD_REPEAT = {
  left: { delay: 220, interval: 75 },
  down: { delay: 180, interval: 50 },
  right: { delay: 220, interval: 75 },
} as const;

/**
 * The pause menu replaces the three button rows under the board, so the whole board stays visible while the game is paused.
 * Six buttons in three rows of two: Resume/Exit, End game/How to play, Tutorial/Controls.
 */
const PAUSE_MENU_GAP = 8;
export const PAUSE_MENU = (() => {
  const top = LAYOUT.switchY;
  const bottom = LAYOUT.moveY + LAYOUT.moveH;
  const panel: Rect = { x: PAD_X, y: top, w: GAME_W - PAD_X * 2, h: bottom - top };
  const half = (panel.w - PAUSE_MENU_GAP) / 2;
  // Three rows of two touch-sized buttons, vertically centred in the panel.
  const used = TOUCH * 3 + PAUSE_MENU_GAP * 2;
  const y0 = top + (panel.h - used) / 2;
  const rowY = (row: number): number => y0 + row * (TOUCH + PAUSE_MENU_GAP);
  const buttons: (Rect & { labelSize: number })[] = Array.from({ length: 6 }, (_, i) => ({
    x: panel.x + (i % 2) * (half + PAUSE_MENU_GAP),
    y: rowY(Math.floor(i / 2)),
    w: half,
    h: TOUCH,
    labelSize: 13,
  }));
  return { panel, buttons } as const;
})();
/** The main menu: title, best and streak, three wide buttons, and the settings icon in the top right corner. */
export const MENU = (() => {
  const w = GAME_W - PAD_X * 2;
  const h = 56;
  const gap = 12;
  const firstY = 262;
  const button = (i: number): Rect => ({ x: PAD_X, y: firstY + i * (h + gap), w, h });
  // The Continue / New game popup, centred, with a close button in its top right corner.
  const popup: Rect = { x: PAD_X, y: 204, w, h: 262 };
  const inner = popup.w - 32;
  return {
    titleY: 112,
    bestY: 188,
    streakY: 212,
    classic: button(0),
    daily: button(1),
    howTo: button(2),
    settings: { x: GAME_W - PAD_X - TOUCH, y: LAYOUT.headerY, w: TOUCH, h: TOUCH } as Rect,
    popup,
    popupClose: { x: popup.x + popup.w - TOUCH - 4, y: popup.y + 4, w: TOUCH, h: TOUCH } as Rect,
    popupContinue: { x: popup.x + 16, y: popup.y + 108, w: inner, h: 48 } as Rect,
    popupNew: { x: popup.x + 16, y: popup.y + 168, w: inner, h: 48 } as Rect,
  } as const;
})();

/** The How to play screen: title, text, example boards, page dots and the three buttons at the bottom. */
export const HOWTO = {
  titleY: 40,
  textY: 84,
  textW: GAME_W - PAD_X * 2,
  dotsY: 548,
  /** Previous, Close, Next. */
  nav: rowRects(3, 574, 48, 8),
  /** Size of one example cell, and the gap between cells. */
  cell: 26,
  cellGap: 3,
} as const;

/** The settings screen: one button per setting, then How to play, then Tutorial, then Back. */
export const SETTINGS_LAYOUT = {
  titleY: 80,
  buttons: [0, 1, 2, 3].map((i): Rect => ({ x: PAD_X, y: 150 + i * 68, w: GAME_W - PAD_X * 2, h: 56 })),
  back: { x: PAD_X, y: 574, w: GAME_W - PAD_X * 2, h: 48 } as Rect,
} as const;

/**
 * The Controls panel: Sound/Motion/Swipe toggles, then a two-column grid of key-binding rows,
 * then a Save button (only enabled when no binding is missing), then a Back button.
 * Left column: 7 actions (rows 0-6). Right column: 6 actions (rows 0-5).
 */
export const CONTROLS_LAYOUT = (() => {
  const contentW = GAME_W - PAD_X * 2;
  const colGap = 8;
  const colW = (contentW - colGap) / 2;
  const badgeW = 50;
  const badgeH = 32;
  const rowH = TOUCH; // 44 — meets the touch-target rule
  const bindingsStart = 154;
  // The left column has 7 rows; save starts 16 px below the taller column.
  const saveY = bindingsStart + 7 * rowH + 16; // 154 + 308 + 16 = 478

  return {
    titleY: 35,
    /** Three toggle buttons (Sound, Motion, Swipe) across the full content width. */
    toggles: rowRects(3, 72, 44, 8),
    sectionLabelY: 134,
    bindingsStart,
    rowH,
    colW,
    colGap,
    badgeW,
    badgeH,
    /** Left edge of each column. */
    colX: [PAD_X, PAD_X + colW + colGap] as [number, number],
    /** Save key bindings (full width). Disabled while any binding is missing. */
    save: { x: PAD_X, y: saveY, w: contentW, h: 44 } as Rect,
    back: { x: PAD_X, y: 590, w: contentW, h: 44 } as Rect,
  } as const;
})();

/**
 * The tutorial screen. The lesson card sits over the top `coveredRows` rows of the board (lessons keep their action
 * below them), so the lesson text never hides the play. TUTORIAL_SPAWN_ROW in the lesson data is the first row under the card (tested).
 * The card is as wide as the board, so the look-ahead column stays in view, and it starts in the clock's strip: lessons are not timed.
 */
export const TUTORIAL = (() => {
  const coveredRows = 4;
  const bottom = LAYOUT.boardY + coveredRows * CELL + (coveredRows - 1) * GAP;
  const card: Rect = { x: LAYOUT.boardX, y: LAYOUT.timeY, w: BOARD_PX_W, h: bottom - LAYOUT.timeY };
  const pad = 10;
  const button: Rect = { x: card.x + card.w - pad - 124, y: card.y + card.h - TOUCH - 6, w: 124, h: TOUCH };
  return {
    coveredRows,
    card,
    pad,
    titleY: card.y + 17,
    textY: card.y + 34,
    textW: card.w - pad * 2,
    button,
    /** Fixed width and line height of the caption, so the layout does not depend on the font loading. */
    textSize: 13,
    lineSpacing: 3,
  } as const;
})();

/** Centre of a board cell, in canvas pixels. */
export function cellCenter(row: number, col: number): { x: number; y: number } {
  return {
    x: LAYOUT.boardX + col * (CELL + GAP) + CELL / 2,
    y: LAYOUT.boardY + row * (CELL + GAP) + CELL / 2,
  };
}

/**
 * Board cell under a canvas point, or null if the point is outside the board.
 * A point in the gap between two cells goes to the nearer one (each cell's touch area grows by
 * half a gap), so a tap that lands between tiles still picks one for the shovel.
 */
export function cellAtPoint(x: number, y: number): { row: number; col: number } | null {
  const step = CELL + GAP;
  const col = Math.floor((x - LAYOUT.boardX + GAP / 2) / step);
  const row = Math.floor((y - LAYOUT.boardY + GAP / 2) / step);
  if (col < 0 || col >= BOARD_W || row < 0 || row >= BOARD_H) return null;
  return { row, col };
}

/** Converts '#rrggbb' to the number Phaser's fillStyle expects. */
export function hex(color: string): number {
  return parseInt(color.replace('#', ''), 16);
}
