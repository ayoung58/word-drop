import { describe, expect, it } from 'vitest';
import { setCell } from '../../core/board';
import { BOARD_H, BOARD_W, FALL_INTERVAL_MS, SHOVEL_COST } from '../../core/config';
import { HOLD_REPEAT } from '../../ui/theme';
import { createDictionary } from '../../core/words';
import { BUTTON_COMMANDS, PAUSE_COMMAND, RESTART_COMMAND } from './controls';
import { GAME_OVER_DELAY_MS, PlaySession, RESTART_CONFIRM_MS } from './session';
import type { Store, Update } from './session';
import { fakeStore } from './testkit';

const dict = createDictionary(['CAT', 'DOG', 'STARE']);

/** Soft drops needed to fill the board: each piece falls less far as its column fills, 10 + 9 + ... + 1 per column. */
const DROPS_TO_FILL = (BOARD_W * BOARD_H * (BOARD_H + 1)) / 2;

const make = (seed = 1, store: Store = fakeStore()): PlaySession => new PlaySession({ dict, store, seed });
const piece = (s: PlaySession) => {
  if (!s.state.piece) throw new Error('no piece');
  return s.state.piece;
};
const move = { type: 'action', action: { type: 'moveLeft' } } as const;
const types = (u: Update): string[] => u.events.map((e) => e.type);

/** Soft-drops the current piece until it lands (at most 10 presses: the board is 10 rows tall). */
function dropToFloor(s: PlaySession): Update {
  const placed = s.state.placed;
  let last: Update = { events: [], redraw: 'none' };
  for (let i = 0; i < BOARD_H && s.state.placed === placed; i++) last = s.act({ type: 'drop' });
  return last;
}

/** Keeps dropping until the board is full. Returns how many presses it took. */
function playToGameOver(s: PlaySession): number {
  let presses = 0;
  while (!s.state.over && presses < 5000) {
    s.act({ type: 'drop' });
    presses++;
  }
  return presses;
}

describe('holding left or right', () => {
  it('a tap moves one column and does not keep moving', () => {
    const s = make();
    const start = piece(s).col;
    s.steerDown('right');
    s.frame(HOLD_REPEAT.right.delay - 1);
    s.steerUp('right');
    s.frame(HOLD_REPEAT.right.interval * 4);
    expect(piece(s).col).toBe(start + 1);
  });

  it('a hold keeps moving, and the piece does not fall until the hold ends', () => {
    const s = make();
    s.steerDown('right');
    // Longer than a fall, and long enough to cross from the centre to the right wall.
    s.frame(FALL_INTERVAL_MS * 2);
    expect(piece(s).row).toBe(0);
    expect(piece(s).col).toBe(BOARD_W - 1);
    s.steerUp('right');
    s.frame(FALL_INTERVAL_MS);
    expect(piece(s).row).toBe(1);
  });

  it('the fall timer carries on from where it stopped, rather than starting over', () => {
    const s = make();
    s.frame(FALL_INTERVAL_MS - 100);
    s.steerDown('left');
    s.frame(500);
    expect(piece(s).row).toBe(0);
    s.steerUp('left');
    s.frame(99);
    expect(piece(s).row).toBe(0);
    s.frame(1);
    expect(piece(s).row).toBe(1);
  });
});

