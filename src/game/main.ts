import Phaser from 'phaser';
import { GAME_H, GAME_W, PALETTE } from '../ui/theme';
import { Boot } from './scenes/Boot';
import { Controls } from './scenes/Controls';
import { GameOver } from './scenes/GameOver';
import { Instructions } from './scenes/Instructions';
import { Menu } from './scenes/Menu';
import { Play } from './scenes/Play';
import { Tutorial } from './scenes/Tutorial';

/**
 * Creates the Phaser game. Called once from src/main.ts.
 * Boot opens the Menu, which starts Play; Controls replaces Settings and is reached from the Menu (settings icon) and the in-game pause menu. Instructions and Tutorial are also reachable from Controls.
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
    scene: [Boot, Menu, Play, GameOver, Controls, Instructions, Tutorial],
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH,
    },
    // Three pointers so a thumb can hold "right" while another finger taps a button.
    input: { activePointers: 3 },
  });
}
