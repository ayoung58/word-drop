import Phaser from 'phaser';
import { audio } from '../../audio';
import * as storage from '../../storage';
import { changeSetting, currentSettings, settingLabel } from '../logic/settings';
import { GAME_W, SETTINGS_LAYOUT } from '../../ui/theme';
import { Button } from '../views/Buttons';
import { makeLabel } from '../views/text';
import { openInstructions } from './Instructions';

/** Sound, Motion, How to play and the Tutorial. The two settings are saved the moment they change. */
export class Settings extends Phaser.Scene {
  /** Redraws the two setting buttons. Set in create(), once the buttons exist. */
  private draw: () => void = () => undefined;

  constructor() {
    super('Settings');
  }

  create(): void {
    makeLabel(this, GAME_W / 2, SETTINGS_LAYOUT.titleY, 'SETTINGS', { size: 28 });
    const [sound, motion, howTo, tutorial] = SETTINGS_LAYOUT.buttons;
    if (!sound || !motion || !howTo || !tutorial) return;

    const soundButton = new Button(this, { ...sound, labelSize: 16, onPress: () => this.change('muted') });
    const motionButton = new Button(this, { ...motion, labelSize: 16, onPress: () => this.change('reducedMotion') });
    new Button(this, { ...howTo, labelSize: 16, pressDelay: 80, onPress: () => openInstructions(this) }).update({ top: 'How to play' });
    new Button(this, { ...tutorial, labelSize: 16, pressDelay: 80, onPress: () => this.scene.start('Tutorial') }).update({ top: 'Tutorial' });
    new Button(this, { ...SETTINGS_LAYOUT.back, labelSize: 16, pressDelay: 80, onPress: () => this.scene.start('Menu') }).update({ top: 'Back', on: true });
    this.input.keyboard?.on('keydown-ESC', () => this.scene.start('Menu'));

    // Redraws both labels from what is saved, so what is shown is always what the game will do.
    this.draw = () => {
      const settings = currentSettings(storage);
      soundButton.update({ top: settingLabel('muted', settings) });
      motionButton.update({ top: settingLabel('reducedMotion', settings) });
    };
    this.draw();
  }

  private change(key: 'muted' | 'reducedMotion'): void {
    const settings = changeSetting(storage, key);
    audio.setMuted(settings.muted);
    this.draw();
  }
}