describe('gravity', () => {
  it('moves the piece down one row each time the interval has passed', () => {
    const s = make();
    expect(s.frame(FALL_INTERVAL_MS - 1)).toEqual({ events: [], redraw: 'none' });
    expect(piece(s).row).toBe(0);
    const u = s.frame(1);
    expect(piece(s).row).toBe(1);
    expect(u.redraw).toBe('animated');
    s.frame(FALL_INTERVAL_MS);
    expect(piece(s).row).toBe(2);
  });

  it('adds up several short frames', () => {
    const s = make();
    for (let i = 0; i < 10; i++) s.frame(FALL_INTERVAL_MS / 10);
    expect(piece(s).row).toBe(1);
  });

  it('does not speed up as the board fills (fixed fall speed)', () => {
    const s = make();
    for (let i = 0; i < 40; i++) dropToFloor(s);
    expect(s.state.placed).toBe(40);
    const row = piece(s).row;
    s.frame(FALL_INTERVAL_MS - 1);
    expect(piece(s).row).toBe(row);
    s.frame(1);
    expect(piece(s).row).toBe(row + 1);
  });

  it('takes one step only, even after a very long frame', () => {
    const s = make();
    s.frame(60_000);
    expect(piece(s).row).toBe(1);
  });

  it('lands the piece when gravity pushes it onto the floor, and tells the screen where', () => {
    const s = make();
    for (let i = 0; i < BOARD_H - 1; i++) s.frame(FALL_INTERVAL_MS);
    expect(piece(s).row).toBe(BOARD_H - 1);
    const u = s.frame(FALL_INTERVAL_MS);
    expect(u.events).toContainEqual({ type: 'landed', row: BOARD_H - 1, col: 3 });
    expect(s.state.placed).toBe(1);
    expect(piece(s).row).toBe(0);
  });

  it('can use another interval when asked', () => {
    const s = new PlaySession({ dict, store: fakeStore(), seed: 1, fallIntervalMs: 100 });
    s.frame(100);
    expect(piece(s).row).toBe(1);
  });

  it('counts a frozen tick as a tick, but the piece stays put (core decides)', () => {
    const s = make();
    s.act({ type: 'freeze' });
    s.frame(FALL_INTERVAL_MS);
    expect(piece(s).row).toBe(0);
    expect(s.state.freezeTicksLeft).toBeLessThan(8);
  });
});

describe('gravity timer reset', () => {
  it('restarts when the piece switches type, so the new piece gets a full interval', () => {
    const s = make();
    s.frame(FALL_INTERVAL_MS - 100);
    s.act({ type: 'switch', to: 'consonant' });
    s.frame(FALL_INTERVAL_MS - 1);
    expect(piece(s).row).toBe(0);
    s.frame(1);
    expect(piece(s).row).toBe(1);
  });

  it('does not restart when a switch changes nothing', () => {
    const s = make();
    s.frame(FALL_INTERVAL_MS - 100);
    s.act({ type: 'switch', to: 'vowel' }); // already a vowel
    s.frame(100);
    expect(piece(s).row).toBe(1);
  });

  it('does not restart when the piece just moves sideways', () => {
    const s = make();
    s.frame(FALL_INTERVAL_MS - 100);
    s.act({ type: 'moveLeft' });
    s.frame(100);
    expect(piece(s).row).toBe(1);
  });

  it('restarts when a piece lands, so the next piece gets a full interval', () => {
    const s = make();
    s.frame(FALL_INTERVAL_MS - 100);
    dropToFloor(s);
    expect(piece(s).row).toBe(0);
    s.frame(FALL_INTERVAL_MS - 1);
    expect(piece(s).row).toBe(0);
    s.frame(1);
    expect(piece(s).row).toBe(1);
  });
});

