import { describe, expect, it } from 'vitest';
import { FILLER_COST, SHOVEL_COST } from '../../core/config';
import { createGame, step } from '../../core/game';
import type { GameState } from '../../core/types';
import { BUTTON_COMMANDS, CAPTURED_KEYS, controlStates, FINISH_COMMAND, KEY_BINDINGS, PAUSE_COMMAND, RESTART_COMMAND } from './controls';
import type { ControlId } from './controls';

const IDS: ControlId[] = ['vowel', 'consonant', 'filler', 'wildcard', 'peek', 'freeze', 'shovel', 'left', 'down', 'right'];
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

  it('labels the powerups with the charges left, in parentheses', () => {
    expect(c.wildcard.top).toBe('Wildcard (2)');
    expect(c.peek.top).toBe('Peek (2)');
    expect(c.freeze.top).toBe('Freeze (2)');
  });

  it('labels the shovel with its cost and the filler with its price', () => {
    expect(c.shovel.top).toBe(`Shovel \u2212${SHOVEL_COST}`);
    expect(c.filler.bottom).toBe(FILLER_COST > 0 ? `\u2212${FILLER_COST}` : 'free');
  });

  it('shows one letter with its points on each pool button', () => {
    expect(c.vowel.pool).toHaveLength(1);
    expect(c.consonant.pool).toHaveLength(1);
    expect(c.vowel.pool?.[0]?.points).toBeGreaterThan(0);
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
    expect(c.wildcard.top).toBe('Wildcard (1)');
  });

  it('stays available to cancel even when it was the last charge', () => {
    const s = structuredClone(createGame(1));
    s.charges.wildcard = 1;
    const c = states(step(s, { type: 'wildcard' }));
    expect(c.wildcard.top).toBe('Wildcard (0)');
    expect(c.wildcard.on).toBe(true);
    expect(c.wildcard.disabled).toBe(false);
  });
});

describe('controlStates: peek and freeze', () => {
  it('show as active while they run, and as inactive before', () => {
    const s = createGame(1);
    expect(states(s).peek.on).toBe(false);
    expect(states(s).freeze.on).toBe(false);
    expect(states(step(s, { type: 'peek' })).peek.on).toBe(true);
    expect(states(step(s, { type: 'freeze' })).freeze.on).toBe(true);
  });

  it('are disabled when no charge is left', () => {
    const s = structuredClone(createGame(1));
    s.charges.peek = 0;
    s.charges.freeze = 0;
    expect(states(s).peek.disabled).toBe(true);
    expect(states(s).freeze.disabled).toBe(true);
  });

  it('peek adds the letter after the next one to both pool buttons', () => {
    const plain = states(createGame(1));
    const peeking = states(step(createGame(1), { type: 'peek' }));
    expect(plain.vowel.pool).toHaveLength(1);
    expect(peeking.vowel.pool).toHaveLength(2);
    expect(peeking.consonant.pool).toHaveLength(2);
    expect(peeking.vowel.pool?.[0]).toEqual(plain.vowel.pool?.[0]);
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

  it('binds the keys in the controls table of the roadmap', () => {
    const keyed = Object.fromEntries(KEY_BINDINGS.map((b) => [b.key, b.command]));
    expect(keyed).toEqual({
      LEFT: BUTTON_COMMANDS.left,
      RIGHT: BUTTON_COMMANDS.right,
      DOWN: BUTTON_COMMANDS.down,
      SPACE: BUTTON_COMMANDS.down,
      Q: BUTTON_COMMANDS.vowel,
      W: BUTTON_COMMANDS.consonant,
      E: BUTTON_COMMANDS.filler,
      ONE: BUTTON_COMMANDS.wildcard,
      TWO: BUTTON_COMMANDS.peek,
      THREE: BUTTON_COMMANDS.freeze,
      FOUR: BUTTON_COMMANDS.shovel,
      P: PAUSE_COMMAND,
      ESC: PAUSE_COMMAND,
    });
  });

  it('has no restart key, so a stray key cannot lose a game', () => {
    expect(KEY_BINDINGS.some((b) => b.command === RESTART_COMMAND)).toBe(false);
  });

  it('has no finish key either: ending a game early must always be a deliberate button press', () => {
    expect(KEY_BINDINGS.some((b) => b.command === FINISH_COMMAND)).toBe(false);
  });

  it('has a finish command that is its own session command, not a core action', () => {
    expect(FINISH_COMMAND).toEqual({ type: 'finish' });
  });

  it('stops the browser scrolling on every key the game uses for movement', () => {
    for (const key of ['LEFT', 'RIGHT', 'DOWN', 'SPACE']) expect(CAPTURED_KEYS.split(',')).toContain(key);
  });
});
