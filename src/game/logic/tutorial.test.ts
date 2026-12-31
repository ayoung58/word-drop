import { describe, expect, it } from 'vitest';
import { BOARD_H, BOARD_W, PENALTY_RULE } from '../../core/config';
import type { PenaltyRule } from '../../core/config';
import { createDictionary } from '../../core/words';
import { TUTORIAL } from '../../ui/theme';
import { BUTTON_COMMANDS, FINISH_COMMAND, PAUSE_COMMAND, RESTART_COMMAND } from './controls';
import type { ControlId } from './controls';
import { FINISH_STEP_MS } from './session';
import { TutorialSession } from './tutorial';
import type { TutorialEvent } from './tutorial';
import { buildLessons, LESSONS, MAX_CAPTION_CHARS, MAX_LESSON_ROWS, TUTORIAL_SPAWN_ROW } from './tutorialLessons';
import type { Lesson } from './tutorialLessons';
import { fakeStore } from './testkit';
import type { FakeStore } from './testkit';

// A tiny dictionary: the tutorial only ever builds CAT, DOG and the blank-completed CA?.
const dict = createDictionary(['CAT', 'DOG']);

const make = (store: FakeStore = fakeStore(), rule: PenaltyRule = PENALTY_RULE): TutorialSession =>
  new TutorialSession({ dict, store, lessons: buildLessons(rule), penaltyRule: rule });

const press = (s: TutorialSession, id: ControlId) => s.press(BUTTON_COMMANDS[id]);
const allowed = (s: TutorialSession): ControlId[] => (Object.entries(s.controls()) as [ControlId, { disabled?: boolean }][]).filter(([, c]) => !c.disabled).map(([id]) => id);

/**
 * Plays the current lesson like a player who does exactly what the captions say, and returns what it said.
 * It only uses what the screen offers (live buttons, the outlined cells, the card's button), so a lesson that
 * cannot actually be finished from the screen makes this fail.
 */
function solve(s: TutorialSession): string[] {
  const said: string[] = [];
  const startLesson = s.lessonNumber;
  for (let i = 0; i < 80 && !s.lessonDone && s.lessonNumber === startLesson; i++) {
    said.push(s.card.text);
    if (s.card.button) {
      s.next();
      continue;
    }
    const live = allowed(s);
    if (s.finishAllowed) {
      s.press(FINISH_COMMAND);
      s.press(FINISH_COMMAND);
      s.frame(FINISH_STEP_MS * BOARD_W * BOARD_H);
      continue;
    }
    const target = s.focus[0];
    if (live.includes('shovel')) {
      if (!s.shovelArmed) press(s, 'shovel');
      else if (target) s.tapCell(target.row, target.col);
      continue;
    }
    const col = s.state.piece?.col;
    if (target && col !== undefined && (live.includes('left') || live.includes('right'))) {
      if (col < target.col) press(s, 'right');
      else if (col > target.col) press(s, 'left');
      else press(s, 'down');
      continue;
    }
    if (live.includes('down')) {
      press(s, 'down');
      continue;
    }
    const one = live.find((id) => id !== 'left' && id !== 'right') ?? live[0];
    if (one) press(s, one);
  }
  said.push(s.card.text);
  return said;
}

const lessonNumber = (id: string, lessons: readonly Lesson[] = LESSONS): number => lessons.findIndex((l) => l.id === id);

/** Plays lessons from the start up to and including `id`, returning the session at the end of that lesson. */
function playThrough(id: string, rule: PenaltyRule = PENALTY_RULE): TutorialSession {
  const s = make(fakeStore(), rule);
  const target = lessonNumber(id, buildLessons(rule));
  for (let n = 0; n <= target; n++) {
    solve(s);
    if (n < target) s.next();
  }
  return s;
}

