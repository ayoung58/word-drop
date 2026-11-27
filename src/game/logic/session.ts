// The play screen's brain, with no Phaser: pause, the armed shovel, the restart confirmation, gravity timing
// and game over. Play.ts forwards input and the clock to a PlaySession and draws what it returns.
// Rules stay in core: every board change still goes through step().
import { FALL_INTERVAL_MS } from '../../core/config';
import { createGame, step } from '../../core/game';
import { evaluate } from '../../core/scoring';
import type { Action, Evaluation, GameState } from '../../core/types';
import type { Dictionary } from '../../core/words';
import type { StoredData } from '../../storage';
import { controlStates } from './controls';
import type { Command, ControlId, ControlState } from './controls';
import { describeChange } from './events';
import type { ChangeEvent } from './events';
import { shovelPenaltyCaption } from './labels';

/** Lets the last landing animation play before the Game Over screen replaces the board. */
export const GAME_OVER_DELAY_MS = 700;
/** The restart button must be pressed twice within this time, so a stray tap cannot throw the game away. */
export const RESTART_CONFIRM_MS = 2000;

/** Where best scores are kept. `src/storage` fits this; tests pass a fake. */
export interface Store {
  load(): StoredData;
  save(data: StoredData): void;
}

export interface SessionOptions {
  dict: Dictionary;
  store: Store;
  seed: number;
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
  | { type: 'restart' };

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
  status: string;
}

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

  private game: GameState;
  private evaluation: Evaluation;
  private isPaused = false;
  private isShovelArmed = false;
  private isRestartArmed = false;
  private isEnding = false;
  /** Milliseconds since the last gravity tick. */
  private sinceTick = 0;
  private restartLeftMs = 0;
  private endingLeftMs = 0;
  private result: GameOverResult | null = null;

  constructor(o: SessionOptions) {
    this.dict = o.dict;
    this.store = o.store;
    this.fallIntervalMs = o.fallIntervalMs ?? FALL_INTERVAL_MS;
    this.game = createGame(o.seed);
    this.evaluation = evaluate(this.game, this.dict);
  }

  get state(): GameState {
    return this.game;
  }
  get evaluated(): Evaluation {
    return this.evaluation;
  }
  get paused(): boolean {
    return this.isPaused;
  }
  get shovelArmed(): boolean {
    return this.isShovelArmed;
  }
  get restartArmed(): boolean {
    return this.isRestartArmed;
  }
  /** True from game over until the Game Over screen is shown. */
  get ending(): boolean {
    return this.isEnding;
  }

  /** Gravity. Time is measured by the caller and sent to core as 'tick' actions, so core never reads a clock. */
  frame(deltaMs: number): Update {
    let update = NOTHING;

    // The restart confirmation runs on its own clock: pausing the game does not extend it.
    if (this.isRestartArmed) {
      this.restartLeftMs -= deltaMs;
      if (this.restartLeftMs <= 0) {
        this.isRestartArmed = false;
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
    } else if (!this.isPaused && !this.game.over) {
      this.sinceTick += deltaMs;
      // At most one tick per frame, even after a long frame (a backgrounded tab): no catching up in a burst.
      if (this.sinceTick >= this.fallIntervalMs) {
        this.sinceTick = 0;
        update = merge(update, this.apply({ type: 'tick' }));
      }
    }
    return update;
  }

  /** A player action. Any button except Pause and Restart also ends a pause or a shovel selection. */
  act(action: Action): Update {
    if (this.locked()) return NOTHING;
    this.isPaused = false;
    this.isShovelArmed = false;
    return this.apply(action);
  }

  togglePause(): Update {
    if (this.locked()) return NOTHING;
    // Pressing Pause while the shovel is armed just cancels the shovel.
    if (this.isShovelArmed) {
      this.isShovelArmed = false;
      this.isPaused = false;
    } else {
      this.isPaused = !this.isPaused;
    }
    return STILL;
  }

  toggleShovel(): Update {
    if (this.locked()) return NOTHING;
    this.isShovelArmed = !this.isShovelArmed;
    // Arming the shovel pauses the game; cancelling it resumes.
    this.isPaused = this.isShovelArmed;
    return STILL;
  }

  /** A tap on a board cell. Only does something while the shovel is armed and the cell holds a tile. */
  tapCell(row: number, col: number): Update {
    if (!this.isShovelArmed || this.locked()) return NOTHING;
    // Tapping an empty cell keeps the shovel armed so the player can try again.
    if (!this.game.grid[row]?.[col]) return NOTHING;
    this.isShovelArmed = false;
    this.isPaused = false;
    return this.apply({ type: 'shovel', row, col });
  }

  /** The first press arms the restart; a second press within RESTART_CONFIRM_MS confirms it. */
  restart(): Update {
    if (this.isRestartArmed) return { events: [{ type: 'restart' }], redraw: 'none' };
    this.isRestartArmed = true;
    this.restartLeftMs = RESTART_CONFIRM_MS;
    return STILL;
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
      pauseOn: this.isPaused && !this.isShovelArmed,
      status: this.status(),
    };
  }

  /** The short message in the header. The most urgent one wins. */
  status(): string {
    if (this.isRestartArmed) return 'TAP AGAIN';
    if (this.isShovelArmed) return 'TAP A TILE';
    if (this.isPaused) return 'PAUSED';
    if (this.game.freezeTicksLeft > 0) return 'FROZEN';
    return '';
  }

  /** Input is ignored once the game is over, including during the short wait before the Game Over screen. */
  private locked(): boolean {
    return this.isEnding || this.game.over;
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
    if (this.game.over) events.push(...this.finish());
    return { events, redraw: 'animated' };
  }

  /** Saves a new best score (never a lower one) and starts the wait before the Game Over screen. */
  private finish(): SessionEvent[] {
    this.isEnding = true;
    this.endingLeftMs = GAME_OVER_DELAY_MS;
    const score = this.evaluation.score;
    const stored = this.store.load();
    const newBest = score > stored.bestScore;
    if (newBest) this.store.save({ ...stored, bestScore: score });
    this.result = { score, best: Math.max(score, stored.bestScore), newBest };
    return [{ type: 'gameOver' }];
  }
}
