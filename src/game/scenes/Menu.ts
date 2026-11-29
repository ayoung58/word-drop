import Phaser from 'phaser';
import * as storage from '../../storage';
import { CELL, GAME_W, GAP, MENU, PALETTE } from '../../ui/theme';
import { classicChoice, menuModel, TITLE } from '../logic/menu';
import { Button } from '../views/Buttons';
import { ContinueDialog } from '../views/ContinueDialog';
import { TileView } from '../views/TileView';
import type { TileLook } from '../views/TileView';
import { makeLabel } from '../views/text';
import { openInstructions } from './Instructions';

/** The title is drawn as tiles: WORD is a scored (green) word, and the D is shared with DROP. */
const TITLE_SCORED = 4;
const TITLE_SCALE = 1.1;
const TITLE_STEP = (CELL + GAP / 2) * TITLE_SCALE;

/** The title screen: Classic, Daily (not available yet), How to play, best score, streak and the settings icon. */
export class Menu extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    const model = menuModel(storage);
    this.drawTitle();
    makeLabel(this, GAME_W / 2, MENU.bestY, model.bestLine, { size: 14, weight: 600 }).setAlpha(0.85);
    makeLabel(this, GAME_W / 2, MENU.streakY, model.streakLine, { size: 14, weight: 600 }).setAlpha(0.85);

    // The popup is created after every other button (below) because Phaser draws, and hit-tests, in creation order.
    let dialog: ContinueDialog | null = null;

    new Button(this, {
      ...MENU.classic,
      labelSize: 20,
      pressDelay: 80,
      onPress: () => {
        const saved = model.classic.saved;
        const choice = classicChoice(model);
        if (choice === 'ask' && saved) dialog?.show('Classic', saved.line);
        // The first time, Classic opens the tutorial; it goes back to this menu when it is over or skipped.
        else if (choice === 'tutorial') this.scene.start('Tutorial');
        else this.scene.start('Play', { mode: 'classic' });
      },
    }).update({ top: 'Classic', on: true });

    // Daily arrives in M4.3. It is shown, switched off, so the menu already has its final shape.
    new Button(this, { ...MENU.daily, labelSize: 18, onPress: () => undefined }).update({ top: `Daily \u00b7 ${model.daily.note}`, disabled: !model.daily.available });

    new Button(this, { ...MENU.howTo, labelSize: 18, pressDelay: 80, onPress: () => openInstructions(this) }).update({ top: 'How to play' });
    new Button(this, { ...MENU.settings, icon: 'settings', pressDelay: 80, onPress: () => this.scene.start('Settings') });

    dialog = new ContinueDialog(
      this,
      () => this.scene.start('Play', { mode: 'classic', resume: true }),
      () => this.scene.start('Play', { mode: 'classic' }),
    );
  }

  private drawTitle(): void {
    const letters = [...TITLE];
    const x0 = GAME_W / 2 - ((letters.length - 1) * TITLE_STEP) / 2;
    letters.forEach((letter, i) => {
      const tile = new TileView(this, x0 + i * TITLE_STEP, MENU.titleY);
      tile.root.setScale(TITLE_SCALE);
      const look: TileLook = { kind: 'letter', letter, word: i < TITLE_SCORED ? 'scored' : 'none', premium: 0, bad: false, target: false };
      tile.setLook(look);
    });
    makeLabel(this, GAME_W / 2, MENU.titleY + 46, 'a falling-letter word puzzle', { size: 12, weight: 600, color: PALETTE.ink }).setAlpha(0.7);
  }
}
