// Turns a finger (or mouse) movement into the same command as a button, so a swipe can never do anything a button
// cannot. No Phaser: the board view feeds in the points and passes on what comes back.
import { BUTTON_COMMANDS } from './controls';
import type { Command } from './controls';

/**
 * How far the pointer must travel before it counts as a swipe, in canvas pixels. A little under one cell: far enough
 * that a tap with a shaky thumb is not a swipe, near enough that the piece answers while the finger is still moving.
 */
export const SWIPE_DISTANCE = 24;

/** Follows one touch at a time. One swipe is one cell, however long it is: lift the finger to swipe again. */
export class SwipeTracker {
  private start: { x: number; y: number } | null = null;

  /** A finger went down where a swipe may begin. */
  begin(x: number, y: number): void {
    this.start = { x, y };
  }

  /** The finger moved. Returns the command on the move that completes a swipe, and null on every other one. */
  move(x: number, y: number): Command | null {
    if (!this.start) return null;
    const dx = x - this.start.x;
    const dy = y - this.start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < SWIPE_DISTANCE) return null;
    this.start = null;
    // The longer direction wins, so a slightly slanted swipe does what the player meant.
    if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? BUTTON_COMMANDS.right : BUTTON_COMMANDS.left;
    // Pieces never go up, so a swipe up is simply used up.
    return dy > 0 ? BUTTON_COMMANDS.down : null;
  }

  /** The finger was lifted, or the touch was cancelled. */
  end(): void {
    this.start = null;
  }
}