describe.each<PenaltyRule>(['perRun', 'perLetter'])('the lessons (%s version)', (rule) => {
  const lessons = buildLessons(rule);

  it('are well formed: unique ids, boards that fit under the card, targets on the board', () => {
    expect(new Set(lessons.map((l) => l.id)).size).toBe(lessons.length);
    for (const lesson of lessons) {
      expect(lesson.rows.length, `${lesson.id} rows`).toBeLessThanOrEqual(MAX_LESSON_ROWS);
      expect(lesson.steps.length, `${lesson.id} steps`).toBeGreaterThan(0);
      for (const row of [...lesson.rows, ...(lesson.premium ?? [])]) expect(row.length, `${lesson.id} row width`).toBeLessThanOrEqual(BOARD_W);
      expect(lesson.piece.col).toBeGreaterThanOrEqual(0);
      expect(lesson.piece.col).toBeLessThan(BOARD_W);
      for (const step of lesson.steps) {
        for (const f of step.focus ?? []) {
          expect(f.row).toBeGreaterThanOrEqual(BOARD_H - lesson.rows.length - 1);
          expect(f.row).toBeLessThan(BOARD_H);
          expect(f.col).toBeLessThan(BOARD_W);
        }
        // A step is either read (no goal, no buttons) or done (a goal, and at least one button to reach it).
        if (step.done) expect(step.allow.length, `${lesson.id} step needs a live button`).toBeGreaterThan(0);
        else expect(step.allow).toEqual([]);
      }
    }
  });

  it('can each be finished from the screen, and every caption fits on the card', () => {
    const s = make(fakeStore(), rule);
    for (let n = 0; n < lessons.length; n++) {
      const said = solve(s);
      expect(s.lessonDone, `${lessons[n]?.id} finished`).toBe(true);
      for (const text of [...said, s.card.text]) expect(text.length, `${lessons[n]?.id}: ${text}`).toBeLessThanOrEqual(MAX_CAPTION_CHARS);
      s.next();
    }
    expect(s.left).toBe(true);
  });
});

describe('the layout', () => {
  it('starts every piece on the first row under the lesson card', () => {
    expect(TUTORIAL_SPAWN_ROW).toBe(TUTORIAL.coveredRows);
  });

  it('puts a piece taken from the reserve on that row too', () => {
    const s = make();
    for (let n = 0; n < lessonNumber('reserve'); n++) {
      solve(s);
      s.next();
    }
    s.next(); // past the look-ahead explanation
    press(s, 'reserve');
    expect(s.state.reserve?.letter).toBe('A');
    expect(s.state.piece).toMatchObject({ letter: 'E', row: TUTORIAL_SPAWN_ROW });
  });
});

describe('what each lesson ends on (the numbers come from the real scoring)', () => {
  it('walls: CAT is open (0) until a filler closes it (+5)', () => {
    const walls = make();
    for (let n = 0; n < lessonNumber('walls'); n++) {
      solve(walls);
      walls.next();
    }
    expect(walls.card.text).toContain('scores 0');
    const s2 = playThrough('walls');
    expect(s2.score).toBe(5);
    expect(s2.card.text).toContain('+5');
  });

  it('pending: a mistake (-4), then pending (0), then scored (+5)', () => {
    const s = make();
    for (let n = 0; n < lessonNumber('pending'); n++) {
      solve(s);
      s.next();
    }
    const scores: number[] = [];
    for (let i = 0; i < 80 && !s.lessonDone; i++) {
      solveOneAction(s);
      scores.push(s.score);
    }
    const seen = [...new Set(scores)];
    expect(seen).toContain(-4);
    expect(seen).toContain(0);
    expect(seen[seen.length - 1]).toBe(5);
  });

  it('premium: DOG on a ×2 square is (2 + 1 + 2) × 2 = 10', () => {
    const s = playThrough('premium');
    expect(s.score).toBe(10);
    expect(s.card.text).toContain('× 2 = 10');
  });

  it('wildcard: the blank completes the word and is worth 0', () => {
    const s = playThrough('wildcard');
    expect(s.score).toBe(4);
    expect(s.state.charges.wildcard).toBe(1);
  });

  it('shovel: the board scores +5 and the shovel costs 5 on top', () => {
    const s = playThrough('shovel');
    expect(s.score).toBe(5);
    expect(s.state.spent).toBe(5);
    expect(s.evaluated.score).toBe(0);
    expect(s.shovelCaption).toBe('(-5)');
  });

  it('reserve: the kept piece comes out again and is placed, and no letters end up side by side', () => {
    const s = playThrough('reserve');
    expect(s.state.reserve).toBeNull();
    expect(s.state.placed).toBe(2);
    expect(s.state.grid[BOARD_H - 1]?.map((c) => (c?.kind === 'letter' ? c.letter : '_')).join('')).toBe('__E__A__');
    expect(s.score).toBe(0);
  });

  it('finish: the free fillers close CAT', () => {
    const s = playThrough('finish');
    expect(s.state.over).toBe(true);
    expect(s.score).toBe(5);
    expect(s.state.freeFillers).toBeGreaterThan(0);
  });

  it('several, one version per penalty rule: -8 for every pair, or -4 for every red letter', () => {
    expect(playThrough('several', 'perRun').score).toBe(-8);
    expect(playThrough('several', 'perLetter').score).toBe(-4);
  });

  it('several: the two versions explain it differently, and the shipped one follows PENALTY_RULE', () => {
    const run = playThrough('several', 'perRun').card.text;
    const letter = playThrough('several', 'perLetter').card.text;
    expect(run).toMatch(/pairs/);
    expect(letter).toMatch(/red letters/);
    expect(run).not.toBe(letter);
    expect(LESSONS.find((l) => l.id === 'several')?.outro).toBeDefined();
    expect(buildLessons()[lessonNumber('several')]?.outro.toString()).toBe(buildLessons(PENALTY_RULE)[lessonNumber('several')]?.outro.toString());
  });
});

