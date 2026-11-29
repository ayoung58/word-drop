import type Phaser from 'phaser';
import { cellCenter, CELL, hex, PALETTE } from '../../ui/theme';

/** How far outside the tile the ring sits, and how thick it is. */
const OUTSET = 3;
const THICKNESS = 3;

/** An accent ring around the board cells a tutorial step points at. It pulses, or just sits there with reduced motion. */
export class FocusRing {
  private readonly g: Phaser.GameObjects.Graphics;
  private pulse: Phaser.Tweens.Tween | null = null;
  private readonly scene: Phaser.Scene;

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    this.g = scene.add.graphics();
  }

  setReducedMotion(reduced: boolean): void {
    this.pulse?.stop();
    this.pulse = null;
    this.g.setAlpha(1);
    if (reduced) return;
    this.pulse = this.scene.tweens.add({ targets: this.g, alpha: 0.35, duration: 650, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  render(cells: readonly { row: number; col: number }[]): void {
    this.g.clear();
    this.g.lineStyle(THICKNESS, hex(PALETTE.accent));
    const side = CELL + OUTSET * 2;
    for (const { row, col } of cells) {
      const { x, y } = cellCenter(row, col);
      this.g.strokeRoundedRect(x - side / 2, y - side / 2, side, side, 6);
    }
  }
}
