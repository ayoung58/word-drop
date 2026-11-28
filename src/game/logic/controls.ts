// The buttons and keys: what each one does, and what each button should look like right now.
// No Phaser here. Buttons.ts and Play.ts only draw these and pass presses on to the session.
import { FILLER_COST, SHOVEL_COST } from '../../core/config';
import { buttonPreview } from '../../core/pieces';
import type { Action, GameState, SwitchTarget } from '../../core/types';
import { fillerCaption, poolLetters, powerupCaptions } from './labels';
import type { PoolLetter } from './labels';

export type ControlId = 'vowel' | 'consonant' | 'filler' | 'wildcard' | 'peek' | 'freeze' | 'shovel' | 'left' | 'down' | 'right';

/** What one button shows. */
export interface ControlState {
  /** Small caption. With `bottom` or `pool` it sits above them. */
  top?: string;
  /** Large text under the caption. */
  bottom?: string;
  /** Letters shown big under the caption, each with its points as a small subscript. Used instead of `bottom`. */
  pool?: PoolLetter[];
  /** Selected: drawn with the accent border. */
  on?: boolean;
  /** Dimmed and ignores touches. */
  disabled?: boolean;
}

/** Everything a button or key can ask for. Pause, shovel, restart and finish are session decisions, not core actions. */
export type Command = { type: 'action'; action: Action } | { type: 'pause' } | { type: 'shovel' } | { type: 'restart' } | { type: 'finish' };

const act = (action: Action): Command => ({ type: 'action', action });
const switchTo = (to: SwitchTarget): Command => act({ type: 'switch', to });

/** What pressing each of the ten piece buttons does. */
export const BUTTON_COMMANDS: Readonly<Record<ControlId, Command>> = {
  vowel: switchTo('vowel'),
  consonant: switchTo('consonant'),
  filler: switchTo('filler'),
  wildcard: act({ type: 'wildcard' }),
  peek: act({ type: 'peek' }),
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
  { key: 'ONE', command: BUTTON_COMMANDS.wildcard },
  { key: 'TWO', command: BUTTON_COMMANDS.peek },
  { key: 'THREE', command: BUTTON_COMMANDS.freeze },
  { key: 'FOUR', command: BUTTON_COMMANDS.shovel },
  { key: 'P', command: PAUSE_COMMAND },
  { key: 'ESC', command: PAUSE_COMMAND },
];

/** Keys the browser would otherwise use to scroll the page. */
export const CAPTURED_KEYS = 'LEFT,RIGHT,DOWN,UP,SPACE';

/** Caption, selected and disabled state of all ten buttons. With no piece on the board (game over) everything is disabled. */
export function controlStates(state: GameState, shovelArmed: boolean): Record<ControlId, ControlState> {
  const piece = state.piece;
  const none = piece === null;
  const preview = buttonPreview(state);
  // While peek is on, each pool also shows the letter after the next one.
  const peeking = state.peekDropsLeft > 0;
  const frozen = state.freezeTicksLeft > 0;
  const captions = powerupCaptions(state.charges);
  // A type the player has already left for this piece cannot be chosen again.
  const left = (to: SwitchTarget): boolean => none || piece.left.includes(to);

  const isWild = piece?.kind === 'wildcard';
  const canWild = !none && (piece.kind === 'vowel' || piece.kind === 'consonant') && state.charges.wildcard > 0;

  return {
    vowel: { top: 'Vowel', pool: poolLetters(preview.vowel, peeking), on: piece?.kind === 'vowel', disabled: left('vowel') },
    consonant: { top: 'Consonant', pool: poolLetters(preview.consonant, peeking), on: piece?.kind === 'consonant', disabled: left('consonant') },
    filler: { top: 'Filler', bottom: fillerCaption(FILLER_COST), on: piece?.kind === 'filler', disabled: left('filler') },
    // `bottom: undefined` is written out so Button.update clears any old text.
    wildcard: { top: captions.wildcard, bottom: undefined, on: isWild, disabled: !isWild && !canWild },
    peek: { top: captions.peek, bottom: undefined, on: peeking, disabled: none || state.charges.peek < 1 },
    freeze: { top: captions.freeze, bottom: undefined, on: frozen, disabled: none || state.charges.freeze < 1 },
    shovel: { top: `Shovel \u2212${SHOVEL_COST}`, bottom: undefined, on: shovelArmed, disabled: none },
    left: { on: false, disabled: none },
    down: { on: false, disabled: none },
    right: { on: false, disabled: none },
  };
}
