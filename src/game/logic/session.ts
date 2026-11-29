// The play screen's brain, with no Phaser: the pause menu, the armed shovel, the confirmations, finishing early,
// gravity timing, game over, and the saved game in progress. Play.ts forwards input and the clock to a
// PlaySession and draws what it returns. Rules stay in core: every board change still goes through step().
import { FALL_INTERVAL_MS } from '../../core/config';
import { createGame, step } from '../../core/game';
import { evaluate } from '../../core/scoring';
import type { Action, Evaluation, GameState } from '../../core/types';
import type { Dictionary } from '../../core/words';
import type { ModeId, SavedGame, Settings, StoredData } from '../../storage';
import { controlStates } from './controls';
import type { Command, ControlId, ControlState } from './controls';
import { describeChange } from './events';
import type { ChangeEvent } from './events';
import { shovelPenaltyCaption } from './labels';
import { restorableGame, toSavedGame } from './saves';
import { changeSetting, settingLabel } from './settings';

/** Lets the last landing animation play before the Game Over screen replaces the board. */
export const GAME_OVER_DELAY_MS = 700;
/** The same wait with reduced motion: nothing animates, but the final board is still seen for a moment. */
export const GAME_OVER_DELAY_REDUCED_MS = 300;
/** Restart and Finish must be pressed twice within this time, so a stray tap cannot throw the game away. */
export const RESTART_CONFIRM_MS = 2000;
/** Time between two fill-in fillers when finishing early. Much faster than a falling piece, so it reads as "wrapping up". */
export const FINISH_STEP_MS = 30;

/** Where best scores, settings and the game in progress are kept. `src/storage` fits this; tests pass a fake. */
export interface Store {
  load(): StoredData;
  save(data: StoredData): void;
  loadGame(mode: ModeId): SavedGame | null;
  saveGame(mode: ModeId, game: SavedGame): void;
  clearGame(mode: ModeId): void;
}

export interface SessionOptions {
  dict: Dictionary;
  store: Store;
  seed: number;
  /** Which saved game slot this game uses. Defaults to Classic. */
  mode?: ModeId;
  /** Continue the saved game for this mode, if there is a usable one. Otherwise (or if false) a new game starts and the saved one is thrown away. */
  resume?: boolean;
  /** Milliseconds between gravity ticks. Defaults to the game's fixed FALL_INTERVAL_MS. */
  fallIntervalMs?: number;
}

export interface GameOverResult {
  score: number;
  best: number;
  newBest: boolean;
}

export type SessionEvent =
  | ChangeEvent
  /** The game just ended: play the game over sound. */
  | { type: 'gameOver' }
  /** The short pause after game over is finished: show the Game Over screen. */
  | ({ type: 'showGameOver' } & GameOverResult)
  /** The restart was confirmed: start a fresh game. */
  | { type: 'restart' }
  /** Exit to menu was pressed (the game has been saved): go back to the main menu. */
  | { type: 'exitToMenu' }
  /** How to play was pressed in the pause menu: show the instructions on top of the game. */
  | { type: 'instructions' }
  /** Tutorial was pressed in the pause menu (the game has been saved): leave the game and start the tutorial. */
  | { type: 'startTutorial' }
  /** Sound or Motion changed: apply it (mute the audio, change the animations). */
  | { type: 'settingsChanged' };

/** How much of the screen to redraw. 'animated' lets the score count up. */
export type Redraw = 'none' | 'still' | 'animated';

export interface Update {
  events: SessionEvent[];
  redraw: Redraw;
}

/** What the header shows. */
export interface HudModel {
  /** The main score: what is on the board. */
  score: number;
  /** "(-10)", or null until the shovel has been used. */
  shovelCaption: string | null;
  /** The pause button is drawn selected. Not while the shovel is armed: then the game is stopped for the shovel. */
  pauseOn: boolean;
  /** The pause menu is open: the board and score are drawn faded, and Restart and Finish are switched off. */
  faded: boolean;
  status: string;
}

export type MenuItemId = 'resume' | 'exit' | 'finish' | 'instructions' | 'tutorial' | 'sound' | 'motion';

/** One button of the pause menu. The list is in reading order, two per row. */
export interface MenuItem {
  id: MenuItemId;
  label: string;
  /** The button is waiting for its confirming second press. */
  armed: boolean;
}