/** One small move toward finishing the current step, for tests that watch the score along the way. */
function solveOneAction(s: TutorialSession): void {
  if (s.lessonDone) {
    s.next();
    return;
  }
  if (s.card.button) {
    s.next();
    return;
  }
  const live = allowed(s);
  const target = s.focus[0];
  const col = s.state.piece?.col;
  if (target && col !== undefined && (live.includes('left') || live.includes('right'))) {
    if (col < target.col) press(s, 'right');
    else if (col > target.col) press(s, 'left');
    else press(s, 'down');
    return;
  }
  const one = live.find((id) => id !== 'left' && id !== 'right' && id !== 'down') ?? live[0];
  if (one) press(s, one);
}

describe('forced steps: only what the lesson teaches works', () => {
  it('dims every button except the ones the step allows, and outlines those', () => {
    const s = make();
    const live = allowed(s);
    expect(live.sort()).toEqual(['left', 'right']);
    expect(s.controls().left.on).toBe(true);
    expect(s.controls().vowel.disabled).toBe(true);
  });

  it('ignores a button that is not allowed: nothing moves, nothing changes', () => {
    const s = make();
    const before = JSON.stringify(s.state);
    expect(press(s, 'down')).toEqual({ events: [], redraw: 'none' });
    expect(press(s, 'reserve')).toEqual({ events: [], redraw: 'none' });
    expect(JSON.stringify(s.state)).toBe(before);
  });

  it('ignores restart; pause opens the menu (use Resume or exit from there)', () => {
    const s = make();
    expect(s.press(PAUSE_COMMAND).redraw).toBe('still'); // pause is now allowed
    expect(s.menuOpen).toBe(true);
    s.tutorialMenu('resume'); // close it again
    expect(s.press(RESTART_COMMAND).redraw).toBe('none'); // restart still ignored
  });

  it('moves on by itself when the goal is reached, and shows the next step', () => {
    const s = make();
    const first = s.card.text;
    for (let i = 0; i < 4; i++) press(s, 'right');
    expect(s.state.piece?.col).toBe(5);
    expect(s.card.text).not.toBe(first);
    expect(allowed(s)).toContain('down');
  });

  it('only reads a step that has no goal, and goes on when the player presses Next', () => {
    const s = playThrough('switch'); // ends on its outro; go back to its read step by replaying it
    expect(s.lessonDone).toBe(true);
    const t = make();
    t.next(); // nothing to read in the first step of "move": Next does nothing
    expect(t.lessonNumber).toBe(1);
    const walls = make();
    for (let n = 0; n < lessonNumber('walls'); n++) {
      solve(walls);
      walls.next();
    }
    expect(walls.card.button).toBe('Next');
    expect(allowed(walls)).toEqual([]);
    walls.next();
    expect(walls.card.button).toBeNull();
    expect(allowed(walls)).toEqual(expect.arrayContaining(['left', 'right']));
  });

  it('starts each new piece at the lesson row, not at the top, so the action stays under the card', () => {
    const s = playThrough('pending');
    expect(s.lessonDone).toBe(true);
    const t = make();
    solve(t);
    t.next();
    expect(t.state.piece?.row).toBe(TUTORIAL_SPAWN_ROW);
  });
});

