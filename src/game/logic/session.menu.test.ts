import { describe, expect, it } from 'vitest';
import { setCell } from '../../core/board';
import { BOARD_H, BOARD_W, FALL_INTERVAL_MS } from '../../core/config';
import { createDictionary } from '../../core/words';
import { BUTTON_COMMANDS, FINISH_COMMAND, PAUSE_COMMAND, RESTART_COMMAND } from './controls';
import { FINISH_STEP_MS, GAME_OVER_DELAY_MS, GAME_OVER_DELAY_REDUCED_MS, PlaySession, RESTART_CONFIRM_MS } from './session';
import type { SessionEvent, Update } from './session';
import { fakeStore } from './testkit';
import type { FakeStore } from './testkit';

const dict = createDictionary(['CAT', 'DOG', 'STARE']);
const NOTHING: Update = { events: [], redraw: 'none' };
const make = (store: FakeStore = fakeStore(), seed = 1): PlaySession => new PlaySession({ dict, store, seed });
const types = (u: Update): string[] => u.events.map((e) => e.type);
const has = (u: Update, type: SessionEvent['type']): boolean => types(u).includes(type);

/** Puts CAT on the floor, valid but with no wall after it: it scores nothing until something closes it. */
function withOpenCat(s: PlaySession): void {
  'CAT'.split('').forEach((letter, col) => setCell(s.state.grid, BOARD_H - 1, col, { kind: 'letter', letter }));
}

/** Presses Finish twice, the way a player confirms it. */
function confirmFinish(s: PlaySession): Update {
  s.press(FINISH_COMMAND);
  return s.press(FINISH_COMMAND);
}

/** Lands pieces until `n` have been placed. */
function land(s: PlaySession, n: number): void {
  while (s.state.placed < n) s.act({ type: 'drop' });
}