describe('pause', () => {
  it('stops gravity until it is toggled off again', () => {
    const s = make();
    expect(s.togglePause().redraw).toBe('still');
    expect(s.paused).toBe(true);
    expect(s.frame(FALL_INTERVAL_MS * 10).redraw).toBe('none');
    expect(piece(s).row).toBe(0);
    s.togglePause();
    expect(s.paused).toBe(false);
    s.frame(FALL_INTERVAL_MS);
    expect(piece(s).row).toBe(1);
  });

  it('does not store the time that passed while paused', () => {
    const s = make();
    s.frame(FALL_INTERVAL_MS - 100);
    s.togglePause();
    s.frame(5000);
    s.togglePause();
    s.frame(99);
    expect(piece(s).row).toBe(0);
  });

  it('shows PAUSED in the header and selects the pause button', () => {
    const s = make();
    s.togglePause();
    expect(s.status()).toBe('PAUSED');
    expect(s.hud().pauseOn).toBe(true);
  });

  it('fades the header and board only while the pause menu is open', () => {
    const s = make();
    expect(s.hud().faded).toBe(false);
    s.togglePause();
    expect(s.hud().faded).toBe(true);
    s.togglePause();
    expect(s.hud().faded).toBe(false);
  });

  it('does not fade for the armed shovel, which is a pause without a menu', () => {
    const s = make();
    s.toggleShovel();
    expect(s.hud().faded).toBe(false);
  });

  // Changed in M4.1: pause now opens a menu over the buttons. The old rule ("any other button resumes and
  // also does its action") would let a tap meant for the menu move the piece, so the game buttons are ignored.
  it('ignores the game buttons while the pause menu is open: nothing moves, nothing resumes', () => {
    const s = make();
    s.togglePause();
    const col = piece(s).col;
    const before = JSON.stringify(s.state);
    for (const u of [s.act({ type: 'moveLeft' }), s.press(BUTTON_COMMANDS.consonant), s.toggleShovel(), s.tapCell(9, 3)]) {
      expect(u).toEqual({ events: [], redraw: 'none' });
    }
    expect(s.paused).toBe(true);
    expect(s.menuOpen).toBe(true);
    expect(piece(s).col).toBe(col);
    expect(JSON.stringify(s.state)).toBe(before);
  });

  it('runs again, with the buttons working, once the menu is closed', () => {
    const s = make();
    s.togglePause();
    s.togglePause();
    expect(s.menuOpen).toBe(false);
    const col = piece(s).col;
    s.act({ type: 'moveLeft' });
    expect(piece(s).col).toBe(col - 1);
    s.frame(FALL_INTERVAL_MS);
    expect(piece(s).row).toBe(1);
  });

  it('lets the board be planned: the pause button itself changes nothing on the board', () => {
    const s = make();
    const before = JSON.stringify(s.state);
    s.togglePause();
    s.togglePause();
    expect(JSON.stringify(s.state)).toBe(before);
  });

  it('is turned on and off by the P and Esc commands, through press()', () => {
    const s = make();
    s.press(PAUSE_COMMAND);
    expect(s.paused).toBe(true);
    s.press(PAUSE_COMMAND);
    expect(s.paused).toBe(false);
  });
});

describe('shovel', () => {
  /** A session with one tile on the floor at (9, 3). */
  function withTile(): PlaySession {
    const s = make();
    dropToFloor(s);
    expect(s.state.grid[9]?.[3]).not.toBeNull();
    return s;
  }

  it('arming it pauses the game and shows TAP A TILE', () => {
    const s = make();
    expect(s.toggleShovel().redraw).toBe('still');
    expect(s.shovelArmed).toBe(true);
    expect(s.paused).toBe(true);
    expect(s.status()).toBe('TAP A TILE');
    expect(s.controls().shovel.on).toBe(true);
  });

  it('sends no gravity ticks while armed', () => {
    const s = make();
    s.toggleShovel();
    s.frame(FALL_INTERVAL_MS * 5);
    expect(piece(s).row).toBe(0);
  });

  it('is cancelled by pressing it again, which also resumes the game', () => {
    const s = make();
    s.toggleShovel();
    s.toggleShovel();
    expect(s.shovelArmed).toBe(false);
    expect(s.paused).toBe(false);
    s.frame(FALL_INTERVAL_MS);
    expect(piece(s).row).toBe(1);
  });

  it('pressing Pause while armed only cancels the shovel (the game then runs)', () => {
    const s = make();
    s.toggleShovel();
    s.togglePause();
    expect(s.shovelArmed).toBe(false);
    expect(s.paused).toBe(false);
    expect(s.status()).toBe('');
  });

  it('is cancelled by any other button, which also does its action', () => {
    const s = make();
    s.toggleShovel();
    const col = piece(s).col;
    s.press(move);
    expect(s.shovelArmed).toBe(false);
    expect(s.paused).toBe(false);
    expect(piece(s).col).toBe(col - 1);
  });

  it('removes the tapped tile, charges the cost, and disarms and resumes', () => {
    const s = withTile();
    s.toggleShovel();
    const u = s.tapCell(9, 3);
    expect(types(u)).toContain('shoveled');
    expect(u.events).toContainEqual({ type: 'shoveled', row: 9, col: 3 });
    expect(s.state.grid[9]?.[3]).toBeNull();
    expect(s.state.spent).toBe(SHOVEL_COST);
    expect(s.shovelArmed).toBe(false);
    expect(s.paused).toBe(false);
    expect(s.hud().shovelCaption).toBe(`(-${SHOVEL_COST})`);
  });

  it('keeps the shovel armed when an empty cell is tapped, and charges nothing', () => {
    const s = withTile();
    s.toggleShovel();
    const u = s.tapCell(0, 0);
    expect(u).toEqual({ events: [], redraw: 'none' });
    expect(s.shovelArmed).toBe(true);
    expect(s.paused).toBe(true);
    expect(s.state.spent).toBe(0);
    expect(s.state.grid[9]?.[3]).not.toBeNull();
  });

  it('keeps the shovel armed for a tap outside the board', () => {
    const s = withTile();
    s.toggleShovel();
    s.tapCell(-1, 99);
    expect(s.shovelArmed).toBe(true);
  });

  it('ignores taps on tiles when the shovel is not armed', () => {
    const s = withTile();
    expect(s.tapCell(9, 3)).toEqual({ events: [], redraw: 'none' });
    expect(s.state.spent).toBe(0);
    expect(s.state.grid[9]?.[3]).not.toBeNull();
  });

  it('works on a filler too', () => {
    const s = make();
    setCell(s.state.grid, 9, 0, { kind: 'filler' }); // the state is plain data; tests may set it up directly
    s.toggleShovel();
    s.tapCell(9, 0);
    expect(s.state.grid[9]?.[0]).toBeNull();
    expect(s.state.spent).toBe(SHOVEL_COST);
  });

  it('hides the shovel total until the shovel has been used', () => {
    expect(make().hud().shovelCaption).toBeNull();
  });
});

