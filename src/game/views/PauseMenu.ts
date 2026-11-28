import type Phaser from 'phaser';
import { EDGE, hex, PALETTE, PAUSE_MENU, RADIUS } from '../../ui/theme';
import type { MenuItem, MenuItemId } from '../logic/session';
import { Button } from './Buttons';

/**
 * The pause menu. It takes the place of the three button rows, so the board stays in view while the game is stopped.
 * What it says and which buttons exist comes from the session (`menuItems`); this only draws and passes presses on.
 */
export class PauseMenu {
  private readonly backing: Phaser.GameObjects.Graphics;
  /** Swallows touches in the panel's gaps, so they cannot reach the game buttons underneath. */
  private readonly blocker: Phaser.GameObjects.Zone;
  private readonly buttons: Button[];
  /** Which item each button stands for right now. */
  private ids: MenuItemId[] = [];

  constructor(scene: Phaser.Scene, press: (id: MenuItemId) => void) {
    const { panel, buttons } = PAUSE_MENU;
    this.backing = scene.add.graphics().setVisible(false);
    this.backing.fillStyle(hex(PALETTE.shadow));
    this.backing.fillRoundedRect(panel.x, panel.y + EDGE, panel.w, panel.h, RADIUS);
    this.backing.fillStyle(hex(PALETTE.bg));
    this.backing.fillRoundedRect(panel.x, panel.y, panel.w, panel.h, RADIUS);
    this.backing.lineStyle(1, hex(PALETTE.line));
    this.backing.strokeRoundedRect(panel.x + 0.5, panel.y + 0.5, panel.w - 1, panel.h - 1, RADIUS);
    this.blocker = scene.add.zone(panel.x + panel.w / 2, panel.y + panel.h / 2, panel.w, panel.h).setInteractive().setVisible(false);
    this.buttons = buttons.map((rect, i) => new Button(scene, { ...rect, labelSize: 13, onPress: () => this.ids[i] && press(this.ids[i] as MenuItemId) }));
    this.buttons.forEach((b) => b.setVisible(false));
  }

  /** Shows the menu with these items, or hides it when `items` is null. */
  render(items: readonly MenuItem[] | null): void {
    const open = items !== null;
    this.backing.setVisible(open);
    this.blocker.setVisible(open);
    this.buttons.forEach((b, i) => {
      const item = items?.[i];
      b.setVisible(open && item !== undefined);
      if (!item) return;
      this.ids[i] = item.id;
      // The accent border marks Resume (the way back) and a button that is waiting for its second press.
      b.update({ top: item.label, on: item.id === 'resume' || item.armed });
    });
  }
}
