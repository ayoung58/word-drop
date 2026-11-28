import type Phaser from 'phaser';
import { CELL, HOWTO } from '../../ui/theme';
import type { ExampleView } from '../logic/instructions';
import { TileView } from './TileView';
import type { TileLook } from './TileView';

/**
 * A small board for the How to play pages, drawn with the same tiles as the real board (scaled down),
 * so what the player reads about is exactly what they see in the game. `view` says how every cell looks.
 */
export class ExampleBoardView {
  readonly width: number;
  readonly height: number;
  private readonly tiles: TileView[] = [];

  constructor(scene: Phaser.Scene, x: number, y: number, view: ExampleView) {
    const scale = HOWTO.cell / CELL;
    const step = HOWTO.cell + HOWTO.cellGap;
    const rows = view.cells.length;
    const cols = view.cells[0]?.length ?? 0;
    this.width = cols * HOWTO.cell + (cols - 1) * HOWTO.cellGap;
    this.height = rows * HOWTO.cell + (rows - 1) * HOWTO.cellGap;
    view.cells.forEach((line, r) => {
      line.forEach((cell, c) => {
        const tile = new TileView(scene, x + c * step + HOWTO.cell / 2, y + r * step + HOWTO.cell / 2);
        tile.root.setScale(scale);
        const look: TileLook =
          cell.kind === 'filler'
            ? { kind: 'filler', target: false }
            : cell.kind === 'empty'
              ? { kind: 'empty', premium: cell.premium }
              : { kind: 'letter', letter: cell.letter, word: cell.word, premium: cell.premium, bad: cell.bad, target: false };
        tile.setLook(look);
        this.tiles.push(tile);
      });
    });
  }

  destroy(): void {
    for (const tile of this.tiles) tile.root.destroy();
    this.tiles.length = 0;
  }
}