describe('restart', () => {
  it('needs a second press: the first only arms it and shows TAP AGAIN', () => {
    const s = make();
    const first = s.restart();
    expect(first).toEqual({ events: [], redraw: 'still' });
    expect(s.restartArmed).toBe(true);
    expect(s.status()).toBe('TAP AGAIN');
  });

  it('restarts on the second press inside the time limit', () => {
    const s = make();
    s.restart();
    s.frame(RESTART_CONFIRM_MS - 1);
    expect(s.restart().events).toEqual([{ type: 'restart' }]);
  });

  it('disarms itself after 2 seconds, so a late second press only arms it again', () => {
    const s = make();
    s.toggleShovel(); // stops gravity, so any redraw below comes from the restart timer alone (the pause menu would block Restart)
    s.restart();
    expect(s.frame(RESTART_CONFIRM_MS - 1).redraw).toBe('none');
    expect(s.restartArmed).toBe(true);
    expect(s.frame(1).redraw).toBe('still'); // the screen must drop TAP AGAIN
    expect(s.restartArmed).toBe(false);
    expect(s.status()).toBe('TAP A TILE'); // TAP AGAIN is gone; what was underneath shows again
    expect(s.restart().events).toEqual([]);
    expect(s.restartArmed).toBe(true);
  });

  it('counts the 2 seconds on its own clock, so pausing does not extend it', () => {
    const s = make();
    s.toggleShovel(); // the game is stopped, but the confirmation keeps counting
    s.restart();
    expect(s.restartArmed).toBe(true);
    s.frame(RESTART_CONFIRM_MS);
    expect(s.restartArmed).toBe(false);
  });

  it('does not stop the game while armed', () => {
    const s = make();
    s.restart();
    s.frame(FALL_INTERVAL_MS);
    expect(piece(s).row).toBe(1);
  });

  it('beats the other messages in the header', () => {
    const s = make();
    s.toggleShovel();
    s.restart();
    expect(s.status()).toBe('TAP AGAIN');
  });

  it('is asked for by the restart command, and has no keyboard shortcut', () => {
    const s = make();
    s.press(RESTART_COMMAND);
    expect(s.restartArmed).toBe(true);
    expect(s.press(RESTART_COMMAND).events).toEqual([{ type: 'restart' }]);
  });

  it('does not touch the current game until confirmed', () => {
    const s = make();
    dropToFloor(s);
    const before = JSON.stringify(s.state);
    s.restart();
    expect(JSON.stringify(s.state)).toBe(before);
  });
});

