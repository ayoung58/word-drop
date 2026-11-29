import Phaser from 'phaser';
import { GAME_H, GAME_W, PALETTE } from '../ui/theme';
import { Boot } from './scenes/Boot';
import { GameOver } from './scenes/GameOver';
import { Instructions } from './scenes/Instructions';
import { Menu } from './scenes/Menu';
import { Play } from './scenes/Play';
import { Settings } from './scenes/Settings';
import { Tutorial } from './scenes/Tutorial';

/**
 * Creates the Phaser game. Called once from src/main.ts.
 * Boot opens the Menu, which starts Play; Settings, Instructions and the Tutorial are reached from the Menu (Instructions and the Tutorial also from the pause menu and Settings).
 */
export function startGame(): Phaser.Game {
  // The canvas is scaled to fit, so the page behind it must match to avoid visible bars.
  document.body.style.backgroundColor = PALETTE.bg;

  return new Phaser.Game({
    type: Phaser.AUTO,
    width: GAME_W,
    height: GAME_H,
    backgroundColor: PALETTE.bg,
    parent: 'app',
    scene: [Boot, Menu, Play, GameOver, Settings, Instructions, Tutorial],
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    // Three pointers so a thumb can hold "right" while another finger taps a button.
    input: { activePointers: 3 },
  });
}
