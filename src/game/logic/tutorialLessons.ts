// The tutorial, as plain data: a list of lessons, each a small scripted board with a few steps.
// To change what a lesson teaches, edit its entry; to drop a feature, delete its entry (nothing else refers to it).
// Every number shown to the player is read from the real scoring, so a rule change cannot leave the text wrong.
// The penalty lessons come in two versions (see PENALTY_RULE in core/config.ts); `buildLessons(rule)` makes either one.
import { BOARD_H, FREEZE_TICKS, LOOK_AHEAD, PENALTY_RULE, SHOVEL_COST, letterValue } from '../../core/config';
import type { PenaltyRule } from '../../core/config';
import { cellAt } from '../../core/board';
import type { Evaluation, GameState } from '../../core/types';
import type { ControlId } from './controls';

/** Row where a tutorial piece appears and restarts. The caption card covers the rows above it, so the action stays below. */
export const TUTORIAL_SPAWN_ROW = 4;
/** Most rows of board a lesson may draw: the piece needs the free rows above them to sit in. */
export const MAX_LESSON_ROWS = BOARD_H - TUTORIAL_SPAWN_ROW - 1;
/** Longest caption that fits on the card next to its button (checked by a test while every lesson is played). */
export const MAX_CAPTION_CHARS = 160;

/** A button that works in a step: one of the ten piece buttons, or the Finish flag in the header. */
export type Allow = ControlId | 'finish';

export interface Cellpos {
  row: number;
  col: number;
}

/** What a caption can read: the board and its real score. */
export interface StepView {
  state: GameState;
  evaluation: Evaluation;
}

/** What a step's `done` can read. `armed`: the shovel is waiting for a tile. */
export interface StepCheck extends StepView {
  armed: boolean;
}

export type Text = string | ((view: StepView) => string);

export interface Step {
  say: Text;
  /** The buttons that work in this step. The rest are dimmed, so the player can only do what is being taught. */
  allow: readonly Allow[];
  /** Cells outlined on the board (a target to aim at, or a tile to tap). */
  focus?: readonly Cellpos[];
  /** The piece falls by itself during this step, one row per this many milliseconds. Otherwise only the Down button moves it. */
  fallMs?: number;
  /** The step is finished when this is true. Without it the step is only read, and the player presses Next. */
  done?: (check: StepCheck) => boolean;
}

export interface Lesson {
  id: string;
  title: string;
  /** The bottom rows of the board, top one first. A letter, `.` for a filler, `_` for empty. Shorter rows are padded with empty cells. */
  rows: readonly string[];
  /** Same shape as `rows`: `2` or `3` for a premium square, anything else for none. */
  premium?: readonly string[];
  /** The first piece. The next pieces start as its type, then as whatever the player chooses. */
  piece: { kind: 'vowel' | 'consonant' | 'filler'; col: number };
  /** The letters that will come up, in order. Anything after them is drawn at random from a fixed seed. */
  vowels?: readonly string[];
  consonants?: readonly string[];
  steps: readonly Step[];
  /**
   * Default fall interval in milliseconds for all action steps in this lesson (those with a `done` check).
   * Gives gravity without requiring the player to press Down, so the game feels alive rather than turn-based.
   * Read-only steps (no `done`) are not affected; each step can still override with its own `fallMs`.
   * Leave undefined for lessons where gravity would fight the main action (e.g. the finish-flag lesson).
   */
  fallMs?: number;
  /** Said when the last step is done, with a Next button. */
  outro: Text;
}

const BOTTOM = BOARD_H - 1;

/** "+5", "-4" or "0". */
export const signed = (n: number): string => (n > 0 ? `+${n}` : n < 0 ? `-${Math.abs(n)}` : '0');

const filled = (c: StepCheck, row: number, col: number): boolean => cellAt(c.state.grid, row, col) !== null;

/** Slide the piece to a column. Only left and right work, and the target is outlined. */
const moveTo = (row: number, col: number, say: Text): Step => ({
  say,
  allow: ['left', 'right'],
  focus: [{ row, col }],
  done: (c) => c.state.piece?.col === col,
});

/** Drop the piece into a cell. Left and right still work so the player can correct a slip; landing anywhere else restarts the lesson. */
const dropInto = (row: number, col: number, say: Text): Step => ({
  say,
  allow: ['left', 'right', 'down'],
  focus: [{ row, col }],
  done: (c) => filled(c, row, col),
});

/** The explanations that depend on how bad runs are totalled. This is the only place the two versions differ. */
const RULE_TEXT: Record<PenaltyRule, { start: Text; outro: Text }> = {
  perRun: {
    start: (v) => `These E's already make two pairs, across and down, and cost ${-v.evaluation.boardScore}. Slide the E above the marked square.`,
    outro: (v) => `Now it is four pairs, each charged: ${signed(v.evaluation.boardScore)}. A letter in a bad run across and down is paid for twice.`,
  },
  perLetter: {
    start: (v) => `These three E's are red, so each costs its points: ${signed(v.evaluation.boardScore)}. Slide the E above the marked square.`,
    outro: (v) => `Now four red letters, each charged once: ${signed(v.evaluation.boardScore)}. A letter is never charged twice, even across and down.`,
  },
};

