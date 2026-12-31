// The tutorial's brain, with no Phaser: it plays one lesson at a time on a real board, lets through only the
// buttons the current step teaches, and moves on when the player has done the thing. Rules stay in core: every
// board change still goes through step() and every score through evaluate().
// Nothing here touches the player's saved game, best score or streak. The only thing it writes is "tutorial seen".
import { PENALTY_RULE, START_CHARGES } from '../../core/config';
import type { PenaltyRule } from '../../core/config';
import { cellAt, createGrid, setCell } from '../../core/board';
import { createGame, step } from '../../core/game';
import { refillQueues, setPieceKind } from '../../core/pieces';
import { evaluate } from '../../core/scoring';
import type { Action, Evaluation, GameState, Piece } from '../../core/types';
import type { Dictionary } from '../../core/words';
import type { StoredData } from '../../storage';
import { BUTTON_COMMANDS, controlStates } from './controls';
import type { Command, ControlId, ControlState } from './controls';
import { describeChange } from './events';
import type { ChangeEvent } from './events';
import { shovelPenaltyCaption } from './labels';
import type { MenuItem, MenuItemId, Redraw } from './session';
import { FINISH_STEP_MS } from './session';
import { SteerHold } from './steer';
import type { SteerDir } from './steer';
import { LESSONS, TUTORIAL_SPAWN_ROW } from './tutorialLessons';
import type { Lesson, Step, StepCheck, StepView } from './tutorialLessons';

/** The tutorial board is always the same: fixed seed, so the only letters are the ones a lesson names. */
const TUTORIAL_SEED = 2026;

/** Said when a piece lands where the step did not ask for it, just before the lesson starts again. */
const RETRY_NOTICE = "Not quite. Let's try that again.";

/** Only the part of storage the tutorial uses: it remembers that the player has seen it. */
export interface TutorialStore {
  load(): StoredData;
  save(data: StoredData): void;
}

export type TutorialEvent =
  | ChangeEvent
  /** The tutorial is over (finished or skipped): go back to the menu. */
  | { type: 'leave'; completed: boolean };

export interface TutorialUpdate {
  events: TutorialEvent[];
  redraw: Redraw;
}

export interface TutorialOptions {
  dict: Dictionary;
  store: TutorialStore;
  /** Defaults to the game's lessons. Tests pass their own, or the other penalty version. */
  lessons?: readonly Lesson[];
  /** Must match the rule the lessons were built for. Defaults to PENALTY_RULE. */
  penaltyRule?: PenaltyRule;
}

/** What the caption card shows. */
export interface CardModel {
  title: string;
  text: string;
  /** Shown instead of the title, in the warning colour, for one step after a slip. */
  notice: string | null;
  /** Label of the card's button, or null when the player has to act on the board instead. */
  button: string | null;
}

type Phase = 'step' | 'lessonDone' | 'left';

const NOTHING: TutorialUpdate = { events: [], redraw: 'none' };
const STILL: TutorialUpdate = { events: [], redraw: 'still' };

const CONTROL_IDS: readonly ControlId[] = ['vowel', 'consonant', 'reserve', 'filler', 'wildcard', 'freeze', 'shovel', 'left', 'down', 'right'];

/** Which button an action comes from, so a step can say which buttons it allows. Null for actions that have no button. */
function controlOf(action: Action): ControlId | null {
  switch (action.type) {
    case 'moveLeft':
      return 'left';
    case 'moveRight':
      return 'right';
    case 'drop':
      return 'down';
    case 'switch':
      return action.to;
    case 'wildcard':
    case 'reserve':
    case 'freeze':
      return action.type;
    default:
      return null;
  }
}

/** The lesson's starting position, built by hand from plain data. Core is not asked for anything it does not already do. */
export function lessonState(lesson: Lesson): GameState {
  const s = createGame(TUTORIAL_SEED);
  s.grid = createGrid();
  s.premium = s.premium.map((row) => row.map(() => 0));
  const top = s.grid.length - lesson.rows.length;
  lesson.rows.forEach((row, i) => {
    [...row].forEach((ch, col) => {
      if (ch === '.') setCell(s.grid, top + i, col, { kind: 'filler' });
      else if (ch !== '_') setCell(s.grid, top + i, col, { kind: 'letter', letter: ch });
    });
  });
  const premiumTop = s.premium.length - (lesson.premium?.length ?? 0);
  lesson.premium?.forEach((row, i) => {
    [...row].forEach((ch, col) => {
      const line = s.premium[premiumTop + i];
      if (line && (ch === '2' || ch === '3')) line[col] = Number(ch);
    });
  });
  s.vowelQueue = [...(lesson.vowels ?? [])];
  s.consonantQueue = [...(lesson.consonants ?? [])];
  refillQueues(s);
  s.charges = { ...START_CHARGES };
  const piece: Piece = { row: TUTORIAL_SPAWN_ROW, col: lesson.piece.col, kind: 'vowel', letter: null, left: [], fromReserve: false };
  setPieceKind(s, piece, lesson.piece.kind);
  s.piece = piece;
  return s;
}

