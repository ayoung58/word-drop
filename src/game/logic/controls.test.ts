import { describe, expect, it } from 'vitest';
import { SHOVEL_COST } from '../../core/config';
import { createGame, step } from '../../core/game';
import type { GameState } from '../../core/types';
import { ACTION_COMMANDS, BINDABLE_ACTIONS, BUTTON_COMMANDS, CAPTURED_KEYS, controlStates, FINISH_COMMAND, RESTART_COMMAND } from './controls';
import type { ControlId } from './controls';
import { DEFAULT_KEY_BINDINGS } from './keyBindings';

const IDS: ControlId[] = ['vowel', 'consonant', 'reserve', 'filler', 'wildcard', 'freeze', 'shovel', 'left', 'down', 'right'];
const states = (s: GameState, armed = false) => controlStates(s, armed);

/** A game that is over: no piece on the board. */
function gameOver(): GameState {
  return { ...structuredClone(createGame(1)), piece: null, over: true };
}

describe('controlStates: a new game', () => {
  const c = states(createGame(1));

  it('describes all ten buttons', () => {
    expect(Object.keys(c).sort()).toEqual([...IDS].sort());
  });

  it('selects the vowel button, because a new piece starts as a vowel', () => {
    expect(c.vowel.on).toBe(true);
    expect(c.consonant.on).toBe(false);
    expect(c.filler.on).toBe(false);
  });

  it('leaves every button available', () => {
    for (const id of IDS) expect(c[id].disabled, id).toBe(false);
  });

  it('shows the charges left beside the wildcard and the freeze icon, and the price beside the shovel', () => {
    expect(c.wildcard.note).toBe('\u00d72');
    expect(c.freeze.note).toBe('\u00d72');
    expect(c.shovel.note).toBe(`\u2212${SHOVEL_COST}`);
  });

  it('shows pictures and no words: the next letter, the dark block and the question mark', () => {
    expect(c.vowel.block).toMatchObject({ face: 'letter', letter: createGame(1).piece?.letter });
    expect(c.consonant.block).toMatchObject({ face: 'letter', letter: createGame(1).consonantQueue[0] });
    expect(c.filler.block).toEqual({ face: 'filler', letter: '', points: null });
    expect(c.wildcard.block?.face).toBe('wildcard');
    for (const id of IDS) expect(c[id].top, id).toBeUndefined();
  });

  it('shows an empty reserve with only a faint hint', () => {
    expect(c.reserve.block).toBeNull();
    expect(c.reserve.hint).toBe('reserve');
    expect(c.reserve.on).toBe(false);
  });
});

describe('controlStates: switching', () => {
  it('disables the type the piece has left, and selects the new one', () => {
    const c = states(step(createGame(1), { type: 'switch', to: 'consonant' }));
    expect(c.vowel.disabled).toBe(true);
    expect(c.consonant.on).toBe(true);
    expect(c.consonant.disabled).toBe(false);
    expect(c.filler.disabled).toBe(false);
  });

  it('disables every type the piece has left', () => {
    const c = states(step(step(createGame(1), { type: 'switch', to: 'consonant' }), { type: 'switch', to: 'filler' }));
    expect(c.vowel.disabled).toBe(true);
    expect(c.consonant.disabled).toBe(true);
    expect(c.filler.on).toBe(true);
  });

  it('makes every type available again for the next piece', () => {
    let s = step(createGame(1), { type: 'switch', to: 'consonant' });
    for (let i = 0; i < 10; i++) s = step(s, { type: 'drop' }); // the piece lands, a new one appears
    const c = states(s);
    expect(c.vowel.disabled).toBe(false);
    expect(c.consonant.disabled).toBe(false);
  });
});