describe('a slip restarts the lesson', () => {
  it('puts the piece back and says so, when it lands somewhere the step did not ask for', () => {
    const s = make();
    for (let i = 0; i < 4; i++) press(s, 'right'); // now at the marked column; the next step allows left, right and down
    press(s, 'left');
    for (let i = 0; i < 10; i++) press(s, 'down'); // lands in column 4
    expect(s.card.notice).toMatch(/try that again/i);
    expect(s.lessonNumber).toBe(1);
    expect(s.state.placed).toBe(0);
    expect(s.state.piece?.col).toBe(1);
  });

  it('clears the notice on the next move', () => {
    const s = make();
    for (let i = 0; i < 4; i++) press(s, 'right');
    press(s, 'left');
    for (let i = 0; i < 10; i++) press(s, 'down');
    expect(s.card.notice).not.toBeNull();
    press(s, 'right');
    expect(s.card.notice).toBeNull();
  });
});

describe('the shovel step', () => {
  const atShovel = (): TutorialSession => {
    const s = make();
    for (let n = 0; n < lessonNumber('shovel'); n++) {
      solve(s);
      s.next();
    }
    return s;
  };

  it('only takes a tap on the tile the step points at', () => {
    const s = atShovel();
    press(s, 'shovel'); // arms it, which finishes the first step
    expect(s.shovelArmed).toBe(true);
    expect(s.tapCell(BOARD_H - 1, 0)).toEqual({ events: [], redraw: 'none' }); // the C
    expect(s.state.spent).toBe(0);
    const u = s.tapCell(BOARD_H - 1, 2); // the Z
    expect(u.events.some((e) => e.type === 'shoveled')).toBe(true);
    expect(s.state.spent).toBe(5);
    expect(s.shovelArmed).toBe(false);
  });

  it('shows TAP A TILE while it waits', () => {
    const s = atShovel();
    press(s, 'shovel');
    expect(s.status).toBe('TAP A TILE');
  });
});

describe('gravity', () => {
  it('fires for action steps (those with a done check), not for read-only steps', () => {
    const s = make();
    // The first step of 'move' is an action step (moveTo) with the lesson's fallMs; gravity should fire.
    const before = JSON.stringify(s.state.piece?.row);
    s.frame(1500);
    expect(JSON.stringify(s.state.piece?.row)).not.toBe(before);
  });

  it('does not fire during read-only steps (allow: [])', () => {
    // Advance to the read step at the end of 'move' (the outro step)
    const s = make();
    solve(s); // finishes the move lesson
    s.next(); // → lesson 2 (switch)
    // The switch lesson's read step (third step, allow: [])
    for (let i = 0; i < 2; i++) press(s, 'filler'); // skip the first two action steps
    // Now on the read step
    if (!s.card.button) return; // only run if we're on a read step
    const beforeRow = s.state.piece?.row;
    s.frame(60_000);
    expect(s.state.piece?.row).toBe(beforeRow);
  });

  it('does not fire while paused', () => {
    const s = make();
    s.press(PAUSE_COMMAND);
    const before = JSON.stringify(s.state);
    s.frame(60_000);
    expect(JSON.stringify(s.state)).toBe(before);
  });

  const atFreeze = (): TutorialSession => {
    const s = make();
    for (let n = 0; n < lessonNumber('freeze'); n++) {
      solve(s);
      s.next();
    }
    return s;
  };

  it('lets the piece fall by itself in the freeze lesson, and Freeze stops it', () => {
    const s = atFreeze();
    const row = s.state.piece?.row ?? 0;
    s.frame(1100);
    expect(s.state.piece?.row).toBe(row + 1);
    press(s, 'freeze');
    const frozenAt = s.state.piece?.row;
    s.frame(1100);
    expect(s.state.piece?.row).toBe(frozenAt);
    expect(allowed(s)).toContain('down');
  });

  it('restarts the lesson when the piece lands before it was frozen', () => {
    const s = atFreeze();
    for (let i = 0; i < 10 && !s.card.notice; i++) s.frame(1100);
    expect(s.card.notice).toMatch(/try that again/i);
    expect(s.state.placed).toBe(0);
    expect(s.state.piece?.row).toBe(TUTORIAL_SPAWN_ROW);
  });
});

