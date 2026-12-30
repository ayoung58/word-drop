import type Phaser from 'phaser';
import { FADED_ALPHA, HEADER_BUTTONS, hex, LAYOUT, PAD_X, PALETTE, TOUCH } from '../../ui/theme';
import { FINISH_COMMAND, PAUSE_COMMAND, RESTART_COMMAND } from '../logic/controls';
import type { Command } from '../logic/controls';
import type { HudModel } from '../logic/session';
import { Button } from './Buttons';
import { makeLabel } from './text';

/**
 * X-position of the shovel column. It sits to the right of the score number.
 * The score uses size-32 text; two digits are roughly 36 px, three about 54 px.
 * 90 px from PAD_X leaves room for scores up to ±999 before the columns overlap.
 * If scores regularly exceed that, bump this constant.
 */
const SHOVEL_COL_X = PAD_X + 90;
/** Opacity of the small "SCORE" and "Shovel:" captions. */
const LABEL_ALPHA = 0.8;
/** Left edge of the status message's backing. It covers the shovel total while a message shows, so the two never print over each other. */
const STATUS_X = PAD_X + 74;

/** The header: live score, a short status message, and the restart, finish and pause buttons. The clock is in its own strip below. */
export class Hud {
  private readonly scoreText: Phaser.GameObjects.Text;
  private readonly statusText: Phaser.GameObjects.Text;
  private readonly statusBack: Phaser.GameObjects.Graphics;
  /** "Shovel:" label, hidden until the shovel is used. */
  private readonly shovelLabel: Phaser.GameObjects.Text;
  /** The penalty amount, e.g. "(-10)", hidden until the shovel is used. */
  private readonly shovelAmount: Phaser.GameObjects.Text;
  private readonly pauseButton: Button;
  private readonly restartButton: Button;
  private readonly finishButton: Button;
  private readonly scoreLabel: Phaser.GameObjects.Text;
  private readonly timeLabel: Phaser.GameObjects.Text;
  private readonly timeText: Phaser.GameObjects.Text;
  private shown = 0;
  private target = 0;
  private counter: Phaser.Tweens.Tween | null = null;
  private readonly scene: Phaser.Scene;

  /**
   * In the tutorial, pass `onSkip` to put a "Skip" button at the restart-icon position. The pause icon and
   * finish flag stay where they are, so the tutorial header looks like the game header. Lessons are not timed, so
   * the clock is left out there.
   */
  constructor(scene: Phaser.Scene, press: (command: Command) => void, onSkip?: () => void) {
    this.scene = scene;
    const top = LAYOUT.headerY;

    // Score column (left-aligned at PAD_X)
    this.scoreLabel = makeLabel(scene, PAD_X, top + 6, 'SCORE', { size: 12, weight: 600 }).setOrigin(0, 0.5).setAlpha(LABEL_ALPHA);
    this.scoreText = makeLabel(scene, PAD_X, top + 28, '0', { size: 32 }).setOrigin(0, 0.5);

    // Shovel column (fixed x, same vertical rhythm as the score column)
    this.shovelLabel = makeLabel(scene, SHOVEL_COL_X, top + 6, 'Shovel:', { size: 12, weight: 600 }).setOrigin(0, 0.5).setAlpha(LABEL_ALPHA).setVisible(false);
    this.shovelAmount = makeLabel(scene, SHOVEL_COL_X, top + 28, '', { size: 20 }).setOrigin(0, 0.5).setVisible(false);

    // Left-aligned, so the digits do not shift about as they change.
    const timeY = LAYOUT.timeY + LAYOUT.timeH / 2;
    this.timeLabel = makeLabel(scene, PAD_X, timeY, 'TIME', { size: 12, weight: 600 }).setOrigin(0, 0.5).setAlpha(LABEL_ALPHA).setVisible(!onSkip);
    this.timeText = makeLabel(scene, PAD_X + this.timeLabel.width + 6, timeY, '', { size: 15 }).setOrigin(0, 0.5).setVisible(!onSkip);

    const { pauseX, finishX, restartX } = HEADER_BUTTONS;
    this.pauseButton = new Button(scene, { x: pauseX, y: top, w: TOUCH, h: TOUCH, icon: 'pause', onPress: () => press(PAUSE_COMMAND) });
    this.finishButton = new Button(scene, { x: finishX, y: top, w: TOUCH, h: TOUCH, icon: 'finish', onPress: () => press(FINISH_COMMAND) });
    this.restartButton = onSkip
      ? new Button(scene, { x: restartX, y: top, w: TOUCH, h: TOUCH, labelSize: 13, onPress: onSkip })
      : new Button(scene, { x: restartX, y: top, w: TOUCH, h: TOUCH, icon: 'restart', onPress: () => press(RESTART_COMMAND) });
    if (onSkip) this.restartButton.update({ top: 'Skip' });

    // The message sits on a solid backing between the score and the buttons, over the shovel total.
    const statusW = restartX - 6 - STATUS_X;
    this.statusBack = scene.add.graphics().setVisible(false);
    this.statusBack.fillStyle(hex(PALETTE.bg));
    this.statusBack.fillRect(STATUS_X, top, statusW, TOUCH);
    this.statusText = makeLabel(scene, STATUS_X + statusW / 2, top + TOUCH / 2, '', { size: 11, weight: 600, color: PALETTE.accent });
  }