describe('status', () => {
  it('is empty during normal play', () => {
    expect(make().status()).toBe('');
  });

  it('shows FROZEN while a freeze runs, and PAUSED beats it', () => {
    const s = make();
    s.act({ type: 'freeze' });
    expect(s.status()).toBe('FROZEN');
    s.togglePause();
    expect(s.status()).toBe('PAUSED');
  });

  it('does not select the pause button while the shovel is armed', () => {
    const s = make();
    s.toggleShovel();
    expect(s.hud().pauseOn).toBe(false);
  });

  it('puts the board score in the header, not the score after the shovel', () => {
    const s = make();
    expect(s.hud().score).toBe(s.evaluated.boardScore);
  });
});

describe('act', () => {
  it('turns a player action into events and a redraw', () => {
    const s = make();
    const u = s.act({ type: 'switch', to: 'consonant' });
    expect(types(u)).toEqual(['switched']);
    expect(u.redraw).toBe('animated');
  });

  it('keeps the evaluation in step with the state', () => {
    const s = make();
    dropToFloor(s);
    expect(s.evaluated.words).toEqual([]);
    expect(s.evaluated.score).toBe(s.evaluated.boardScore - s.state.spent);
  });
});

describe('game over', () => {
  it('ends the game by filling the board, and saves a new best score', () => {
    const store = fakeStore({ bestScore: -1000, streak: 4 });
    const s = make(7, store);
    playToGameOver(s);
    expect(s.state.over).toBe(true);
    expect(s.ending).toBe(true);
    expect(store.saves).toHaveLength(1);
    expect(store.data.bestScore).toBe(s.evaluated.score);
    expect(store.data.streak).toBe(4); // other saved fields are kept
  });

  it('reports the game over sound once, with the result for the next screen after the short wait', () => {
    const s = make(7, fakeStore({ bestScore: -1000 }));
    let last: Update = { events: [], redraw: 'none' };
    for (let i = 0; i < 5000 && !s.state.over; i++) last = s.act({ type: 'drop' });
    expect(types(last)).toContain('gameOver');
    expect(types(last).filter((t) => t === 'gameOver')).toHaveLength(1);

    expect(s.frame(GAME_OVER_DELAY_MS - 1).events).toEqual([]);
    const shown = s.frame(1);
    expect(shown.events).toEqual([{ type: 'showGameOver', mode: 'classic', score: s.evaluated.score, best: s.evaluated.score, timeMs: 0, bestTimeMs: 0, newBest: true, daily: null }]);
    expect(s.frame(10_000).events).toEqual([]); // only once
  });

  it('does not save a lower score than the best', () => {
    const store = fakeStore({ bestScore: 1_000_000 });
    const s = make(7, store);
    playToGameOver(s);
    expect(store.saves).toEqual([]);
    expect(store.data.bestScore).toBe(1_000_000);
    const shown = s.frame(GAME_OVER_DELAY_MS).events[0];
    expect(shown).toMatchObject({ type: 'showGameOver', best: 1_000_000, newBest: false });
  });

  it('does not save an equal score in the same time, which is not a new best', () => {
    const probe = make(7);
    playToGameOver(probe);
    const store = fakeStore({ bestScore: probe.evaluated.score, bestTimeMs: 0 });
    const s = make(7, store);
    playToGameOver(s);
    expect(store.saves).toEqual([]);
    expect(s.frame(GAME_OVER_DELAY_MS).events[0]).toMatchObject({ newBest: false });
  });

  it('ignores every input during the wait before the Game Over screen', () => {
    const s = make(7);
    playToGameOver(s);
    const frozen = JSON.stringify(s.state);
    for (const u of [s.act({ type: 'moveLeft' }), s.togglePause(), s.toggleShovel(), s.tapCell(9, 3), s.press(BUTTON_COMMANDS.consonant)]) {
      expect(u).toEqual({ events: [], redraw: 'none' });
    }
    expect(JSON.stringify(s.state)).toBe(frozen);
    expect(s.paused).toBe(false);
    expect(s.shovelArmed).toBe(false);
  });

  it('sends no gravity ticks after the game is over', () => {
    const s = make(7);
    playToGameOver(s);
    const frozen = JSON.stringify(s.state);
    s.frame(GAME_OVER_DELAY_MS - 1);
    expect(JSON.stringify(s.state)).toBe(frozen);
  });

  it('can still be restarted during the wait', () => {
    const s = make(7);
    playToGameOver(s);
    s.restart();
    expect(s.restart().events).toEqual([{ type: 'restart' }]);
  });

  it('disables every button', () => {
    const s = make(7);
    playToGameOver(s);
    for (const state of Object.values(s.controls())) expect(state.disabled).toBe(true);
  });

  it('is also reached by gravity alone', () => {
    const store = fakeStore({ bestScore: -1000 });
    const s = make(7, store);
    // Only the very last tick may end the game.
    let ticks = 0;
    while (!s.state.over && ticks < 2000) {
      s.frame(FALL_INTERVAL_MS);
      ticks++;
    }
    expect(s.state.over).toBe(true);
    expect(ticks).toBe(DROPS_TO_FILL);
    expect(store.saves).toHaveLength(1);
  });
});