describe('controlStates: wildcard', () => {
  it('is available on a vowel or a consonant while a charge is left', () => {
    expect(states(createGame(1)).wildcard.disabled).toBe(false);
    expect(states(step(createGame(1), { type: 'switch', to: 'consonant' })).wildcard.disabled).toBe(false);
  });

  it('is disabled with no charges left', () => {
    const s = structuredClone(createGame(1));
    s.charges.wildcard = 0;
    expect(states(s).wildcard.disabled).toBe(true);
  });

  it('is disabled on a filler', () => {
    expect(states(step(createGame(1), { type: 'switch', to: 'filler' })).wildcard.disabled).toBe(true);
  });

  it('is selected, and stays available to cancel, while the piece is a wildcard', () => {
    const used = step(createGame(1), { type: 'wildcard' });
    const c = states(used);
    expect(c.wildcard.on).toBe(true);
    expect(c.wildcard.disabled).toBe(false);
    expect(c.wildcard.note).toBe('\u00d71');
  });

  it('stays available to cancel even when it was the last charge', () => {
    const s = structuredClone(createGame(1));
    s.charges.wildcard = 1;
    const c = states(step(s, { type: 'wildcard' }));
    expect(c.wildcard.note).toBe('\u00d70');
    expect(c.wildcard.on).toBe(true);
    expect(c.wildcard.disabled).toBe(false);
  });
});

describe('controlStates: a wildcard that fell from a bag', () => {
  /** A game whose falling piece is a consonant wildcard. */
  const fallen = (): GameState => {
    const s = structuredClone(createGame(1));
    if (s.piece) Object.assign(s.piece, { kind: 'consonant', letter: '?' });
    return s;
  };

  it('is shown as a question mark on the button of its own bag', () => {
    const c = states(fallen());
    expect(c.consonant.on).toBe(true);
    expect(c.consonant.block?.face).toBe('wildcard');
    expect(c.wildcard.on).toBe(false);
  });

  it('switches the wildcard powerup off, because a charge would buy nothing', () => {
    expect(states(fallen()).wildcard.disabled).toBe(true);
  });

  it('can go into the reserve', () => {
    const s = fallen();
    expect(states(s).reserve.disabled).toBe(false);
    expect(states(step(s, { type: 'reserve' })).reserve.block?.face).toBe('wildcard');
  });
});

describe('controlStates: reserve', () => {
  const land = (s: GameState): GameState => {
    let next = s;
    while (next.placed === s.placed) next = step(next, { type: 'drop' });
    return next;
  };

  it('shows the piece that was put in, and waits until something has landed', () => {
    const s = createGame(1);
    const put = step(s, { type: 'reserve' });
    expect(states(put).reserve.block?.letter).toBe(s.piece?.letter);
    expect(states(put).reserve.hint).toBeUndefined();
    expect(states(put).reserve.disabled).toBe(true);
    expect(states(land(put)).reserve.disabled).toBe(false);
  });

  it('keeps a type the piece has left switched off after reserving', () => {
    const put = states(step(step(createGame(1), { type: 'switch', to: 'consonant' }), { type: 'reserve' }));
    expect(put.vowel.disabled).toBe(true);
    expect(put.consonant.on).toBe(true);
  });

  it('switches everything else off once the reserved piece is falling: it must be placed', () => {
    const using = step(land(step(createGame(1), { type: 'reserve' })), { type: 'reserve' });
    expect(using.piece?.fromReserve).toBe(true);
    const c = states(using);
    for (const id of ['vowel', 'consonant', 'reserve', 'filler', 'wildcard'] as const) expect(c[id].disabled, id).toBe(true);
    for (const id of ['vowel', 'consonant', 'filler', 'wildcard'] as const) expect(c[id].on, id).toBe(false);
    for (const id of ['left', 'down', 'right', 'freeze', 'shovel'] as const) expect(c[id].disabled, id).toBe(false);
    // The outlined button is where the falling piece came from; it is empty again.
    expect(c.reserve).toMatchObject({ on: true, block: null, hint: 'reserve' });
  });

  it('is off for the wildcard powerup while the reserve is empty', () => {
    expect(states(step(createGame(1), { type: 'wildcard' })).reserve.disabled).toBe(true);
  });
});