describe('finishing early', () => {
  it('needs a second press: the first arms it and shows TAP AGAIN, and changes nothing on the board', () => {
    const s = make();
    const before = JSON.stringify(s.state);
    expect(s.press(FINISH_COMMAND)).toEqual({ events: [], redraw: 'still' });
    expect(s.finishArmed).toBe(true);
    expect(s.status()).toBe('TAP AGAIN');
    expect(JSON.stringify(s.state)).toBe(before);
    expect(s.finishing).toBe(false);
  });

  it('starts on the second press inside the time limit: the piece is dropped and the first filler goes in at once', () => {
    const s = make();
    s.press(FINISH_COMMAND);
    s.frame(RESTART_CONFIRM_MS - 1);
    const u = s.press(FINISH_COMMAND);
    expect(s.finishing).toBe(true);
    expect(s.state.piece).toBeNull();
    expect(u.events).toContainEqual({ type: 'filled', row: BOARD_H - 1, col: 0 });
    expect(s.status()).toBe('FINISHING');
  });

  it('disarms after 2 seconds, so a late second press only arms it again', () => {
    const s = make();
    s.press(FINISH_COMMAND);
    expect(s.frame(RESTART_CONFIRM_MS).redraw).toBe('animated'); // gravity ticked, and the confirmation ran out
    expect(s.finishArmed).toBe(false);
    s.press(FINISH_COMMAND);
    expect(s.finishing).toBe(false);
    expect(s.finishArmed).toBe(true);
  });

  it('shares the confirmation with restart: arming one cancels the other', () => {
    const s = make();
    s.press(RESTART_COMMAND);
    s.press(FINISH_COMMAND);
    expect(s.restartArmed).toBe(false);
    expect(s.finishArmed).toBe(true);
    expect(s.press(RESTART_COMMAND).events).toEqual([]); // arms restart again, instead of confirming it
    expect(s.finishArmed).toBe(false);
    expect(s.restartArmed).toBe(true);
  });

  it('keeps the game running while it is only armed', () => {
    const s = make();
    s.press(FINISH_COMMAND);
    s.frame(FALL_INTERVAL_MS);
    expect(s.state.piece?.row).toBe(1);
  });

  it('adds one filler per step, and sends no gravity ticks while it fills', () => {
    const s = make();
    confirmFinish(s);
    const first = s.state.grid.flat().filter((c) => c !== null).length;
    expect(s.frame(FINISH_STEP_MS - 1)).toEqual(NOTHING);
    const u = s.frame(1);
    expect(types(u)).toContain('filled');
    expect(s.state.grid.flat().filter((c) => c !== null).length).toBe(first + 1);
    expect(s.state.piece).toBeNull();
    expect(s.state.placed).toBe(0);
  });

  it('is sped up: the whole empty board fills far faster than pieces could fall', () => {
    const s = make();
    confirmFinish(s);
    let ms = 0;
    while (!s.state.over && ms < 60_000) {
      s.frame(FINISH_STEP_MS);
      ms += FINISH_STEP_MS;
    }
    expect(s.state.over).toBe(true);
    expect(ms).toBeLessThan(BOARD_W * BOARD_H * FINISH_STEP_MS + FINISH_STEP_MS);
    expect(ms).toBeLessThan(FALL_INTERVAL_MS * 5);
  });

  it('ignores every other input while it fills', () => {
    const s = make();
    confirmFinish(s);
    for (const u of [s.act({ type: 'moveLeft' }), s.togglePause(), s.toggleShovel(), s.tapCell(9, 0), s.press(BUTTON_COMMANDS.consonant), s.press(FINISH_COMMAND), s.menu('exit')]) {
      expect(u).toEqual(NOTHING);
    }
    expect(s.finishing).toBe(true);
  });

  it('closes a pending word, scores it, and saves a new best score', () => {
    const store = fakeStore({ bestScore: 0 });
    const s = make(store);
    withOpenCat(s);
    expect(s.evaluated.score).toBe(0);
    let result: SessionEvent | undefined;
    confirmFinish(s);
    for (let i = 0; i < 500 && !result; i++) result = s.frame(FINISH_STEP_MS).events.find((e) => e.type === 'showGameOver');
    s.frame(GAME_OVER_DELAY_MS);
    expect(s.evaluated.score).toBeGreaterThan(0);
    expect(store.data.bestScore).toBe(s.evaluated.score);
  });

  it('plays the chime for the word it closed, and the game over sound exactly once', () => {
    const s = make();
    withOpenCat(s);
    const all: Update[] = [confirmFinish(s)];
    for (let i = 0; i < 500 && !s.state.over; i++) all.push(s.frame(FINISH_STEP_MS));
    const events = all.flatMap((u) => u.events);
    expect(events.filter((e) => e.type === 'chime')).toHaveLength(1);
    expect(events.filter((e) => e.type === 'gameOver')).toHaveLength(1);
  });

  it('shows the Game Over screen after the short wait, with the result', () => {
    const s = make(fakeStore({ bestScore: -1000 }));
    withOpenCat(s);
    confirmFinish(s);
    for (let i = 0; i < 500 && !s.state.over; i++) s.frame(FINISH_STEP_MS);
    expect(s.ending).toBe(true);
    expect(s.frame(GAME_OVER_DELAY_MS - 1).events).toEqual([]);
    const shown = s.frame(1).events[0];
    expect(shown).toMatchObject({ type: 'showGameOver', score: s.evaluated.score, newBest: true });
  });

  it('does not save a score that is lower than the best', () => {
    const store = fakeStore({ bestScore: 1_000_000 });
    const s = make(store);
    confirmFinish(s);
    for (let i = 0; i < 500 && !s.state.over; i++) s.frame(FINISH_STEP_MS);
    expect(store.saves).toEqual([]);
    expect(s.frame(GAME_OVER_DELAY_MS).events[0]).toMatchObject({ best: 1_000_000, newBest: false });
  });

  it('does not charge the fill-in fillers or count them as shovel use', () => {
    const s = make();
    confirmFinish(s);
    for (let i = 0; i < 500 && !s.state.over; i++) s.frame(FINISH_STEP_MS);
    expect(s.evaluated.score).toBe(0);
    expect(s.evaluated.shovelPenalty).toBe(0);
  });

  it('cancels an armed shovel and works from a game that is part way through', () => {
    const s = make();
    land(s, 12);
    s.toggleShovel();
    confirmFinish(s);
    expect(s.shovelArmed).toBe(false);
    expect(s.finishing).toBe(true);
    for (let i = 0; i < 500 && !s.state.over; i++) s.frame(FINISH_STEP_MS);
    expect(s.state.over).toBe(true);
  });

  it('is not possible once the game is over or while the Game Over screen is coming', () => {
    const s = make();
    confirmFinish(s);
    for (let i = 0; i < 500 && !s.state.over; i++) s.frame(FINISH_STEP_MS);
    expect(s.press(FINISH_COMMAND)).toEqual(NOTHING);
    expect(s.finishArmed).toBe(false);
  });

  it('can still be restarted while it fills', () => {
    const s = make();
    confirmFinish(s);
    s.press(RESTART_COMMAND);
    expect(s.press(RESTART_COMMAND).events).toEqual([{ type: 'restart' }]);
  });

  it('has no effect on the board when the player never confirms', () => {
    const s = make();
    s.press(FINISH_COMMAND);
    s.frame(RESTART_CONFIRM_MS);
    expect(s.state.grid.flat().every((c) => c === null)).toBe(true);
  });
});