export class TutorialSession {
  private readonly dict: Dictionary;
  private readonly store: TutorialStore;
  private readonly lessons: readonly Lesson[];
  private readonly rule: PenaltyRule;

  private lessonNo = 0;
  private stepNo = 0;
  private phase: Phase = 'step';
  private game: GameState;
  private evaluation: Evaluation;
  private notice: string | null = null;
  private isShovelArmed = false;
  /** Finish has been pressed once. There is no time limit in the tutorial: nothing here is a trap. */
  private isFinishArmed = false;
  private isFinishing = false;
  private isPaused = false;
  private sinceTick = 0;
  private sinceFill = 0;
  private readonly steer = new SteerHold();

  constructor(o: TutorialOptions) {
    this.dict = o.dict;
    this.store = o.store;
    this.lessons = o.lessons ?? LESSONS;
    this.rule = o.penaltyRule ?? PENALTY_RULE;
    this.game = lessonState(this.lessonAt(0));
    this.evaluation = this.evaluate(this.game);
    this.settleAhead();
  }

  // What the screen draws ------------------------------------------------------------------------------

  get state(): GameState {
    return this.game;
  }
  get evaluated(): Evaluation {
    return this.evaluation;
  }
  get shovelArmed(): boolean {
    return this.isShovelArmed;
  }
  get lessonNumber(): number {
    return this.lessonNo + 1;
  }
  get lessonCount(): number {
    return this.lessons.length;
  }
  /** The lesson is over, or the player has left: nothing on the board works any more. */
  get lessonDone(): boolean {
    return this.phase === 'lessonDone';
  }
  get left(): boolean {
    return this.phase === 'left';
  }
  get finishArmed(): boolean {
    return this.isFinishArmed;
  }
  get finishing(): boolean {
    return this.isFinishing;
  }
  /** True while the pause menu is open. */
  get menuOpen(): boolean {
    return this.isPaused;
  }
  /** The header's Finish flag works in this step. */
  get finishAllowed(): boolean {
    return this.allows('finish') && !this.isFinishing;
  }
  /** Cells to outline right now. Hidden while the pause menu is open. */
  get focus(): readonly { row: number; col: number }[] {
    return this.phase === 'step' && !this.isPaused ? (this.currentStep().focus ?? []) : [];
  }

  get score(): number {
    return this.evaluation.boardScore;
  }
  get shovelCaption(): string | null {
    return shovelPenaltyCaption(this.game.spent);
  }

  /** The short message in the header. */
  get status(): string {
    if (this.isFinishing) return 'FINISHING';
    if (this.isFinishArmed) return 'TAP AGAIN';
    if (this.isShovelArmed) return 'TAP A TILE';
    return '';
  }

  get card(): CardModel {
    const lesson = this.lessonAt(this.lessonNo);
    const view = this.view();
    const resolve = (t: Step['say']): string => (typeof t === 'function' ? t(view) : t);
    if (this.phase === 'lessonDone') {
      const last = this.lessonNo === this.lessons.length - 1;
      return { title: lesson.title, text: resolve(lesson.outro), notice: null, button: last ? 'Finish' : 'Next lesson' };
    }
    const step = this.currentStep();
    return { title: lesson.title, text: resolve(step.say), notice: this.notice, button: step.done ? null : 'Next' };
  }

  /** The look of all ten piece buttons: only the ones this step allows are live, and those are outlined. All off when paused. */
  controls(): Record<ControlId, ControlState> {
    if (this.isPaused) {
      const out = {} as Record<ControlId, ControlState>;
      for (const id of CONTROL_IDS) out[id] = { disabled: true };
      return out;
    }
    const base = controlStates(this.game, this.isShovelArmed);
    const out = {} as Record<ControlId, ControlState>;
    for (const id of CONTROL_IDS) {
      const allowed = this.allows(id) && !this.isFinishing;
      out[id] = { ...base[id], disabled: !allowed || base[id].disabled, on: allowed ? true : base[id].on };
    }
    return out;
  }

  /** The two-item pause menu: Resume and Exit to menu. */
  tutorialMenuItems(): MenuItem[] {
    return [
      { id: 'resume', label: 'Resume', armed: false },
      { id: 'exit', label: 'Exit to menu', armed: false },
    ];
  }

  /** A press on the tutorial pause-menu. Exit does not mark the tutorial as seen (the player can try again). */
  tutorialMenu(id: MenuItemId): TutorialUpdate {
    if (!this.isPaused) return NOTHING;
    if (id === 'resume') {
      this.isPaused = false;
      return STILL;
    }
    if (id === 'exit') {
      // Leave without marking tutorialSeen: the tutorial will start again on the next Classic tap.
      return this.leaveSilent();
    }
    return NOTHING;
  }