describe('controlStates: freeze', () => {
  it('shows as active while it runs, and as inactive before', () => {
    const s = createGame(1);
    expect(states(s).freeze.on).toBe(false);
    expect(states(step(s, { type: 'freeze' })).freeze.on).toBe(true);
  });

  it('is disabled when no charge is left', () => {
    const s = structuredClone(createGame(1));
    s.charges.freeze = 0;
    expect(states(s).freeze.disabled).toBe(true);
  });
});

describe('controlStates: shovel', () => {
  it('is selected while armed, and not otherwise', () => {
    expect(states(createGame(1), true).shovel.on).toBe(true);
    expect(states(createGame(1), false).shovel.on).toBe(false);
  });

  it('does not touch the other buttons', () => {
    expect(states(createGame(1), true)).toEqual({ ...states(createGame(1), false), shovel: states(createGame(1), true).shovel });
  });
});

describe('controlStates: no piece (game over)', () => {
  it('disables all ten buttons and selects none', () => {
    const c = states(gameOver());
    for (const id of IDS) {
      expect(c[id].disabled, `${id} disabled`).toBe(true);
      expect(c[id].on, `${id} selected`).toBeFalsy();
    }
  });

  it('does not select the shovel, even if it was armed', () => {
    expect(states(gameOver(), true).shovel.disabled).toBe(true);
  });
});

describe('commands', () => {
  it('maps every button to a command', () => {
    for (const id of IDS) expect(BUTTON_COMMANDS[id], id).toBeDefined();
  });

  it('sends the three type buttons to switch actions', () => {
    expect(BUTTON_COMMANDS.vowel).toEqual({ type: 'action', action: { type: 'switch', to: 'vowel' } });
    expect(BUTTON_COMMANDS.consonant).toEqual({ type: 'action', action: { type: 'switch', to: 'consonant' } });
    expect(BUTTON_COMMANDS.filler).toEqual({ type: 'action', action: { type: 'switch', to: 'filler' } });
  });

  it('treats the shovel as a session command, not a core action (it needs a second tap on a tile)', () => {
    expect(BUTTON_COMMANDS.shovel).toEqual({ type: 'shovel' });
  });

  it('maps every bindable action to a command via ACTION_COMMANDS', () => {
    for (const a of BINDABLE_ACTIONS) expect(ACTION_COMMANDS[a], a).toBeDefined();
  });

  it('maps restart, finish and pause to their own session commands, not core actions', () => {
    expect(ACTION_COMMANDS.restart).toEqual(RESTART_COMMAND);
    expect(ACTION_COMMANDS.finish).toEqual(FINISH_COMMAND);
    expect(ACTION_COMMANDS.pause).toEqual({ type: 'pause' });
    expect(RESTART_COMMAND).toEqual({ type: 'restart' });
    expect(FINISH_COMMAND).toEqual({ type: 'finish' });
  });

  it('ships with default bindings for all thirteen bindable actions', () => {
    for (const a of BINDABLE_ACTIONS) {
      expect(DEFAULT_KEY_BINDINGS[a], a).toBeTruthy();
    }
  });

  it('defaults: restart is R, finish is F, pause is P', () => {
    expect(DEFAULT_KEY_BINDINGS.restart).toBe('R');
    expect(DEFAULT_KEY_BINDINGS.finish).toBe('F');
    expect(DEFAULT_KEY_BINDINGS.pause).toBe('P');
  });

  it('defaults: reserve is S, movement stays on arrow keys', () => {
    expect(DEFAULT_KEY_BINDINGS.reserve).toBe('S');
    expect(DEFAULT_KEY_BINDINGS.left).toBe('LEFT');
    expect(DEFAULT_KEY_BINDINGS.right).toBe('RIGHT');
    expect(DEFAULT_KEY_BINDINGS.down).toBe('DOWN');
  });

  it('stops the browser scrolling on every key the game uses for movement', () => {
    for (const key of ['LEFT', 'RIGHT', 'DOWN', 'SPACE']) expect(CAPTURED_KEYS.split(',')).toContain(key);
  });
});
