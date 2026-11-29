import { describe, expect, it } from 'vitest';
import { BOARD_H, BOARD_W } from '../core/config';
import { BOARD_PX_H, BOARD_PX_W, BUTTON_ROWS, CELL, cellAtPoint, cellCenter, FADED_ALPHA, GAME_H, GAME_W, GAP, HEADER_BUTTONS, HOLD_REPEAT, HOWTO, LAYOUT, MENU, PAD_X, PAUSE_MENU, PIECE_GLIDE_MS, rowRects, SETTINGS_LAYOUT, TOUCH, TUTORIAL } from './theme';
import type { Rect } from './theme';

describe('motion timings', () => {
  // Found in M4.1: the glide (60 ms) was longer than the soft-drop repeat (50 ms), so while Down was held the
  // piece never caught up with its cell and looked slower than with Reduced motion (which has no glide).
  it('the piece glide always finishes before the fastest button repeat fires again', () => {
    const fastest = Math.min(...Object.values(HOLD_REPEAT).map((r) => r.interval));
    expect(PIECE_GLIDE_MS).toBeLessThan(fastest);
  });

  it('a faded screen is dimmer than normal but still readable', () => {
    expect(FADED_ALPHA).toBeGreaterThan(0.2);
    expect(FADED_ALPHA).toBeLessThan(0.6);
  });
});

const cells = Array.from({ length: BOARD_H * BOARD_W }, (_, i) => ({ row: Math.floor(i / BOARD_W), col: i % BOARD_W }));

describe('cellAtPoint and cellCenter', () => {
  it('give back the same cell for the centre of every cell', () => {
    for (const { row, col } of cells) {
      const { x, y } = cellCenter(row, col);
      expect(cellAtPoint(x, y)).toEqual({ row, col });
    }
  });

  it('find a cell from any point inside the tile, including its corners', () => {
    for (const { row, col } of cells) {
      const { x, y } = cellCenter(row, col);
      const d = CELL / 2 - 0.5;
      for (const [dx, dy] of [[-d, -d], [d, -d], [-d, d], [d, d]] as const) expect(cellAtPoint(x + dx, y + dy)).toEqual({ row, col });
    }
  });

  it('send a tap in the gap between two tiles to the nearer one', () => {
    const a = cellCenter(4, 3);
    const gapX = a.x + CELL / 2 + GAP / 4; // in the gap, nearer to column 3
    expect(cellAtPoint(gapX, a.y)).toEqual({ row: 4, col: 3 });
    expect(cellAtPoint(a.x + CELL / 2 + (GAP * 3) / 4, a.y)).toEqual({ row: 4, col: 4 });
    const gapY = a.y + CELL / 2 + GAP / 4;
    expect(cellAtPoint(a.x, gapY)).toEqual({ row: 4, col: 3 });
    expect(cellAtPoint(a.x, a.y + CELL / 2 + (GAP * 3) / 4)).toEqual({ row: 5, col: 3 });
  });

  it('return null outside the board', () => {
    const first = cellCenter(0, 0);
    const last = cellCenter(BOARD_H - 1, BOARD_W - 1);
    const out = GAP / 2 + CELL / 2 + 1; // just past the edge of the outermost tiles' touch area
    expect(cellAtPoint(first.x - out, first.y)).toBeNull();
    expect(cellAtPoint(first.x, first.y - out)).toBeNull();
    expect(cellAtPoint(last.x + out, last.y)).toBeNull();
    expect(cellAtPoint(last.x, last.y + out)).toBeNull();
    expect(cellAtPoint(-10, -10)).toBeNull();
    expect(cellAtPoint(GAME_W + 10, GAME_H + 10)).toBeNull();
    expect(cellAtPoint(0, 0)).toBeNull();
  });

  it('return null over the buttons below the board', () => {
    expect(cellAtPoint(GAME_W / 2, LAYOUT.switchY + 10)).toBeNull();
    expect(cellAtPoint(GAME_W / 2, LAYOUT.moveY + 10)).toBeNull();
  });
});

