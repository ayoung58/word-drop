import type Phaser from 'phaser';
import { DIM_ALPHA, EDGE, GAME_H, GAME_W, hex, MENU, PALETTE, RADIUS } from '../../ui/theme';
import { Button } from './Buttons';
import { makeLabel } from './text';

/**
 * The "Continue or New game" popup for a mode that has a saved game. It can be closed (the X, or a tap outside it).
 * It only draws and reports presses; what happens next is decided by the menu logic.
 */
export class ContinueDialog {
  private readonly parts: { setVisible(v: boolean): unknown }[] = [];
  private readonly mode: Phaser.GameObjects.Text;
  private readonly summary: Phaser.GameObjects.Text;
  private readonly note: Phaser.GameObjects.Text;
  /** What the two buttons do. Set by show, so one popup serves Classic and Daily. */
  private onContinue: () => void = () => undefined;
  private onNew: () => void = () => undefined;
  private readonly buttons: Button[];

  constructor(scene: Phaser.Scene) {
    const { popup } = MENU;

    const dim = scene.add.graphics();
    dim.fillStyle(hex(PALETTE.bg), DIM_ALPHA);
    dim.fillRect(0, 0, GAME_W, GAME_H);
    // A touch outside the popup closes it; a touch inside is caught by the second zone, so it does not.
    const outside = scene.add.zone(GAME_W / 2, GAME_H / 2, GAME_W, GAME_H).setInteractive();
    outside.on('pointerdown', () => this.hide());
    const inside = scene.add.zone(popup.x + popup.w / 2, popup.y + popup.h / 2, popup.w, popup.h).setInteractive();

    const card = scene.add.graphics();
    card.fillStyle(hex(PALETTE.shadow));
    card.fillRoundedRect(popup.x, popup.y + EDGE, popup.w, popup.h, RADIUS);
    card.fillStyle(hex(PALETTE.tile));
    card.fillRoundedRect(popup.x, popup.y, popup.w, popup.h, RADIUS);
    card.lineStyle(1, hex(PALETTE.line));
    card.strokeRoundedRect(popup.x + 0.5, popup.y + 0.5, popup.w - 1, popup.h - 1, RADIUS);

    const cx = popup.x + popup.w / 2;
    this.mode = makeLabel(scene, cx, popup.y + 34, '', { size: 22 });
    this.summary = makeLabel(scene, cx, popup.y + 74, '', { size: 14, weight: 600 }).setAlpha(0.85);
    this.note = makeLabel(scene, cx, popup.y + popup.h - 18, '', { size: 11, weight: 600 }).setAlpha(0.7);

    const resume = new Button(scene, { ...MENU.popupContinue, labelSize: 16, onPress: () => this.choose(() => this.onContinue()) });
    resume.update({ top: 'Continue', on: true });
    const fresh = new Button(scene, { ...MENU.popupNew, labelSize: 16, onPress: () => this.choose(() => this.onNew()) });
    fresh.update({ top: 'New game' });
    const close = new Button(scene, { ...MENU.popupClose, labelSize: 22, onPress: () => this.hide() });
    close.update({ top: '\u00d7' });
    this.buttons = [resume, fresh, close];

    this.parts.push(dim, outside, inside, card, this.mode, this.summary, this.note, ...this.buttons);
    this.hide();
  }

  show(o: { mode: string; summary: string; note: string; onContinue: () => void; onNew: () => void }): void {
    this.mode.setText(o.mode);
    this.summary.setText(o.summary);
    this.note.setText(o.note);
    this.onContinue = o.onContinue;
    this.onNew = o.onNew;
    this.parts.forEach((p) => p.setVisible(true));
  }

  hide(): void {
    this.parts.forEach((p) => p.setVisible(false));
  }

  private choose(action: () => void): void {
    this.hide();
    action();
  }
}