/** What a second press is needed for. */
type Confirm = 'restart' | 'finish';

const NOTHING: Update = { events: [], redraw: 'none' };
const STILL: Update = { events: [], redraw: 'still' };
const RANK: Record<Redraw, number> = { none: 0, still: 1, animated: 2 };

const merge = (a: Update, b: Update): Update => ({
  events: [...a.events, ...b.events],
  redraw: RANK[a.redraw] >= RANK[b.redraw] ? a.redraw : b.redraw,
});

export class PlaySession {
  private readonly dict: Dictionary;
  private readonly store: Store;
  private readonly fallIntervalMs: number;
  private readonly mode: ModeId;

  private game: GameState;
  private evaluation: Evaluation;
  private current: Settings;
  private isPaused = false;
  private isShovelArmed = false;
  /** A continued game waits for the first touch, so the piece does not fall while the player is still getting ready. */
  private isWaiting = false;
  private confirming: Confirm | null = null;
  private isFinishing = false;
  private isEnding = false;
  /** Milliseconds since the last gravity tick. */
  private sinceTick = 0;
  private sinceFill = 0;
  private confirmLeftMs = 0;
  private endingLeftMs = 0;
  private result: GameOverResult | null = null;

  constructor(o: SessionOptions) {
    this.dict = o.dict;
    this.store = o.store;
    this.fallIntervalMs = o.fallIntervalMs ?? FALL_INTERVAL_MS;
    this.mode = o.mode ?? 'classic';
    this.current = o.store.load().settings;
    const saved = o.resume ? restorableGame(o.store.loadGame(this.mode)) : null;
    if (saved) {
      this.game = saved;
      this.isWaiting = true;
    } else {
      this.game = createGame(o.seed);
      // A new game replaces whatever was saved, so it can no longer be continued.
      o.store.clearGame(this.mode);
    }
    this.evaluation = evaluate(this.game, this.dict);
  }

  get state(): GameState {
    return this.game;
  }
  get evaluated(): Evaluation {
    return this.evaluation;
  }
  /** The game is stopped: the pause menu is open, or the shovel is waiting for a tile. */
  get paused(): boolean {
    return this.isPaused;
  }
  /** The pause menu is showing. */
  get menuOpen(): boolean {
    return this.isPaused && !this.isShovelArmed;
  }
  get shovelArmed(): boolean {
    return this.isShovelArmed;
  }
  /** Restart has been pressed once and waits for the second press. */
  get restartArmed(): boolean {
    return this.confirming === 'restart';
  }
  /** Finish has been pressed once and waits for the second press. */
  get finishArmed(): boolean {
    return this.confirming === 'finish';
  }
  /** The board is being filled in because the player ended the game early. */
  get finishing(): boolean {
    return this.isFinishing;
  }
  /** A continued game that has not been touched yet. */
  get waiting(): boolean {
    return this.isWaiting;
  }
  /** True from game over until the Game Over screen is shown. */
  get ending(): boolean {
    return this.isEnding;
  }
  get settings(): Settings {
    return this.current;
  }

  /** Gravity. Time is measured by the caller and sent to core as 'tick' actions, so core never reads a clock. */
  frame(deltaMs: number): Update {
    let update = NOTHING;

    // The confirmation runs on its own clock: pausing the game does not extend it.
    if (this.confirming) {
      this.confirmLeftMs -= deltaMs;
      if (this.confirmLeftMs <= 0) {
        this.confirming = null;
        update = STILL;
      }
    }

    if (this.isEnding) {
      this.endingLeftMs -= deltaMs;
      if (this.endingLeftMs <= 0 && this.result) {
        const event: SessionEvent = { type: 'showGameOver', ...this.result };
        this.result = null; // so the screen is only requested once
        update = merge(update, { events: [event], redraw: 'none' });
      }
    } else if (this.isFinishing) {
      this.sinceFill += deltaMs;
      update = merge(update, this.fill());
    } else if (!this.isPaused && !this.isWaiting && !this.game.over) {
      this.sinceTick += deltaMs;
      // At most one tick per frame, even after a long frame (a backgrounded tab): no catching up in a burst.
      if (this.sinceTick >= this.fallIntervalMs) {
        this.sinceTick = 0;
        update = merge(update, this.apply({ type: 'tick' }));
      }
    }
    return update;
  }

