import Phaser from 'phaser';
import { GAME_H, GAME_W, PALETTE, TOUCH } from '../../ui/theme';
import { gameOverModel } from '../logic/gameOver';
import type { GameOverData } from '../logic/gameOver';
import { Button } from '../views/Buttons';
import { makeLabel } from '../views/text';

/** Final score, playing time, best score, (Daily: tries, streak and Share), a button to play again and a button back to the menu. */
export class GameOver extends Phaser.Scene {
  constructor() {
    super('GameOver');
  }

  create(data: Partial<GameOverData>): void {
    const result: GameOverData = { mode: 'classic', score: 0, best: 0, timeMs: 0, bestTimeMs: null, newBest: false, daily: null, ...data };
    const { score, mode, newBest } = result;
    const model = gameOverModel(result);
    const cx = GAME_W / 2;
    // The Daily screen has extra lines and a Share button, so everything starts higher to keep the buttons on screen.
    const top = model.shareText ? 110 : GAME_H / 2 - 150;

    makeLabel(this, cx, top, 'GAME OVER', { size: 34 });
    makeLabel(this, cx, top + 70, 'SCORE', { size: 12, weight: 600 }).setAlpha(0.8);
    makeLabel(this, cx, top + 118, String(score), { size: 64 });
    makeLabel(this, cx, top + 168, model.timeLine, { size: 16, weight: 600 });
    makeLabel(this, cx, top + 194, model.bestLine, { size: 14, weight: 600, color: newBest ? PALETTE.accent : PALETTE.ink }).setAlpha(newBest ? 1 : 0.8);
    model.extraLines.forEach((line, i) => makeLabel(this, cx, top + 218 + i * 22, line, { size: 13, weight: 600 }).setAlpha(0.8));

    const w = 220;
    const h = TOUCH + 8;
    const gap = 12;
    let y = top + 230 + (model.extraLines.length > 0 ? 36 : 0);
    // The data is passed on purpose: starting a scene without it would reuse whatever the last start sent.
    const again = (): void => {
      this.scene.start('Play', { mode });
    };

    if (model.shareText) {
      const text = model.shareText;
      const share = new Button(this, { x: cx - w / 2, y, w, h, labelSize: 18, onPress: () => void this.share(text, share) });
      share.update({ top: 'Share' });
      y += h + gap;
    }
    new Button(this, { x: cx - w / 2, y, w, h, labelSize: 18, onPress: again }).update({ top: model.againLabel, on: true });
    y += h + gap;
    new Button(this, { x: cx - w / 2, y, w, h, labelSize: 18, onPress: () => this.scene.start('Menu') }).update({ top: 'Menu' });

    // Wait a moment before listening, so a key still held down from the game (Space, Down)
    // cannot skip this screen through key-repeat.
    this.time.delayedCall(800, () => {
      this.input.keyboard?.once('keydown-SPACE', again);
      this.input.keyboard?.once('keydown-ENTER', again);
      this.input.keyboard?.once('keydown-ESC', () => this.scene.start('Menu'));
    });
  }

  /** Opens the phone's share sheet where there is one, otherwise copies the text. The button says what happened. */
  private async share(text: string, button: Button): Promise<void> {
    try {
      if (typeof navigator.share === 'function') {
        await navigator.share({ text });
        return;
      }
      await navigator.clipboard.writeText(text);
      this.flash(button, 'Copied!');
    } catch (error) {
      // Closing the share sheet is not a failure.
      if (error instanceof DOMException && error.name === 'AbortError') return;
      this.flash(button, 'Could not copy');
    }
  }

  /** Shows a short message on the button, then puts "Share" back. */
  private flash(button: Button, message: string): void {
    button.update({ top: message });
    this.time.delayedCall(1500, () => button.update({ top: 'Share' }));
  }
}
