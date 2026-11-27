import { describe, expect, it } from 'vitest';
import { BOARD_H, BOARD_W } from '../core/config';
import { BOARD_PX_H, BOARD_PX_W, BUTTON_ROWS, CELL, cellAtPoint, cellCenter, GAME_H, GAME_W, GAP, HEADER_BUTTONS, LAYOUT, PAD_X, rowRects, TOUCH } from './theme';
import type { Rect } from './theme';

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
    const { pauseX, restartX } = HEADER_BUTTONS;
    expect(LAYOUT.headerH).toBeGreaterThanOrEqual(TOUCH);
    expect(restartX).toBeGreaterThanOrEqual(0);
    expect(restartX + TOUCH).toBeLessThanOrEqual(pauseX);
    expect(pauseX + TOUCH).toBeLessThanOrEqual(GAME_W - PAD_X);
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