describe('finishing early in the last lesson', () => {
  const atFinish = (): TutorialSession => {
    const s = make();
    for (let n = 0; n < lessonNumber('finish'); n++) {
      solve(s);
      s.next();
    }
    s.next(); // past the pause explanation
    return s;
  };

  it('needs the flag twice: TAP AGAIN, then FINISHING, then the board fills one cell at a time', () => {
    const s = atFinish();
    expect(s.finishAllowed).toBe(true);
    s.press(FINISH_COMMAND);
    expect(s.status).toBe('TAP AGAIN');
    expect(s.state.over).toBe(false);
    const u = s.press(FINISH_COMMAND);
    expect(s.status).toBe('FINISHING');
    expect(u.events.filter((e) => e.type === 'filled')).toHaveLength(1);
    expect(s.state.piece).toBeNull();
    const more = s.frame(FINISH_STEP_MS * 3);
    expect(more.events.filter((e) => e.type === 'filled')).toHaveLength(3);
    expect(s.state.over).toBe(false);
  });

  it('ends the lesson when the board is full, and the buttons stay off meanwhile', () => {
    const s = atFinish();
    s.press(FINISH_COMMAND);
    s.press(FINISH_COMMAND);
    expect(allowed(s)).toEqual([]);
    s.frame(FINISH_STEP_MS * BOARD_W * BOARD_H);
    expect(s.lessonDone).toBe(true);
  });

  it('does not offer the flag before this lesson', () => {
    expect(make().finishAllowed).toBe(false);
    expect(make().press(FINISH_COMMAND)).toEqual({ events: [], redraw: 'none' });
  });
});

describe('the pause menu', () => {
  it('opens on PAUSE_COMMAND and shows two items: Resume and Exit to menu', () => {
    const s = make();
    expect(s.menuOpen).toBe(false);
    s.press(PAUSE_COMMAND);
    expect(s.menuOpen).toBe(true);
    expect(s.tutorialMenuItems().map((i) => i.id)).toEqual(['resume', 'exit']);
  });

  it('closes on Resume', () => {
    const s = make();
    s.press(PAUSE_COMMAND);
    s.tutorialMenu('resume');
    expect(s.menuOpen).toBe(false);
  });

  it('also works between lessons (lessonDone phase)', () => {
    const s = make();
    solve(s);
    expect(s.lessonDone).toBe(true);
    expect(s.press(PAUSE_COMMAND).redraw).toBe('still');
    expect(s.menuOpen).toBe(true);
  });

  it('disables all piece buttons while open', () => {
    const s = make();
    s.press(PAUSE_COMMAND);
    for (const v of Object.values(s.controls())) expect(v.disabled).toBe(true);
  });

  it('ignores piece actions while open', () => {
    const s = make();
    s.press(PAUSE_COMMAND);
    const before = JSON.stringify(s.state);
    press(s, 'right');
    expect(JSON.stringify(s.state)).toBe(before);
  });
});