describe('layout', () => {
  const rows: [string, Rect[]][] = [
    ['switch row', BUTTON_ROWS.switch],
    ['powerup row', BUTTON_ROWS.power],
    ['move row', BUTTON_ROWS.move],
  ];

  it('has the right number of buttons in each row', () => {
    expect(BUTTON_ROWS.switch).toHaveLength(3);
    expect(BUTTON_ROWS.power).toHaveLength(4);
    expect(BUTTON_ROWS.move).toHaveLength(3);
  });

  it.each(rows)('makes every button in the %s at least 44 px wide and tall', (_name, rects) => {
    for (const r of rects) {
      expect(r.w).toBeGreaterThanOrEqual(TOUCH);
      expect(r.h).toBeGreaterThanOrEqual(TOUCH);
    }
  });

  it.each(rows)('keeps the %s inside the side margins, with no overlap between its buttons', (_name, rects) => {
    expect(rects[0]?.x).toBe(PAD_X);
    const last = rects[rects.length - 1];
    expect((last?.x ?? 0) + (last?.w ?? 0)).toBeCloseTo(GAME_W - PAD_X);
    for (let i = 1; i < rects.length; i++) {
      const prev = rects[i - 1];
      expect(rects[i]?.x ?? 0).toBeGreaterThan((prev?.x ?? 0) + (prev?.w ?? 0));
    }
  });

  it('spreads rowRects evenly', () => {
    const r = rowRects(2, 100, 50, 10);
    expect(r).toEqual([
      { x: PAD_X, y: 100, w: (GAME_W - PAD_X * 2 - 10) / 2, h: 50 },
      { x: PAD_X + (GAME_W - PAD_X * 2 - 10) / 2 + 10, y: 100, w: (GAME_W - PAD_X * 2 - 10) / 2, h: 50 },
    ]);
  });

  it('makes the header buttons touch-sized and keeps them on screen without overlap', () => {
    const { pauseX, finishX, restartX } = HEADER_BUTTONS;
    expect(LAYOUT.headerH).toBeGreaterThanOrEqual(TOUCH);
    expect(restartX).toBeGreaterThanOrEqual(0);
    expect(restartX + TOUCH).toBeLessThanOrEqual(finishX);
    expect(finishX + TOUCH).toBeLessThanOrEqual(pauseX);
    expect(pauseX + TOUCH).toBeLessThanOrEqual(GAME_W - PAD_X);
  });

  it('puts Finish between Restart and Pause, with the same small gap each time', () => {
    const { pauseX, finishX, restartX } = HEADER_BUTTONS;
    expect(restartX).toBeLessThan(finishX);
    expect(finishX).toBeLessThan(pauseX);
    expect(finishX - (restartX + TOUCH)).toBe(pauseX - (finishX + TOUCH));
  });

  it('leaves room in the header for the score and the shovel total (the status message is drawn over the shovel total while it shows)', () => {
    // The shovel column starts at PAD_X + 90 (see HUD.ts) and "(-10)" is about 55 px wide.
    expect(HEADER_BUTTONS.restartX).toBeGreaterThanOrEqual(PAD_X + 90 + 60);
  });

  it('sizes the board from the core grid and centres it', () => {
    expect(BOARD_PX_W).toBe(BOARD_W * CELL + (BOARD_W - 1) * GAP);
    expect(BOARD_PX_H).toBe(BOARD_H * CELL + (BOARD_H - 1) * GAP);
    expect(Math.abs(LAYOUT.boardX - (GAME_W - BOARD_PX_W - LAYOUT.boardX))).toBeLessThanOrEqual(1);
  });

  it('stacks header, board and the three button rows inside 640 px without overlap', () => {
    const blocks = [
      { name: 'header', top: LAYOUT.headerY, bottom: LAYOUT.headerY + LAYOUT.headerH },
      { name: 'board', top: LAYOUT.boardY, bottom: LAYOUT.boardY + BOARD_PX_H },
      { name: 'switch', top: LAYOUT.switchY, bottom: LAYOUT.switchY + LAYOUT.switchH },
      { name: 'power', top: LAYOUT.powerY, bottom: LAYOUT.powerY + LAYOUT.powerH },
      { name: 'move', top: LAYOUT.moveY, bottom: LAYOUT.moveY + LAYOUT.moveH },
    ];
    expect(blocks[0]?.top).toBeGreaterThanOrEqual(0);
    for (let i = 1; i < blocks.length; i++) {
      const prev = blocks[i - 1];
      const block = blocks[i];
      expect(block?.top ?? 0, `${block?.name} starts below ${prev?.name}`).toBeGreaterThan(prev?.bottom ?? 0);
    }
    expect(blocks[blocks.length - 1]?.bottom).toBeLessThanOrEqual(GAME_H);
  });
});

const inside = (inner: Rect, outer: Rect): boolean => inner.x >= outer.x && inner.y >= outer.y && inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h;
const overlap = (a: Rect, b: Rect): boolean => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const onScreen = (r: Rect): boolean => r.x >= 0 && r.y >= 0 && r.x + r.w <= GAME_W && r.y + r.h <= GAME_H;

function expectTouchable(rects: Rect[]): void {
  for (const r of rects) {
    expect(r.w).toBeGreaterThanOrEqual(TOUCH);
    expect(r.h).toBeGreaterThanOrEqual(TOUCH);
    expect(onScreen(r)).toBe(true);
  }
}

function expectNoOverlap(rects: Rect[]): void {
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) expect(overlap(rects[i] as Rect, rects[j] as Rect), 'rect ' + i + ' and rect ' + j).toBe(false);
}