  /** A player action. While the pause menu is open the game buttons are ignored; otherwise it also ends a shovel selection. */
  act(action: Action): Update {
    if (this.locked() || this.menuOpen) return NOTHING;
    this.isPaused = false;
    this.isShovelArmed = false;
    this.isWaiting = false;
    return this.apply(action);
  }

  /** Opens or closes the pause menu. Pressing it while the shovel is armed just cancels the shovel. */
  togglePause(): Update {
    if (this.locked()) return NOTHING;
    if (this.isShovelArmed) {
      this.isShovelArmed = false;
      this.isPaused = false;
    } else {
      this.isPaused = !this.isPaused;
    }
    // Closing the menu starts the game; a continued game that was waiting no longer needs to.
    if (!this.isPaused) this.isWaiting = false;
    return STILL;
  }

  toggleShovel(): Update {
    if (this.locked() || this.menuOpen) return NOTHING;
    this.isShovelArmed = !this.isShovelArmed;
    // Arming the shovel pauses the game; cancelling it resumes.
    this.isPaused = this.isShovelArmed;
    this.isWaiting = false;
    return STILL;
  }

  /** A tap on a board cell. Only does something while the shovel is armed and the cell holds a tile (or, on a continued game, it starts the game). */
  tapCell(row: number, col: number): Update {
    if (this.locked() || this.menuOpen) return NOTHING;
    if (this.isWaiting && !this.isShovelArmed) {
      this.isWaiting = false;
      return STILL;
    }
    if (!this.isShovelArmed) return NOTHING;
    // Tapping an empty cell keeps the shovel armed so the player can try again.
    if (!this.game.grid[row]?.[col]) return NOTHING;
    this.isShovelArmed = false;
    this.isPaused = false;
    return this.apply({ type: 'shovel', row, col });
  }

  /** The first press arms the restart; a second press within RESTART_CONFIRM_MS confirms it. */
  restart(): Update {
    if (this.menuOpen) return NOTHING;
    if (this.confirming === 'restart') {
      this.confirming = null;
      this.store.clearGame(this.mode);
      return { events: [{ type: 'restart' }], redraw: 'none' };
    }
    return this.arm('restart');
  }

  /** End the game now: the first press arms it, the second starts the fill-in. Same as End game in the pause menu. */
  endGame(): Update {
    if (this.menuOpen) return NOTHING;
    return this.requestFinish();
  }

  /** Runs whatever a button or key asked for. */
  press(command: Command): Update {
    switch (command.type) {
      case 'action':
        return this.act(command.action);
      case 'pause':
        return this.togglePause();
      case 'shovel':
        return this.toggleShovel();
      case 'restart':
        return this.restart();
      case 'finish':
        return this.endGame();
    }
  }

  /** The seven buttons of the pause menu and what they say right now. */
  menuItems(): MenuItem[] {
    const finishArmed = this.finishArmed;
    return [
      { id: 'resume', label: 'Resume', armed: false },
      { id: 'exit', label: 'Exit to menu', armed: false },
      { id: 'finish', label: finishArmed ? 'Tap again' : 'End game', armed: finishArmed },
      { id: 'instructions', label: 'How to play', armed: false },
      { id: 'tutorial', label: 'Tutorial', armed: false },
      { id: 'sound', label: settingLabel('muted', this.current), armed: false },
      { id: 'motion', label: settingLabel('reducedMotion', this.current), armed: false },
    ];
  }

  /** A press on a pause menu button. Ignored unless the menu is open. */
  menu(id: MenuItemId): Update {
    if (!this.menuOpen || this.locked()) return NOTHING;
    switch (id) {
      case 'resume':
        return this.togglePause();
      case 'exit':
        return this.leaveSaved('exitToMenu');
      case 'tutorial':
        return this.leaveSaved('startTutorial');
      case 'finish':
        return this.requestFinish();
      case 'instructions':
        return { events: [{ type: 'instructions' }], redraw: 'none' };
      case 'sound':
        return this.change('muted');
      case 'motion':
        return this.change('reducedMotion');
    }
  }

  /** The look of all ten piece buttons right now. */
  controls(): Record<ControlId, ControlState> {
    return controlStates(this.game, this.isShovelArmed);
  }

  hud(): HudModel {
    return {
      score: this.evaluation.boardScore,
      shovelCaption: shovelPenaltyCaption(this.game.spent),
      pauseOn: this.menuOpen,
      faded: this.menuOpen,
      status: this.status(),
    };
  }

