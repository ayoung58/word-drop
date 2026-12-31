import type Phaser from 'phaser';
import { BOARD_H, BOARD_W } from '../../core/config';
import type { BadRun, GameState, WordHit } from '../../core/types';
import { BOARD_PX_H, BOARD_PX_W, cellAtPoint, cellCenter, FADED_ALPHA, LAYOUT, PIECE_GLIDE_MS } from '../../ui/theme';
import type { Command } from '../logic/controls';
import { badCells, markWords, pieceFace } from '../logic/labels';
import { SwipeTracker } from '../logic/swipe';
import { TileView } from './TileView';
import type { TileLook } from './TileView';

/** Draws the grid and the falling piece from a GameState, and plays the tile animations. */
export class BoardView {
  private readonly tiles: TileView[][] = [];
  private readonly piece: TileView;
  private pieceTween: Phaser.Tweens.Tween | null = null;
  private lastPiece: { row: number; col: number } | null = null;
  private readonly scene: Phaser.Scene;
  /** The Motion setting: no squash, pulse or glide. The board is still drawn, it just does not move. */
  private reduced = false;
  /** Whether board swipe gestures are active (the player can toggle this in Controls). */
  private swipeActive = true;
  private readonly swipe = new SwipeTracker();
  private readonly onSwipe: (command: Command) => void;
  /** The finger that started the swipe, so a second finger on a button cannot steer it. */
  private swipePointer = -1;
  /** The shovel is waiting for a tile, as of the last render. */
  private targeting = false;

  /** `onSwipe` gets the same command as the matching button. */
  constructor(scene: Phaser.Scene, onCellTap: (row: number, col: number) => void, onSwipe: (command: Command) => void) {
    this.onSwipe = onSwipe;
    this.scene = scene;
    for (let r = 0; r < BOARD_H; r++) {
      const line: TileView[] = [];
      for (let c = 0; c < BOARD_W; c++) {
        const { x, y } = cellCenter(r, c);
        line.push(new TileView(scene, x, y));
      }
      this.tiles.push(line);
    }
    // Created after the cells so the piece is drawn on top of them.
    this.piece = new TileView(scene, 0, 0);
    this.piece.root.setVisible(false);

    // One touch zone over the whole board: a tap picks a tile for the shovel, and a swipe that starts here moves the piece.
    scene.add
      .zone(LAYOUT.boardX + BOARD_PX_W / 2, LAYOUT.boardY + BOARD_PX_H / 2, BOARD_PX_W, BOARD_PX_H)
      .setInteractive()
      .on('pointerdown', (pointer: Phaser.Input.Pointer) => {
        // Asked before the tap is handled, because the tap puts the shovel away: digging must not also move the piece.
        if (!this.targeting && this.swipeActive) {
          this.swipe.begin(pointer.x, pointer.y);
          this.swipePointer = pointer.id;
        }
        const hit = cellAtPoint(pointer.x, pointer.y);
        if (hit) onCellTap(hit.row, hit.col);
      });
    // Listened to on the whole screen, so a swipe still counts when the finger runs off the board.
    scene.input.on('pointermove', (pointer: Phaser.Input.Pointer) => this.trackSwipe(pointer));
    for (const event of ['pointerup', 'pointerupoutside']) {
      scene.input.on(event, (pointer: Phaser.Input.Pointer) => {
        // A very quick flick can end before a single move is reported, so the end point counts too.
        this.trackSwipe(pointer);
        if (pointer.id === this.swipePointer) this.swipe.end();
      });
    }
  }

  private trackSwipe(pointer: Phaser.Input.Pointer): void {
    if (pointer.id !== this.swipePointer) return;
    const command = this.swipe.move(pointer.x, pointer.y);
    if (command) this.onSwipe(command);
  }