// The roadmap (section 4.3) lists "an unexplained instant Game Over": in a scripted browser test, after a
// reload, key events for wildcard, left and drop ended the game with score 0 almost at once.
// These tests try to reproduce it in the logic and cannot. The rules only end a game when the top row is
// blocked in every column, which takes a completely full board (80 pieces, 440 soft drops). A script that
// sends many drop events fills the board in a blink, so the likeliest explanation is the script, not the game.
describe('the instant Game Over report (roadmap 4.3)', () => {
  it('does not end the game after wildcard, left and drop, for 300 different seeds', () => {
    for (let seed = 0; seed < 300; seed++) {
      const s = make(seed);
      s.press(BUTTON_COMMANDS.wildcard);
      s.press(BUTTON_COMMANDS.left);
      s.press(BUTTON_COMMANDS.down);
      expect(s.state.over, `seed ${seed}`).toBe(false);
      expect(s.ending).toBe(false);
    }
  });

  it('does not end the game on a fresh start with nothing pressed, however long the first frame is', () => {
    // A slow first frame after loading the font and the word list must not cause a burst of ticks.
    const s = make();
    s.frame(120_000);
    expect(s.state.over).toBe(false);
    expect(s.state.placed).toBe(0);
  });

  it('does not end the game when the same key is pressed twice in a row (a doubled key event)', () => {
    const s = make();
    for (const command of [BUTTON_COMMANDS.wildcard, BUTTON_COMMANDS.wildcard, BUTTON_COMMANDS.left, BUTTON_COMMANDS.left, BUTTON_COMMANDS.down, BUTTON_COMMANDS.down]) s.press(command);
    expect(s.state.over).toBe(false);
  });

  it('needs a completely full board: 80 landings and 440 soft drops, never fewer', () => {
    const s = make(3);
    const presses = playToGameOver(s);
    expect(s.state.placed).toBe(BOARD_W * BOARD_H);
    expect(s.state.grid.flat().every((cell) => cell !== null)).toBe(true);
    expect(presses).toBe(DROPS_TO_FILL);
  });

  it('never ends before the board is full, whatever mix of presses comes first', () => {
    const s = make(5);
    const mix = [BUTTON_COMMANDS.wildcard, BUTTON_COMMANDS.left, BUTTON_COMMANDS.down, BUTTON_COMMANDS.right, BUTTON_COMMANDS.reserve, BUTTON_COMMANDS.freeze, BUTTON_COMMANDS.down];
    for (let i = 0; i < 700 && !s.state.over; i++) s.press(mix[i % mix.length] ?? BUTTON_COMMANDS.down);
    if (s.state.over) expect(s.state.grid[0]?.every((cell) => cell !== null)).toBe(true);
  });
});