  /** Called every frame. Phaser only redraws the text when it is different, which is once a second. */
  setClock(text: string): void {
    this.timeText.setText(text);
  }

  /** Draws what the session says the header should show. With `animate`, the score counts up (or down) to its new value. */
  render(model: HudModel, animate: boolean, finish?: { disabled: boolean; on: boolean }): void {
    this.setScore(model.score, animate);
    // Hidden until the shovel has been used at least once.
    const visible = model.shovelCaption !== null;
    this.shovelLabel.setVisible(visible);
    this.shovelAmount.setVisible(visible).setText(model.shovelCaption ?? '');
    this.pauseButton.update({ on: model.pauseOn });
    // The pause button stays live: it is the way back out of the menu. Restart and Finish are off, so neither
    // can be hit by mistake (the session ignores them too; this is what the player sees).
    this.restartButton.update({ disabled: model.faded });
    // The tutorial decides for itself when the flag works, and outlines it when it is the thing to press.
    this.finishButton.update(finish ?? { disabled: model.faded });
    const labelAlpha = model.faded ? FADED_ALPHA : LABEL_ALPHA;
    this.scoreLabel.setAlpha(labelAlpha);
    this.shovelLabel.setAlpha(labelAlpha);
    this.timeLabel.setAlpha(labelAlpha);
    this.timeText.setAlpha(model.faded ? FADED_ALPHA : 1);
    this.scoreText.setAlpha(model.faded ? FADED_ALPHA : 1);
    this.shovelAmount.setAlpha(model.faded ? FADED_ALPHA : 1);
    this.statusText.setText(model.status);
    this.statusBack.setVisible(model.status !== '');
    this.statusText.setVisible(model.status !== '');
  }

  /** The number counts up (or down) to the new score and pops a little. */
  private setScore(score: number, animate: boolean): void {
    if (score === this.target) return;
    const from = this.shown;
    this.target = score;
    this.counter?.stop();
    if (!animate) {
      this.shown = score;
      this.scoreText.setText(String(score));
      return;
    }
    this.counter = this.scene.tweens.addCounter({
      from,
      to: score,
      duration: 350,
      ease: 'Quad.easeOut',
      onUpdate: (tween) => {
        this.shown = Math.round(tween.getValue() ?? score);
        this.scoreText.setText(String(this.shown));
      },
      onComplete: () => {
        this.shown = score;
        this.scoreText.setText(String(score));
      },
    });
    if (score > from) {
      this.scene.tweens.killTweensOf(this.scoreText);
      this.scoreText.setScale(1);
      this.scene.tweens.add({ targets: this.scoreText, scale: 1.15, duration: 90, yoyo: true, ease: 'Quad.easeOut' });
    }
  }
}