describe('the pause menu layout', () => {
  it('has seven touch-sized buttons that do not overlap and sit inside the panel', () => {
    expect(PAUSE_MENU.buttons).toHaveLength(7);
    expectTouchable([...PAUSE_MENU.buttons]);
    expectNoOverlap([...PAUSE_MENU.buttons]);
    for (const b of PAUSE_MENU.buttons) expect(inside(b, PAUSE_MENU.panel)).toBe(true);
  });

  it('covers the button rows and nothing above them, so the whole board stays visible', () => {
    expect(PAUSE_MENU.panel.y).toBeGreaterThan(LAYOUT.boardY + BOARD_PX_H);
    expect(PAUSE_MENU.panel.y).toBeLessThanOrEqual(LAYOUT.switchY);
    expect(PAUSE_MENU.panel.y + PAUSE_MENU.panel.h).toBeGreaterThanOrEqual(LAYOUT.moveY + LAYOUT.moveH);
    expect(onScreen(PAUSE_MENU.panel)).toBe(true);
  });

  it('keeps the buttons inside the side margins', () => {
    const xs = PAUSE_MENU.buttons.map((b) => b.x);
    expect(Math.min(...xs)).toBe(PAD_X);
    const right = Math.max(...PAUSE_MENU.buttons.map((b) => b.x + b.w));
    expect(right).toBeCloseTo(GAME_W - PAD_X);
  });
});

describe('the main menu layout', () => {
  const buttons = (): Rect[] => [MENU.classic, MENU.daily, MENU.howTo, MENU.settings];

  it('has touch-sized buttons that fit on a 360 x 640 screen and do not overlap', () => {
    expectTouchable(buttons());
    expectNoOverlap(buttons());
  });

  it('stacks the title, best score, streak and buttons from top to bottom', () => {
    expect(MENU.titleY).toBeLessThan(MENU.bestY);
    expect(MENU.bestY).toBeLessThan(MENU.streakY);
    expect(MENU.streakY).toBeLessThan(MENU.classic.y);
    expect(MENU.classic.y + MENU.classic.h).toBeLessThan(MENU.daily.y);
    expect(MENU.daily.y + MENU.daily.h).toBeLessThan(MENU.howTo.y);
  });

  it('keeps the settings icon in the top right corner, clear of the title', () => {
    expect(MENU.settings.x + MENU.settings.w).toBe(GAME_W - PAD_X);
    expect(MENU.settings.y + MENU.settings.h).toBeLessThan(MENU.titleY - 20);
  });

  it('has a Continue / New game popup whose buttons and close button fit inside it and do not overlap', () => {
    const parts = [MENU.popupContinue, MENU.popupNew, MENU.popupClose];
    expectTouchable(parts);
    expectNoOverlap(parts);
    for (const p of parts) expect(inside(p, MENU.popup)).toBe(true);
    expect(onScreen(MENU.popup)).toBe(true);
  });
});

describe('the How to play and settings layouts', () => {
  it('has three touch-sized navigation buttons that fit inside the margins', () => {
    expect(HOWTO.nav).toHaveLength(3);
    expectTouchable([...HOWTO.nav]);
    expectNoOverlap([...HOWTO.nav]);
  });

  it('has page dots above the navigation buttons and text below the title', () => {
    expect(HOWTO.titleY).toBeLessThan(HOWTO.textY);
    expect(HOWTO.dotsY).toBeLessThan(HOWTO.nav[0]?.y ?? 0);
  });

  it('has touch-sized settings buttons that do not overlap', () => {
    const all = [...SETTINGS_LAYOUT.buttons, SETTINGS_LAYOUT.back];
    expectTouchable(all);
    expectNoOverlap(all);
  });
});

describe('the tutorial layout', () => {
  it('puts the lesson card exactly over the top rows of the board, and no further', () => {
    const rowsBottom = LAYOUT.boardY + TUTORIAL.coveredRows * (CELL + GAP) - GAP;
    expect(TUTORIAL.card.y).toBe(LAYOUT.boardY);
    expect(TUTORIAL.card.y + TUTORIAL.card.h).toBe(rowsBottom);
    // The first row under the card is where pieces start, and it is fully visible.
    expect(cellCenter(TUTORIAL.coveredRows, 0).y - CELL / 2).toBeGreaterThan(rowsBottom);
    expect(onScreen(TUTORIAL.card)).toBe(true);
  });

  it('keeps the Next button touch-sized and inside the card', () => {
    expectTouchable([TUTORIAL.button]);
    expect(inside(TUTORIAL.button, TUTORIAL.card)).toBe(true);
  });

  it('leaves a text area wide enough for the longest caption', () => {
    expect(TUTORIAL.textW).toBeGreaterThan(280);
    expect(TUTORIAL.textY).toBeGreaterThan(TUTORIAL.titleY);
  });
});