  // What the player does -------------------------------------------------------------------------------

  /** Left or right went down: one move, if the step allows it. A hold then repeats, and the fall waits. */
  steerDown(dir: SteerDir): TutorialUpdate {
    const update = this.press(dir === 'left' ? BUTTON_COMMANDS.left : BUTTON_COMMANDS.right);
    if (this.phase === 'step' && !this.isPaused && this.allows(dir)) this.steer.start(dir);
    return update;
  }

  steerUp(dir: SteerDir): void {
    this.steer.stop(dir);
  }

  press(command: Command): TutorialUpdate {
    if (this.phase === 'left') return NOTHING;
    // Pause works at any point (step or lesson-done), not during the fill-in.
    if (command.type === 'pause' && !this.isFinishing) {
      this.isPaused = !this.isPaused;
      this.steer.clear();
      return STILL;
    }
    if (this.phase !== 'step' || this.isFinishing || this.isPaused) return NOTHING;
    switch (command.type) {
      case 'action': {
        const id = controlOf(command.action);
        if (!id || !this.allows(id)) return NOTHING;
        this.isShovelArmed = false;
        this.notice = null;
        return this.run(command.action);
      }
      case 'shovel':
        if (!this.allows('shovel')) return NOTHING;
        this.isShovelArmed = !this.isShovelArmed;
        this.notice = null;
        this.settle([]);
        return STILL;
      case 'finish':
        return this.pressFinish();
      default:
        // Pause and restart have no place in a lesson.
        return NOTHING;
    }
  }

  /** A tap on a board cell. Only the shovel uses it, and only on the tile the step points at. */
  tapCell(row: number, col: number): TutorialUpdate {
    if (this.phase !== 'step' || !this.isShovelArmed || cellAt(this.game.grid, row, col) === null) return NOTHING;
    const focus = this.currentStep().focus;
    if (focus && !focus.some((f) => f.row === row && f.col === col)) return NOTHING;
    this.isShovelArmed = false;
    return this.run({ type: 'shovel', row, col });
  }

  /** The clock: gravity in the steps that ask for it, and the fill-in once Finish is confirmed. Paused while the menu is open. */
  frame(deltaMs: number): TutorialUpdate {
    if (this.phase !== 'step' || this.isPaused) return NOTHING;
    let update = NOTHING;
    if (this.isFinishing) {
      this.sinceFill += deltaMs;
      while (this.isFinishing && !this.game.over && this.sinceFill >= FINISH_STEP_MS) {
        this.sinceFill -= FINISH_STEP_MS;
        update = join(update, this.run({ type: 'fill' }));
      }
      return update;
    }
    const step = this.currentStep();
    // A step's own fallMs overrides the lesson default. The lesson default only applies to action steps (those with
    // a done check) so the player is never raced while reading a caption; the finish lesson intentionally has no
    // fallMs because gravity would fight the two-press flag mechanic.
    const fallMs = step.fallMs ?? (step.done !== undefined ? this.lessonAt(this.lessonNo).fallMs : undefined);
    if (fallMs !== undefined && !this.isShovelArmed) {
      if (this.steer.held) {
        const dir = this.steer.direction;
        if (dir && this.allows(dir)) {
          const action: Action = { type: dir === 'left' ? 'moveLeft' : 'moveRight' };
          for (let i = 0; i < this.steer.takeRepeats(deltaMs); i++) update = join(update, this.run(action));
        }
      } else {
        this.sinceTick += deltaMs;
        if (this.sinceTick >= fallMs) {
          this.sinceTick = 0;
          update = this.run({ type: 'tick' });
        }
      }
    }
    return update;
  }

  /** The Next button on the card: past a step that was only read, or on to the next lesson (or out, after the last). */
  next(): TutorialUpdate {
    if (this.phase === 'lessonDone') {
      if (this.lessonNo + 1 >= this.lessons.length) return this.leave(true);
      this.load(this.lessonNo + 1);
      return STILL;
    }
    if (this.phase === 'step' && !this.currentStep().done) {
      this.notice = null;
      this.advance();
      return STILL;
    }
    return NOTHING;
  }

  /** Skip the tutorial. Marks it as seen, so it will not start by itself again. */
  skip(): TutorialUpdate {
    return this.leave(false);
  }

  /** Leave to the main menu without marking the tutorial as seen (from the pause menu's Exit button). */
  exitToMenu(): TutorialUpdate {
    return this.leaveSilent();
  }

  // Inside ---------------------------------------------------------------------------------------------