  /**
   * Draws the state. `words` colors the letters: green for scored words, yellow for valid words
   * that are not closed yet. `badRuns` gives the letters that cost points a red border.
   * `targeting` outlines every tile while the shovel is armed.
   */
  render(state: GameState, words: readonly WordHit[], badRuns: readonly BadRun[], targeting: boolean): void {
    this.targeting = targeting;
    const marks = markWords(words);
    const bad = badCells(badRuns);
    for (let r = 0; r < BOARD_H; r++) {
      for (let c = 0; c < BOARD_W; c++) {
        const cell = state.grid[r]?.[c] ?? null;
        let look: TileLook;
        if (cell === null) look = { kind: 'empty', premium: state.premium[r]?.[c] ?? 0 };
        else if (cell.kind === 'filler') look = { kind: 'filler', target: targeting };
        else look = { kind: 'letter', letter: cell.letter, word: marks.get(`${r},${c}`) ?? 'none', premium: state.premium[r]?.[c] ?? 0, bad: bad.has(`${r},${c}`), target: targeting };
        this.tiles[r]?.[c]?.setLook(look);
      }
    }
    this.renderPiece(state);
  }

  setReducedMotion(reduced: boolean): void {
    this.reduced = reduced;
  }

  setSwipeEnabled(enabled: boolean): void {
    this.swipeActive = enabled;
    if (!enabled) this.swipe.end();
  }

  /** Fades the whole board (cells and falling piece), used while the pause menu is open. */
  setFaded(faded: boolean): void {
    const alpha = faded ? FADED_ALPHA : 1;
    for (const line of this.tiles) for (const tile of line) tile.root.setAlpha(alpha);
    this.piece.root.setAlpha(alpha);
  }

  /** A filler appears in a cell when the game is finished early: a quick, small pop. */
  filled(row: number, col: number): void {
    const tile = this.tiles[row]?.[col];
    if (tile) this.bump(tile, 1.1, 1.1, 50, 0);
  }

  /** The tile at the landing cell squashes, like a soft thud. */
  landed(row: number, col: number): void {
    const tile = this.tiles[row]?.[col];
    if (tile) this.bump(tile, 1.14, 0.78, 70, 0);
  }

  /** Letters of a scored word pulse one after another. `strength` is 1 for a normal word and up to 2 for a long one. */
  wordScored(cells: readonly [number, number][], strength: number): void {
    const size = 1 + 0.1 * strength;
    cells.forEach(([r, c], i) => {
      const tile = this.tiles[r]?.[c];
      if (tile) this.bump(tile, size, size, 110, i * 45);
    });
  }

  /** The tiles above a removed tile drop one cell, so they squash a little. */
  shoveled(row: number, col: number): void {
    for (let r = 0; r <= row; r++) {
      const tile = this.tiles[r]?.[col];
      if (tile) this.bump(tile, 0.85, 1.1, 90, (row - r) * 25);
    }
  }

  private renderPiece(state: GameState): void {
    const p = state.piece;
    if (!p) {
      this.piece.root.setVisible(false);
      this.lastPiece = null;
      return;
    }
    this.piece.setLook({ kind: 'piece', face: pieceFace(p.kind, p.letter), letter: p.letter ?? '' });
    const { x, y } = cellCenter(p.row, p.col);
    const root = this.piece.root;
    // Glide when the piece moves one step down or sideways; snap when it spawns or restarts at the top.
    const last = this.lastPiece;
    const oneStep = !this.reduced && root.visible && last !== null && p.row - last.row >= 0 && p.row - last.row <= 1 && Math.abs(p.col - last.col) <= 1;
    this.pieceTween?.stop();
    this.pieceTween = null;
    root.setVisible(true);
    if (oneStep) this.pieceTween = this.scene.tweens.add({ targets: root, x, y, duration: PIECE_GLIDE_MS, ease: 'Linear' });
    else root.setPosition(x, y);
    this.lastPiece = { row: p.row, col: p.col };
  }

  /** Scales a tile to (sx, sy) and back, from its resting size. */
  private bump(tile: TileView, sx: number, sy: number, duration: number, delay: number): void {
    this.scene.tweens.killTweensOf(tile.root);
    tile.root.setScale(1);
    if (this.reduced) return;
    this.scene.tweens.add({ targets: tile.root, scaleX: sx, scaleY: sy, duration, delay, yoyo: true, ease: 'Quad.easeOut' });
  }
}