export function buildLessons(rule: PenaltyRule = PENALTY_RULE): Lesson[] {
  return [
    {
      id: 'move',
      title: 'Move and drop',
      rows: [],
      piece: { kind: 'vowel', col: 1 },
      vowels: ['A', 'E', 'I', 'O'],
      fallMs: 1500,
      steps: [
        moveTo(BOTTOM, 5, 'A piece is falling slowly. Press Right, or swipe right on the board, to slide it above the marked square.'),
        dropInto(BOTTOM, 5, 'Press Down or swipe down to drop it one row, or wait and gravity will do it. It stops on the floor or another tile.'),
      ],
      outro: 'One swipe is one step. Hold left or right to keep moving: the piece waits until you let go. With a keyboard, use the arrow keys and Space.',
    },
    {
      id: 'switch',
      title: 'Switch the piece',
      rows: [],
      piece: { kind: 'vowel', col: 3 },
      vowels: ['A', 'E', 'I', 'O'],
      consonants: ['T', 'R', 'N', 'S'],
      fallMs: 1500,
      steps: [
        {
          say: 'This piece is a vowel. The first two buttons show the next vowel and the next consonant. Press the consonant to swap.',
          allow: ['consonant'],
          done: (c) => c.state.piece?.kind === 'consonant',
        },
        {
          say: 'The vowel is greyed out now: for one piece you cannot go back to a type you have left. Press the dark block for a wall.',
          allow: ['filler'],
          done: (c) => c.state.piece?.kind === 'filler',
        },
        { say: 'The next piece starts as the last type you chose. In a real game, switching also restarts the drop from the top.', allow: [] },
      ],
      outro: 'You can switch as often as you like, but only once per type. Choose before you drop.',
    },
    {
      id: 'walls',
      title: 'Walls close words',
      rows: ['CAT_'],
      piece: { kind: 'filler', col: 5 },
      fallMs: 1500,
      steps: [
        {
          say: (v) => `CAT is a real word, so it is yellow. But nothing closes it on the right yet, so it scores ${v.evaluation.boardScore}.`,
          allow: [],
        },
        moveTo(BOTTOM, 3, 'This piece is a filler: a wall. Slide it above the marked square, right after the T.'),
        dropInto(BOTTOM, 3, 'Drop it.'),
      ],
      outro: (v) => `Closed! A wall is the edge of the board or a filler. CAT turns green and scores ${signed(v.evaluation.boardScore)}.`,
    },
    {
      id: 'pending',
      title: 'Mistake, pending, scored',
      rows: ['C___'],
      piece: { kind: 'vowel', col: 4 },
      vowels: ['A', 'E', 'I', 'O'],
      consonants: ['T', 'R', 'N', 'S'],
      fallMs: 1500,
      steps: [
        moveTo(BOTTOM, 1, 'Build CAT. Slide this A above the marked square, next to the C.'),
        dropInto(BOTTOM, 1, 'Drop it.'),
        {
          say: (v) => `C and A side by side are not a word yet, so their letters cost points (red): ${signed(v.evaluation.boardScore)}. Press the T.`,
          allow: ['consonant'],
          done: (c) => c.state.piece?.kind === 'consonant' && c.state.piece.letter === 'T',
        },
        moveTo(BOTTOM, 2, 'Slide the T above the marked square, after the A.'),
        dropInto(BOTTOM, 2, 'Drop it.'),
        {
          say: (v) => `CAT is a word, so the cost is gone. It is yellow: pending, not scored (${signed(v.evaluation.boardScore)}). It needs a wall: press the dark block.`,
          allow: ['filler'],
          done: (c) => c.state.piece?.kind === 'filler',
        },
        dropInto(BOTTOM, 3, 'Slide the filler above the marked square and drop it.'),
      ],
      outro: (v) => `Closed! CAT is green and scores ${signed(v.evaluation.boardScore)}. Red costs points, yellow waits for a wall, green has scored.`,
    },
    {
      id: 'several',
      title: 'Several mistakes',
      rows: ['E_', 'EE'],
      piece: { kind: 'vowel', col: 4 },
      vowels: ['E', 'E', 'E', 'E'],
      fallMs: 1500,
      steps: [moveTo(BOTTOM - 1, 1, RULE_TEXT[rule].start), dropInto(BOTTOM - 1, 1, 'Drop it.')],
      outro: RULE_TEXT[rule].outro,
    },
    {
      id: 'premium',
      title: 'Premium squares',
      rows: ['DO_.'],
      premium: ['__2_'],
      piece: { kind: 'consonant', col: 5 },
      consonants: ['G', 'T', 'R', 'N'],
      fallMs: 1500,
      steps: [moveTo(BOTTOM, 2, 'This G finishes DOG. Slide it above the marked square: a ×2 premium square.'), dropInto(BOTTOM, 2, 'Drop it.')],
      outro: (v) => `DOG closed: (${letterValue('D')} + ${letterValue('O')} + ${letterValue('G')}) × 2 = ${v.evaluation.boardScore}. A premium square multiplies the whole word, never a mistake.`,
    },
    {
      id: 'wildcard',
      title: 'Wildcard',
      rows: ['CA_.'],
      piece: { kind: 'vowel', col: 5 },
      vowels: ['U', 'I', 'U', 'I'],
      fallMs: 1500,
      steps: [
        { say: 'A U would make CAU, which is not a word. Press the question mark to turn the piece into a blank that fits any letter.', allow: ['wildcard'], done: (c) => c.state.piece?.kind === 'wildcard' },
        moveTo(BOTTOM, 2, 'Slide it above the marked square.'),
        { ...dropInto(BOTTOM, 2, 'Drop it.'), done: (c) => cellAt(c.state.grid, BOTTOM, 2)?.kind === 'letter' },
      ],
      outro: (v) => `The blank completes any word it can (CAT, CAB, CAN...) but is worth 0, so CA? scores ${signed(v.evaluation.boardScore)}. Wildcards left: ${v.state.charges.wildcard}.`,
    },
    {
      id: 'reserve',
      title: 'Look ahead and reserve',
      rows: [],
      piece: { kind: 'vowel', col: 3 },
      vowels: ['A', 'E', 'I', 'O', 'U', 'A', 'E', 'I'],
      consonants: ['T', 'R', 'N', 'S', 'L', 'D', 'C'],
      fallMs: 1500,
      steps: [
        { say: `The column on the right shows what comes next: ${LOOK_AHEAD} consonants on top, ${LOOK_AHEAD} vowels below. The lit one is the letter on the button.`, allow: [] },
        { say: 'Press Reserve to keep this A for later. The next vowel falls in its place.', allow: ['reserve'], done: (c) => c.state.reserve !== null },
        dropInto(BOTTOM, 2, 'The A has to wait until something has landed. Drop this E on the marked square.'),
        { say: 'Now the A is ready. Press it to swap it in.', allow: ['reserve'], done: (c) => c.state.piece?.fromReserve === true },
        // Two columns away from the E, so the two letters do not make a bad run.
        dropInto(BOTTOM, 5, 'A piece from the reserve must be placed, so the other blocks are off. Drop the A on the marked square.'),
      ],
      outro: 'The reserve is empty again. It can hold any letter or a filler until you need it.',
    },
    {
      id: 'freeze',
      title: 'Freeze',
      rows: [],
      piece: { kind: 'vowel', col: 3 },
      vowels: ['A', 'E', 'I', 'O'],
      steps: [
        { say: 'This piece falls by itself. Press the snowflake before it lands.', allow: ['freeze'], fallMs: 1100, done: (c) => c.state.freezeTicksLeft > 0 },
        { say: 'Frozen: the fall is paused for a few steps. You can still slide the piece and press Down to place it.', allow: ['left', 'right', 'down'], fallMs: 1100, done: (c) => c.state.placed >= 1 },
      ],
      outro: `Freeze gives you time to think, not extra moves. It skips the next ${FREEZE_TICKS} falls.`,
    },
    {
      id: 'shovel',
      title: 'Shovel',
      rows: ['CAZ.'],
      piece: { kind: 'consonant', col: 5 },
      consonants: ['T', 'R', 'N', 'S'],
      fallMs: 1500,
      steps: [
        {
          say: (v) => `CAZ is not a word, so it costs ${-v.evaluation.boardScore}. The shovel removes any tile for ${SHOVEL_COST} points. Press it.`,
          allow: ['shovel'],
          done: (c) => c.armed,
        },
        { say: 'Now tap the Z.', allow: ['shovel'], focus: [{ row: BOTTOM, col: 2 }], done: (c) => c.state.spent > 0 },
        moveTo(BOTTOM, 2, 'The Z is gone, and the cost shows beside your score. Slide the T above the gap.'),
        dropInto(BOTTOM, 2, 'Drop it.'),
      ],
      outro: (v) => `CAT closed for ${signed(v.evaluation.boardScore)}, minus ${v.state.spent} for the shovel: ${signed(v.evaluation.score)} in all. Dig only when a mistake costs more.`,
    },
    {
      id: 'finish',
      title: 'Pause and finish',
      rows: ['CAT_'],
      piece: { kind: 'vowel', col: 5 },
      vowels: ['A', 'E', 'I', 'O'],
      steps: [
        { say: 'The pause button (top right) opens a menu: resume, exit and continue later, end the game, or change the settings.', allow: [] },
        { say: 'To end a game early, press the flag at the top twice. Every empty cell fills with a free filler.', allow: ['finish'], done: (c) => c.state.over },
      ],
      outro: (v) => `The filler closed CAT: ${signed(v.evaluation.boardScore)}. Your score is saved if it beats your best. You are ready to play!`,
    },
  ];
}

/** The lessons the game uses: the current penalty rule's version. */
export const LESSONS: readonly Lesson[] = buildLessons();