describe('finishing early with reduced motion', () => {
  const reduced = (): FakeStore => fakeStore({ settings: { muted: false, reducedMotion: true } });

  // Changed after M4.1 testing: filling the board all at once felt wrong, so the fill-in is the same
  // one-cell-at-a-time sequence as with full motion (it is the point of the ending, not decoration).
  it('still fills the board one cell at a time, at the same speed as full motion', () => {
    const s = make(reduced());
    const first = confirmFinish(s);
    expect(first.events.filter((e) => e.type === 'filled')).toHaveLength(1);
    expect(s.state.over).toBe(false);
    expect(s.frame(FINISH_STEP_MS).events.filter((e) => e.type === 'filled')).toHaveLength(1);
    expect(s.frame(FINISH_STEP_MS * 3).events.filter((e) => e.type === 'filled')).toHaveLength(3);
  });

  it('ends the game once every cell is filled, and scores words the fillers close', () => {
    const s = make(reduced());
    withOpenCat(s);
    const events = [...confirmFinish(s).events, ...s.frame(FINISH_STEP_MS * BOARD_W * BOARD_H).events];
    expect(s.state.over).toBe(true);
    expect(events.some((e) => e.type === 'gameOver')).toBe(true);
    expect(events.some((e) => e.type === 'chime')).toBe(true);
  });

  it('waits a shorter time before the Game Over screen', () => {
    const s = make(reduced());
    confirmFinish(s);
    s.frame(FINISH_STEP_MS * BOARD_W * BOARD_H); // let the fill-in run to the end first
    expect(s.state.over).toBe(true);
    expect(s.frame(GAME_OVER_DELAY_REDUCED_MS - 1).events).toEqual([]);
    expect(s.frame(1).events[0]).toMatchObject({ type: 'showGameOver' });
    expect(GAME_OVER_DELAY_REDUCED_MS).toBeLessThan(GAME_OVER_DELAY_MS);
  });

  it('also shortens the wait after a normal game over', () => {
    const s = make(reduced());
    for (let i = 0; i < 5000 && !s.state.over; i++) s.act({ type: 'drop' });
    expect(s.frame(GAME_OVER_DELAY_REDUCED_MS).events[0]).toMatchObject({ type: 'showGameOver' });
  });
});