  /** The short message in the header. The most urgent one wins. */
  status(): string {
    if (this.confirming) return 'TAP AGAIN';
    if (this.isFinishing) return 'FINISHING';
    if (this.isShovelArmed) return 'TAP A TILE';
    if (this.isPaused) return 'PAUSED';
    if (this.isWaiting) return 'TAP TO RESUME';
    if (this.game.freezeTicksLeft > 0) return 'FROZEN';
    return '';
  }

  /** Input is ignored once the game is over, while the board fills in, and during the wait before the Game Over screen. */
  private locked(): boolean {
    return this.isEnding || this.isFinishing || this.game.over;
  }

  /** Arms a confirmation. Arming one cancels the other, so a tap on Finish can never confirm a Restart. */
  private arm(what: Confirm): Update {
    this.confirming = what;
    this.confirmLeftMs = RESTART_CONFIRM_MS;
    return STILL;
  }

  private requestFinish(): Update {
    if (this.locked()) return NOTHING;
    if (this.confirming !== 'finish') return this.arm('finish');
    this.confirming = null;
    this.isFinishing = true;
    this.isPaused = false;
    this.isShovelArmed = false;
    this.isWaiting = false;
    // The first filler goes in at once, so the falling piece disappears the moment the player confirms.
    this.sinceFill = FINISH_STEP_MS;
    return this.fill();
  }

  /**
   * Puts in the fillers that are due, one per FINISH_STEP_MS. Reduced motion does not change this: the fill-in is
   * what tells the player the game is ending, and testing showed it feels wrong when the board just fills at once.
   * Each one goes through core, so words that close are scored and announced like any other.
   */
  private fill(): Update {
    let update = NOTHING;
    while (!this.game.over && this.sinceFill >= FINISH_STEP_MS) {
      this.sinceFill -= FINISH_STEP_MS;
      update = merge(update, this.apply({ type: 'fill' }));
    }
    return update;
  }

  /**
   * Leaving from the pause menu, to the main menu or on to the tutorial: the game is saved so it can be continued
   * (a game with no landed piece is not worth saving). The tutorial never touches the save, so Continue is still there after it.
   */
  private leaveSaved(event: 'exitToMenu' | 'startTutorial'): Update {
    if (this.game.placed > 0) this.autosave();
    else this.store.clearGame(this.mode);
    return { events: [{ type: event }], redraw: 'none' };
  }

  private change(key: keyof Settings): Update {
    this.current = changeSetting(this.store, key);
    return { events: [{ type: 'settingsChanged' }], redraw: 'still' };
  }

  /** Runs one action through core, then works out what changed. */
  private apply(action: Action): Update {
    const before = this.game;
    const previousWords = this.evaluation.words;
    this.game = step(before, action);
    this.evaluation = evaluate(this.game, this.dict);
    const events: SessionEvent[] = describeChange(before, this.game, action, previousWords, this.evaluation.words);

    // A landing gives the next piece a full interval before its first step; switching restarts the drop from the top.
    if (events.some((e) => e.type === 'landed' || e.type === 'switched')) this.sinceTick = 0;
    if (this.game.over) events.push(...this.conclude());
    // Saving after each landing and each shovel means a closed tab or a dead battery costs at most one piece.
    else if (events.some((e) => e.type === 'landed' || e.type === 'shoveled')) this.autosave();
    return { events, redraw: 'animated' };
  }

  private autosave(): void {
    this.store.saveGame(this.mode, toSavedGame(this.game, this.evaluation.score));
  }

  /** Saves a new best score (never a lower one), forgets the saved game, and starts the wait before the Game Over screen. */
  private conclude(): SessionEvent[] {
    this.isEnding = true;
    this.isFinishing = false;
    this.endingLeftMs = this.current.reducedMotion ? GAME_OVER_DELAY_REDUCED_MS : GAME_OVER_DELAY_MS;
    const score = this.evaluation.score;
    const stored = this.store.load();
    const newBest = score > stored.bestScore;
    if (newBest) this.store.save({ ...stored, bestScore: score });
    this.store.clearGame(this.mode);
    this.result = { score, best: Math.max(score, stored.bestScore), newBest };
    return [{ type: 'gameOver' }];
  }
}