  private lessonAt(i: number): Lesson {
    const lesson = this.lessons[i];
    if (!lesson) throw new Error(`No tutorial lesson ${i}`);
    return lesson;
  }

  private currentStep(): Step {
    const step = this.lessonAt(this.lessonNo).steps[this.stepNo];
    if (!step) throw new Error(`No step ${this.stepNo} in lesson ${this.lessonNo}`);
    return step;
  }

  private view(): StepView {
    return { state: this.game, evaluation: this.evaluation };
  }

  private evaluate(state: GameState): Evaluation {
    return evaluate(state, this.dict, { penaltyRule: this.rule });
  }

  private allows(id: ControlId | 'finish'): boolean {
    return this.phase === 'step' && this.currentStep().allow.includes(id);
  }

  /** Puts a lesson on the board from its start. */
  private load(index: number): void {
    this.lessonNo = index;
    this.stepNo = 0;
    this.phase = 'step';
    this.game = lessonState(this.lessonAt(index));
    this.evaluation = this.evaluate(this.game);
    this.isShovelArmed = false;
    this.isFinishArmed = false;
    this.isFinishing = false;
    this.sinceTick = 0;
    this.sinceFill = 0;
    this.steer.clear();
    this.notice = null;
    this.settleAhead();
  }

  private pressFinish(): TutorialUpdate {
    if (!this.allows('finish')) return NOTHING;
    this.notice = null;
    if (!this.isFinishArmed) {
      this.isFinishArmed = true;
      return STILL;
    }
    this.isFinishArmed = false;
    this.isFinishing = true;
    this.sinceFill = FINISH_STEP_MS;
    // The first filler goes in at once, like the real game, so the falling piece disappears when the player confirms.
    return this.frame(0);
  }

  /** Runs one action through core, then works out what changed and whether the step is done. */
  private run(action: Action): TutorialUpdate {
    const before = this.game;
    const previousWords = this.evaluation.words;
    const after = step(before, action);
    const evaluation = this.evaluate(after);
    const events: TutorialEvent[] = describeChange(before, after, action, previousWords, evaluation.words);
    // A piece that lands or switches starts again at the lesson's row, not at the top, so the action stays in view
    // below the caption card. (In a real game both put it back at the top.)
    if (after.piece && events.some((e) => e.type === 'landed' || e.type === 'switched')) after.piece.row = TUTORIAL_SPAWN_ROW;
    if (events.some((e) => e.type === 'landed')) this.sinceTick = 0;
    this.game = after;
    this.evaluation = evaluation;
    this.settle(events);
    return { events, redraw: 'animated' };
  }

  /** After a change: finish the step if it is done, or start the lesson again if a piece landed somewhere the step did not ask for. */
  private settle(events: readonly TutorialEvent[]): void {
    if (this.phase !== 'step') return;
    const step = this.currentStep();
    if (!step.done) return;
    if (step.done(this.check())) {
      this.advance();
    } else if (events.some((e) => e.type === 'landed')) {
      this.load(this.lessonNo);
      this.notice = RETRY_NOTICE;
    }
  }

  private check(): StepCheck {
    return { state: this.game, evaluation: this.evaluation, armed: this.isShovelArmed };
  }

  /** Moves to the next step, or ends the lesson after the last one. */
  private advance(): void {
    this.stepNo++;
    this.sinceTick = 0;
    this.isFinishArmed = false;
    if (this.stepNo >= this.lessonAt(this.lessonNo).steps.length) {
      this.phase = 'lessonDone';
      this.isShovelArmed = false;
      return;
    }
    this.settleAhead();
  }

  /** A step whose goal is already true when it starts (the piece is already in the right column) is skipped over. */
  private settleAhead(): void {
    const step = this.currentStep();
    if (step.done?.(this.check())) this.advance();
  }

  /** Leave and mark the tutorial as seen (skip or finish). The menu will not auto-start it again. */
  private leave(completed: boolean): TutorialUpdate {
    if (this.phase === 'left') return NOTHING;
    this.phase = 'left';
    const data = this.store.load();
    if (!data.tutorialSeen) this.store.save({ ...data, tutorialSeen: true });
    return { events: [{ type: 'leave', completed }], redraw: 'none' };
  }

  /** Leave without marking tutorialSeen (exit-to-menu from the pause menu). The tutorial will start again next time. */
  private leaveSilent(): TutorialUpdate {
    if (this.phase === 'left') return NOTHING;
    this.phase = 'left';
    return { events: [{ type: 'leave', completed: false }], redraw: 'none' };
  }
}

const RANK: Record<Redraw, number> = { none: 0, still: 1, animated: 2 };

function join(a: TutorialUpdate, b: TutorialUpdate): TutorialUpdate {
  return { events: [...a.events, ...b.events], redraw: RANK[a.redraw] >= RANK[b.redraw] ? a.redraw : b.redraw };
}