import { audio } from '../../audio';
import type { ChangeEvent } from '../logic/events';
import type { BoardView } from './BoardView';

/**
 * Plays what changed on the board: the tile animation and the sound for each event.
 * Shared by the game and the tutorial, so a landing or a scored word looks and sounds the same in both.
 * Returns false for an event that is not a board change, so the caller can handle it.
 */
export function playChange(board: BoardView, event: { type: string }): boolean {
  const e = event as ChangeEvent;
  switch (e.type) {
    case 'landed':
      board.landed(e.row, e.col);
      audio.play('land');
      return true;
    case 'wordScored':
      board.wordScored(e.cells, e.pulse);
      return true;
    case 'chime':
      audio.play('score', e.length);
      return true;
    case 'shoveled':
      board.shoveled(e.row, e.col);
      audio.play('shovel');
      return true;
    case 'switched':
      audio.play('switch');
      return true;
    case 'powerup':
      audio.play('powerup');
      return true;
    case 'filled':
      board.filled(e.row, e.col);
      audio.play('fill');
      return true;
    default:
      return false;
  }
}
