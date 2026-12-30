// The buttons and keys: what each one does, and what each button should look like right now.
// No Phaser here. Buttons.ts and Play.ts only draw these and pass presses on to the session.
import { SHOVEL_COST } from '../../core/config';
import { buttonPreview, canUseReserve } from '../../core/pieces';
import type { Action, GameState, PieceKind, SwitchTarget } from '../../core/types';
import { blockPicture, chargesLeft } from './labels';
import type { BlockPicture } from './labels';

export type ControlId = 'vowel' | 'consonant' | 'reserve' | 'filler' | 'wildcard' | 'freeze' | 'shovel' | 'left' | 'down' | 'right';

/** What one button shows. */
export interface ControlState {
  /** Text on the button. With `bottom` it is a small caption above it. */
  top?: string;
  /** Large text under the caption. */
  bottom?: string;
  /** A little picture of a piece, drawn like the tile it becomes. Null for none (an empty reserve). */
  block?: BlockPicture | null;
  /** Faint text that says what an empty button is for. */
  hint?: string;
  /** Small text beside the picture or icon: the charges left, or the price. */
  note?: string;
  /** Selected: drawn with the accent border. */
  on?: boolean;
  /** Dimmed and ignores touches. */
  disabled?: boolean;
}

/** Everything a button or key can ask for. Pause, shovel, restart and finish are session decisions, not core actions. */
export type Command = { type: 'action'; action: Action } | { type: 'pause' } | { type: 'shovel' } | { type: 'restart' } | { type: 'finish' };

const act = (action: Action): Command => ({ type: 'action', action });
const switchTo = (to: SwitchTarget): Command => act({ type: 'switch', to });

/** What pressing each of the ten piece buttons does. A swipe uses the same commands (see swipe.ts). */
export const BUTTON_COMMANDS: Readonly<Record<ControlId, Command>> = {
  vowel: switchTo('vowel'),
  consonant: switchTo('consonant'),
  reserve: act({ type: 'reserve' }),
  filler: switchTo('filler'),
  wildcard: act({ type: 'wildcard' }),
  freeze: act({ type: 'freeze' }),
  shovel: { type: 'shovel' },
  left: act({ type: 'moveLeft' }),
  down: act({ type: 'drop' }),
  right: act({ type: 'moveRight' }),
};

/** The three buttons in the header. */
export const PAUSE_COMMAND: Command = { type: 'pause' };
export const RESTART_COMMAND: Command = { type: 'restart' };
export const FINISH_COMMAND: Command = { type: 'finish' };

/** Keyboard shortcuts, by Phaser key name. */
export const KEY_BINDINGS: readonly { key: string; command: Command }[] = [
  { key: 'LEFT', command: BUTTON_COMMANDS.left },
  { key: 'RIGHT', command: BUTTON_COMMANDS.right },
  { key: 'DOWN', command: BUTTON_COMMANDS.down },
  { key: 'SPACE', command: BUTTON_COMMANDS.down },
  { key: 'Q', command: BUTTON_COMMANDS.vowel },
  { key: 'W', command: BUTTON_COMMANDS.consonant },
  { key: 'E', command: BUTTON_COMMANDS.filler },
  { key: 'R', command: BUTTON_COMMANDS.reserve },
  { key: 'ONE', command: BUTTON_COMMANDS.wildcard },
  { key: 'TWO', command: BUTTON_COMMANDS.freeze },
  { key: 'THREE', command: BUTTON_COMMANDS.shovel },
  { key: 'P', command: PAUSE_COMMAND },
  { key: 'ESC', command: PAUSE_COMMAND },
];

/** Keys the browser would otherwise use to scroll the page. */
export const CAPTURED_KEYS = 'LEFT,RIGHT,DOWN,UP,SPACE';

/** Picture, selected and disabled state of all ten buttons. With no piece on the board (game over) everything is disabled. */
export function controlStates(state: GameState, shovelArmed: boolean): Record<ControlId, ControlState> {
  const piece = state.piece;
  const none = piece === null;
  const preview = buttonPreview(state);
  const frozen = state.freezeTicksLeft > 0;
  // A piece from the reserve has to be placed, so nothing else can be chosen until it has landed.
  const committed = piece?.fromReserve === true;
  // A type the player has already left for this piece cannot be chosen again.
  const left = (to: SwitchTarget): boolean => none || committed || piece.left.includes(to);
  const on = (kind: PieceKind): boolean => piece?.kind === kind && !committed;

  const isWild = piece?.kind === 'wildcard';
  // A piece that is already a wildcard (one fell from a bag) has no use for a charge.
  const canWild = !none && !committed && (piece.kind === 'vowel' || piece.kind === 'consonant') && piece.letter !== '?' && state.charges.wildcard > 0;

  return {
    vowel: { block: blockPicture('vowel', preview.vowel.now), on: on('vowel'), disabled: left('vowel') },
    consonant: { block: blockPicture('consonant', preview.consonant.now), on: on('consonant'), disabled: left('consonant') },
    // Both `block` and `hint` are always written out, so Button.update clears the old one.
    reserve: {
      block: state.reserve ? blockPicture(state.reserve.kind, state.reserve.letter) : null,
      hint: state.reserve ? undefined : 'reserve',
      on: committed,
      disabled: !canUseReserve(state),
    },
    filler: { block: blockPicture('filler', null), on: on('filler'), disabled: left('filler') },
    wildcard: { block: blockPicture('wildcard', '?'), note: chargesLeft(state.charges.wildcard), on: isWild, disabled: !isWild && !canWild },
    freeze: { note: chargesLeft(state.charges.freeze), on: frozen, disabled: none || state.charges.freeze < 1 },
    shovel: { note: `\u2212${SHOVEL_COST}`, on: shovelArmed, disabled: none },
    left: { on: false, disabled: none },
    down: { on: false, disabled: none },
    right: { on: false, disabled: none },
  };
}