describe('the pause menu', () => {
  it('opens with the Pause command and shows seven items in a fixed order', () => {
    const s = make();
    expect(s.menuOpen).toBe(false);
    s.press(PAUSE_COMMAND);
    expect(s.menuOpen).toBe(true);
    expect(s.menuItems().map((i) => i.id)).toEqual(['resume', 'exit', 'finish', 'instructions', 'tutorial', 'sound', 'motion']);
    expect(s.menuItems().map((i) => i.label)).toEqual(['Resume', 'Exit to menu', 'End game', 'How to play', 'Tutorial', 'Sound: On', 'Motion: Full']);
  });

  it('is not open while the shovel is armed (that is a pause, but not the menu)', () => {
    const s = make();
    s.toggleShovel();
    expect(s.paused).toBe(true);
    expect(s.menuOpen).toBe(false);
  });

  it('closes with Resume, and the game runs again', () => {
    const s = make();
    s.togglePause();
    expect(s.menu('resume').redraw).toBe('still');
    expect(s.menuOpen).toBe(false);
    s.frame(FALL_INTERVAL_MS);
    expect(s.state.piece?.row).toBe(1);
  });

  it('does nothing when its items are pressed while it is closed (a stray tap cannot exit or end the game)', () => {
    const s = make();
    for (const id of ['resume', 'exit', 'finish', 'instructions', 'tutorial', 'sound', 'motion'] as const) expect(s.menu(id)).toEqual(NOTHING);
    expect(s.finishArmed).toBe(false);
    expect(s.settings.muted).toBe(false);
  });

  it('blocks the header Restart and Finish buttons while it is open', () => {
    const s = make();
    s.togglePause();
    expect(s.press(RESTART_COMMAND)).toEqual(NOTHING);
    expect(s.press(FINISH_COMMAND)).toEqual(NOTHING);
    expect(s.restartArmed).toBe(false);
    expect(s.finishArmed).toBe(false);
  });

  it('asks for the How to play screen, and stays open behind it', () => {
    const s = make();
    s.togglePause();
    const u = s.menu('instructions');
    expect(u.events).toEqual([{ type: 'instructions' }]);
    expect(s.menuOpen).toBe(true);
  });

  describe('Sound and Motion', () => {
    it('switch the setting, save it, say so, and keep the menu open', () => {
      const store = fakeStore({ bestScore: 9 });
      const s = make(store);
      s.togglePause();
      const u = s.menu('sound');
      expect(u.events).toEqual([{ type: 'settingsChanged' }]);
      expect(s.settings).toEqual({ muted: true, reducedMotion: false });
      expect(store.data.settings.muted).toBe(true);
      expect(store.data.bestScore).toBe(9);
      expect(s.menuOpen).toBe(true);
      s.menu('motion');
      expect(s.settings.reducedMotion).toBe(true);
      expect(store.data.settings).toEqual({ muted: true, reducedMotion: true });
    });

    it('change the labels, and switch back on a second press', () => {
      const s = make();
      s.togglePause();
      s.menu('sound');
      s.menu('motion');
      expect(s.menuItems().map((i) => i.label).slice(5)).toEqual(['Sound: Off', 'Motion: Reduced']);
      s.menu('sound');
      expect(s.settings.muted).toBe(false);
    });

    it('start from the saved settings', () => {
      const s = make(fakeStore({ settings: { muted: true, reducedMotion: true } }));
      expect(s.settings).toEqual({ muted: true, reducedMotion: true });
      s.togglePause();
      expect(s.menuItems().slice(5).map((i) => i.label)).toEqual(['Sound: Off', 'Motion: Reduced']);
    });
  });

  describe('End game', () => {
    it('needs a second press: the first changes the label to Tap again', () => {
      const s = make();
      s.togglePause();
      expect(s.menu('finish').redraw).toBe('still');
      expect(s.finishArmed).toBe(true);
      expect(s.finishing).toBe(false);
      expect(s.menuItems()[2]).toMatchObject({ id: 'finish', label: 'Tap again', armed: true });
    });

    it('starts finishing on the second press, closing the menu', () => {
      const s = make();
      s.togglePause();
      s.menu('finish');
      const u = s.menu('finish');
      expect(s.finishing).toBe(true);
      expect(s.menuOpen).toBe(false);
      expect(has(u, 'filled')).toBe(true);
    });

    it('goes back to End game when the confirmation runs out', () => {
      const s = make();
      s.togglePause();
      s.menu('finish');
      s.frame(RESTART_CONFIRM_MS);
      expect(s.menuItems()[2]).toMatchObject({ label: 'End game', armed: false });
    });

    it('does the same as the header button: the same fill-in and the same result', () => {
      const viaMenu = make(fakeStore(), 5);
      viaMenu.togglePause();
      viaMenu.menu('finish');
      viaMenu.menu('finish');
      const viaHeader = make(fakeStore(), 5);
      confirmFinish(viaHeader);
      for (let i = 0; i < 500; i++) {
        viaMenu.frame(FINISH_STEP_MS);
        viaHeader.frame(FINISH_STEP_MS);
      }
      expect(viaMenu.state).toEqual(viaHeader.state);
      expect(viaMenu.evaluated.score).toBe(viaHeader.evaluated.score);
    });
  });

  describe('Tutorial', () => {
    it('saves the game like Exit to menu, then asks for the tutorial', () => {
      const store = fakeStore();
      const s = make(store);
      land(s, 2);
      s.togglePause();
      expect(s.menu('tutorial')).toEqual({ events: [{ type: 'startTutorial' }], redraw: 'none' });
      expect(store.gameSaves.length).toBeGreaterThan(0);
    });

    it('does not save a game with nothing placed (nothing worth continuing)', () => {
      const store = fakeStore();
      const s = make(store);
      s.togglePause();
      s.menu('tutorial');
      expect(store.gameSaves).toEqual([]);
    });
  });

  describe('Exit to menu', () => {
    it('asks the screen to go to the main menu', () => {
      const s = make();
      land(s, 2);
      s.togglePause();
      expect(s.menu('exit')).toEqual({ events: [{ type: 'exitToMenu' }], redraw: 'none' });
    });

    it('is not possible once the game is over', () => {
      const s = make();
      confirmFinish(s);
      expect(s.menu('exit')).toEqual(NOTHING);
    });
  });
});

describe('the header status', () => {
  it('shows FINISHING while the board fills, after TAP AGAIN', () => {
    const s = make();
    s.press(FINISH_COMMAND);
    expect(s.status()).toBe('TAP AGAIN');
    s.press(FINISH_COMMAND);
    expect(s.status()).toBe('FINISHING');
  });
});
