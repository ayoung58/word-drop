import type Phaser from 'phaser';
import type { BlockPicture } from '../logic/labels';
import { EDGE, hex, LOOK_AHEAD_NEXT, PALETTE, RADIUS } from '../../ui/theme';
import type { BlockSize } from '../../ui/theme';
import { makeLabel } from './text';

/** A small picture of a piece, on a button or in the look-ahead column. It looks like the tile it will become. */
export class BlockView {
  readonly root: Phaser.GameObjects.Container;
  private readonly gfx: Phaser.GameObjects.Graphics;
  private readonly letter: Phaser.GameObjects.Text;
  private readonly points: Phaser.GameObjects.Text;
  private readonly size: number;

  constructor(scene: Phaser.Scene, x: number, y: number, o: BlockSize) {
    this.size = o.size;
    this.gfx = scene.add.graphics();
    this.letter = makeLabel(scene, 0, 0, '', { size: o.letter });
    this.points = makeLabel(scene, o.size / 2 - 2, o.size / 2 - 1, '', { size: o.points, weight: 600 }).setOrigin(1, 1).setAlpha(0.75);
    this.root = scene.add.container(x, y, [this.gfx, this.letter, this.points]);
  }

  /** Null draws nothing (an empty reserve). `next` adds the faint highlight of the first look-ahead letter. */
  draw(block: BlockPicture | null, next = false): void {
    this.root.setVisible(block !== null);
    if (!block) return;
    const half = this.size / 2;
    const filler = block.face === 'filler';
    this.gfx.clear();
    if (next) {
      const ring = LOOK_AHEAD_NEXT.ring;
      this.gfx.fillStyle(hex(PALETTE.glow));
      this.gfx.fillRoundedRect(-half - ring, -half - ring, this.size + ring * 2, this.size + ring * 2, RADIUS + ring);
    }
    this.gfx.fillStyle(hex(PALETTE.shadow));
    this.gfx.fillRoundedRect(-half, -half + EDGE, this.size, this.size, RADIUS);
    this.gfx.fillStyle(hex(filler ? PALETTE.fill : PALETTE.tile));
    this.gfx.fillRoundedRect(-half, -half, this.size, this.size, RADIUS);
    if (next) this.gfx.lineStyle(1, hex(PALETTE.accent), LOOK_AHEAD_NEXT.borderAlpha);
    else this.gfx.lineStyle(1, hex(PALETTE.line));
    this.gfx.strokeRoundedRect(-half + 0.5, -half + 0.5, this.size - 1, this.size - 1, RADIUS);
    this.letter.setText(block.letter).setColor(block.face === 'wildcard' ? PALETTE.accent : PALETTE.ink);
    this.points.setText(block.points === null ? '' : String(block.points));
  }
}
