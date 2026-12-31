import Phaser from 'phaser';
import * as storage from '../../storage';
import type { ModeId } from '../../storage';
import { CELL, GAME_W, GAP, MENU, PALETTE } from '../../ui/theme';
import { localDate } from '../logic/dates';
import { classicChoice, dailyChoice, menuModel, NEW_GAME_NOTE, TITLE } from '../logic/menu';
import type { SavedSummary } from '../logic/menu';
import { Button } from '../views/Buttons';
import { ContinueDialog } from '../views/ContinueDialog';
import { TileView } from '../views/TileView';
import type { TileLook } from '../views/TileView';
import { makeLabel } from '../views/text';
import { openInstructions } from './Instructions';

/** The title is drawn as tiles: WORD is a scored (green) word, and the D is shared with DROP. */
const TITLE_SCORED = 4;
const TITLE_SCALE = 1.18;
const TITLE_STEP = (CELL + GAP / 2) * TITLE_SCALE;

const MODE_NAME: Record<ModeId, string> = { classic: 'Classic', daily: 'Daily' };

/** The title screen: Classic, Daily, How to play, best score, streak and the settings icon. */
export class Menu extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create(): void {
    // The clock is read here, in the view, and passed on: the logic never reads it.
    const today = localDate(new Date());
    const model = menuModel(storage, today);
    this.drawTitle();
    makeLabel(this, GAME_W / 2, MENU.bestY, model.bestLine, { size: 14, weight: 600 }).setAlpha(0.85);
    makeLabel(this, GAME_W / 2, MENU.streakY, model.streakLine, { size: 14, weight: 600 }).setAlpha(0.85);

    // The popup is created after every other button (below) because Phaser draws, and hit-tests, in creation order.
    let dialog: ContinueDialog | null = null;
    const ask = (mode: ModeId, saved: SavedSummary): void =>
      dialog?.show({
        mode: MODE_NAME[mode],
        summary: saved.line,
        note: NEW_GAME_NOTE[mode],
        onContinue: () => this.scene.start('Play', { mode, resume: true }),
        onNew: () => this.scene.start('Play', { mode }),
      });

    new Button(this, {
      ...MENU.classic,
      labelSize: 20,
      pressDelay: 80,
      onPress: () => {
        const saved = model.classic.saved;
        const choice = classicChoice(model);
        if (choice === 'ask' && saved) ask('classic', saved);
        // The first time, Classic opens the tutorial; it goes back to this menu when it is over or skipped.
        else if (choice === 'tutorial') this.scene.start('Tutorial');
        else this.scene.start('Play', { mode: 'classic' });
      },
    }).update({ top: 'Classic', on: true });

    // The small second line shows today's tries once there is one.
    const dailyButton = new Button(this, {
      ...MENU.daily,
      labelSize: 18,
      bottomSize: 12,
      pressDelay: 80,
      onPress: () => {
        const saved = model.daily.saved;
        const choice = dailyChoice(model);
        if (choice === 'ask' && saved) ask('daily', saved);
        else if (choice === 'tutorial') this.scene.start('Tutorial');
        else this.scene.start('Play', { mode: 'daily' });
      },
    });
    dailyButton.update(model.daily.triesLine ? { top: 'Daily', bottom: model.daily.triesLine } : { top: 'Daily' });

    new Button(this, { ...MENU.howTo, labelSize: 18, pressDelay: 80, onPress: () => openInstructions(this) }).update({ top: 'How to play' });
    new Button(this, { ...MENU.settings, icon: 'settings', pressDelay: 80, onPress: () => this.scene.start('Controls', { from: 'Menu' }) });

    dialog = new ContinueDialog(this);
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
