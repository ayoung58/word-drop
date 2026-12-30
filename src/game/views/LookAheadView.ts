import type Phaser from 'phaser';
import { LOOK_AHEAD } from '../../core/config';
import type { GameState, LetterType } from '../../core/types';
import { BLOCK, FADED_ALPHA, hex, LOOK_AHEAD_COLUMN, LOOK_AHEAD_LABEL, lookAheadCenter, PALETTE, RADIUS } from '../../ui/theme';
import { lookAhead } from '../logic/labels';
import { BlockView } from './BlockView';
import { makeLabel } from './text';

const TYPES: readonly LetterType[] = ['consonant', 'vowel'];

/** The column to the right of the board: the next consonants on top, the next vowels below. The first is the letter on its button, faintly lit. */
export class LookAheadView {
  private readonly root: Phaser.GameObjects.Container;
  private readonly blocks: Record<LetterType, BlockView[]> = { vowel: [], consonant: [] };
  private shown = '';

  constructor(scene: Phaser.Scene) {
    const back = scene.add.graphics();
    back.fillStyle(hex(PALETTE.empty));
    back.lineStyle(1, hex(PALETTE.line));
    this.root = scene.add.container(0, 0, [back]);
    for (const type of TYPES) {
      const panel = LOOK_AHEAD_COLUMN[type];
      back.fillRoundedRect(panel.x, panel.y, panel.w, panel.h, RADIUS);
      back.strokeRoundedRect(panel.x + 0.5, panel.y + 0.5, panel.w - 1, panel.h - 1, RADIUS);
      const labelY = panel.y + LOOK_AHEAD_LABEL.h / 2;
      this.root.add(makeLabel(scene, panel.x + panel.w / 2, labelY, LOOK_AHEAD_LABEL[type], { size: LOOK_AHEAD_LABEL.size, color: PALETTE.hint }));
      for (let i = 0; i < LOOK_AHEAD; i++) {
        const { x, y } = lookAheadCenter(panel, i);
        const block = new BlockView(scene, x, y, BLOCK.ahead);
        this.blocks[type].push(block);
        this.root.add(block.root);
      }
    }
  }

  render(state: GameState): void {
    const ahead = lookAhead(state);
    // The board redraws on every step of the piece, but these letters only change when one is used.
    const key = JSON.stringify(ahead);
    if (key === this.shown) return;
    this.shown = key;
    for (const type of TYPES) this.blocks[type].forEach((block, i) => block.draw(ahead[type][i] ?? null, i === 0));
  }

  /** Dimmed together with the board while the pause menu is open. */
  setFaded(faded: boolean): void {
    this.root.setAlpha(faded ? FADED_ALPHA : 1);
  }
}