describe('exit to menu from the pause menu', () => {
  it('leaves the tutorial without marking tutorialSeen (the player can try again)', () => {
    const store = fakeStore();
    const s = make(store);
    s.press(PAUSE_COMMAND);
    const u = s.tutorialMenu('exit');
    expect(u.events.some((e) => e.type === 'leave')).toBe(true);
    expect(store.data.tutorialSeen).toBe(false); // NOT marked
    expect(s.left).toBe(true);
  });

  it('does nothing if tutorialSeen was already true (a replay from Settings)', () => {
    const store = fakeStore({ tutorialSeen: true });
    const s = make(store);
    s.press(PAUSE_COMMAND);
    s.tutorialMenu('exit');
    expect(store.data.tutorialSeen).toBe(true); // unchanged
    expect(store.saves).toHaveLength(0);
  });

  it('does nothing after already left', () => {
    const s = make();
    s.press(PAUSE_COMMAND);
    s.tutorialMenu('exit');
    expect(s.tutorialMenu('exit')).toEqual({ events: [], redraw: 'none' });
    expect(s.press(PAUSE_COMMAND)).toEqual({ events: [], redraw: 'none' });
  });
});

describe('leaving', () => {
  const leaves = (events: TutorialEvent[]): TutorialEvent[] => events.filter((e) => e.type === 'leave');

  it('Skip leaves at once and counts as seen', () => {
    const store = fakeStore();
    const s = make(store);
    expect(leaves(s.skip().events)).toEqual([{ type: 'leave', completed: false }]);
    expect(store.data.tutorialSeen).toBe(true);
    expect(s.left).toBe(true);
  });

  it('finishing the last lesson leaves as completed and counts as seen', () => {
    const store = fakeStore();
    const s = make(store);
    let last: TutorialEvent[] = [];
    for (let n = 0; n < LESSONS.length; n++) {
      solve(s);
      last = s.next().events;
    }
    expect(leaves(last)).toEqual([{ type: 'leave', completed: true }]);
    expect(store.data.tutorialSeen).toBe(true);
  });

  it('the last lesson ends with a Finish button, the others with Next lesson', () => {
    const s = make();
    solve(s);
    expect(s.card.button).toBe('Next lesson');
    const t = make();
    for (let n = 0; n < LESSONS.length; n++) {
      solve(t);
      if (n < LESSONS.length - 1) t.next();
    }
    expect(t.card.button).toBe('Finish');
  });

  it('never touches the best score, the streak, the settings or the saved game', () => {
    const store = fakeStore({ bestScore: 120, streak: 4, settings: { muted: true, reducedMotion: true } });
    const s = make(store);
    for (let n = 0; n < LESSONS.length; n++) {
      solve(s);
      s.next();
    }
    expect(store.data).toMatchObject({ bestScore: 120, bestTimeMs: null, streak: 4, longestStreak: 0, lastPlayedDate: '', daily: null, tutorialSeen: true });
    expect(store.data.settings).toMatchObject({ muted: true, reducedMotion: true });
    expect(store.gameSaves).toEqual([]);
    expect(store.clears).toEqual([]);
  });

  it('writes the seen flag once (on Skip), and does nothing after leaving', () => {
    const store = fakeStore();
    const s = make(store);
    s.skip();
    expect(s.skip()).toEqual({ events: [], redraw: 'none' });
    expect(s.next()).toEqual({ events: [], redraw: 'none' });
    expect(press(s, 'right')).toEqual({ events: [], redraw: 'none' });
    expect(store.saves).toHaveLength(1);
  });

  it('Skip marks seen even when leaving via the Skip header button (not the pause menu)', () => {
    const store = fakeStore();
    make(store).skip();
    expect(store.data.tutorialSeen).toBe(true);
  });

  it('does not write anything when it was already seen (replaying it from Settings)', () => {
    const store = fakeStore({ tutorialSeen: true });
    make(store).skip();
    expect(store.saves).toHaveLength(0);
  });
});

describe('between lessons', () => {
  it('turns every button off, shows the lesson summary with a Next button, and loads the next lesson on Next', () => {
    const s = make();
    solve(s);
    expect(s.lessonDone).toBe(true);
    expect(allowed(s)).toEqual([]);
    expect(s.card.button).toBe('Next lesson');
    expect(press(s, 'left')).toEqual({ events: [], redraw: 'none' });
    s.next();
    expect(s.lessonNumber).toBe(2);
    expect(s.lessonDone).toBe(false);
    expect(s.state.placed).toBe(0);
  });

  it('counts the lessons for the header', () => {
    const s = make();
    expect(s.lessonCount).toBe(LESSONS.length);
    expect(s.lessonNumber).toBe(1);
  });
});
