import type Phaser from 'phaser';
import { EDGE, FONT, hex, PALETTE, RADIUS, TUTORIAL } from '../../ui/theme';
import type { CardModel } from '../logic/tutorial';
import { Button } from './Buttons';
import { makeLabel } from './text';

/**
 * The caption card of the tutorial. It covers the top rows of the board (see TUTORIAL in theme.ts), so the lesson text
 * never hides the play. What it says comes from the tutorial session; this only draws it and reports the Next button.
 */
export class LessonCard {
  private readonly title: Phaser.GameObjects.Text;
  private readonly counter: Phaser.GameObjects.Text;
  private readonly text: Phaser.GameObjects.Text;
  private readonly next: Button;

  constructor(scene: Phaser.Scene, onNext: () => void) {
    const { card, pad } = TUTORIAL;
    const g = scene.add.graphics();
    g.fillStyle(hex(PALETTE.shadow));
    g.fillRoundedRect(card.x, card.y + EDGE, card.w, card.h, RADIUS);
    g.fillStyle(hex(PALETTE.tile));
    g.fillRoundedRect(card.x, card.y, card.w, card.h, RADIUS);
    g.lineStyle(1, hex(PALETTE.line));
    g.strokeRoundedRect(card.x + 0.5, card.y + 0.5, card.w - 1, card.h - 1, RADIUS);
    // Swallows touches on the card, so a tap on it cannot reach the board underneath.
    scene.add.zone(card.x + card.w / 2, card.y + card.h / 2, card.w, card.h).setInteractive();

    this.title = makeLabel(scene, card.x + pad, TUTORIAL.titleY, '', { size: 14, color: PALETTE.accent }).setOrigin(0, 0.5);
    this.counter = makeLabel(scene, card.x + card.w - pad, TUTORIAL.titleY, '', { size: 11, weight: 600 }).setOrigin(1, 0.5).setAlpha(0.7);
    this.text = scene.add
      .text(card.x + pad, TUTORIAL.textY, '', {
        fontFamily: FONT.family,
        fontSize: `${TUTORIAL.textSize}px`,
        fontStyle: '600',
        color: PALETTE.ink,
        wordWrap: { width: TUTORIAL.textW },
        lineSpacing: TUTORIAL.lineSpacing,
      })
      .setOrigin(0, 0);
    this.next = new Button(scene, { ...TUTORIAL.button, labelSize: 14, onPress: onNext });
  }

  render(model: CardModel, lessonNumber: number, lessonCount: number): void {
    // After a slip the title line says so (in the warning colour) instead of the lesson name.
    this.title.setText(model.notice ?? model.title).setColor(model.notice ? PALETTE.bad : PALETTE.accent);
    this.counter.setText(model.notice ? '' : `${lessonNumber} / ${lessonCount}`);
    this.text.setText(model.text);
    this.next.setVisible(model.button !== null);
    if (model.button !== null) this.next.update({ top: model.button, on: true });
  }
}
