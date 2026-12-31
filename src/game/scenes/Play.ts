import Phaser from 'phaser';
import { audio } from '../../audio';
import type { Dictionary } from '../../core/words';
import * as storage from '../../storage';
import type { ModeId } from '../../storage';
import { ACTION_COMMANDS, BINDABLE_ACTIONS, BUTTON_COMMANDS, CAPTURED_KEYS, PAUSE_COMMAND } from '../logic/controls';
import { localDate } from '../logic/dates';
import type { Command } from '../logic/controls';
import { PlaySession } from '../logic/session';
import type { MenuItemId, SessionEvent, Update } from '../logic/session';
import { BoardView } from '../views/BoardView';
import { ControlPanel } from '../views/Buttons';
import { Hud } from '../views/HUD';
import { LookAheadView } from '../views/LookAheadView';
import { playChange } from '../views/feedback';
import { PauseMenu } from '../views/PauseMenu';
import { openInstructions } from './Instructions';

/** A different game each time. Math.random is fine here because this is the view, not src/core. */
const newSeed = (): number => Math.floor(Math.random() * 0x7fffffff);

/** What the menu tells the play screen. Without `resume`, a new game starts. */
export interface PlayData {
  mode?: ModeId;
  resume?: boolean;
}

/**
 * The play screen. It makes no decisions: input and the clock go to a PlaySession (logic/session.ts),
 * and this scene draws the state the session holds and plays the animations and sounds it asks for.
 */
export class Play extends Phaser.Scene {
  private session!: PlaySession;
  private board!: BoardView;
  private controls!: ControlPanel;
  private hud!: Hud;
  private lookAhead!: LookAheadView;
  private pauseMenu!: PauseMenu;
  private mode: ModeId = 'classic';

  constructor() {
    super('Play');
  }

  create(data: PlayData): void {
    // The scene object is reused on restart, so everything starts fresh here.
    this.mode = data.mode ?? 'classic';
    this.session = new PlaySession({ dict: this.registry.get('dict') as Dictionary, store: storage, seed: newSeed(), mode: this.mode, date: localDate(new Date()), resume: data.resume });

    this.board = new BoardView(this, (row, col) => this.handle(this.session.tapCell(row, col)), (command) => this.press(command));
    this.lookAhead = new LookAheadView(this);
    this.hud = new Hud(this, (command) => this.press(command));
    this.controls = new ControlPanel(this, (command) => this.press(command), (dir, down) => this.steer(dir, down));
    // Last, so it is drawn (and receives touches) above the button rows it replaces.
    this.pauseMenu = new PauseMenu(this, (id) => this.pressMenu(id));
    this.applySettings();
    this.bindKeys();
    this.refresh(false);
  }

  override update(_time: number, delta: number): void {
    this.handle(this.session.frame(delta));
    this.hud.setClock(this.session.clock);
  }

  private press(command: Command): void {
    this.handle(this.session.press(command));
  }

  private pressMenu(id: MenuItemId): void {
    this.handle(this.session.menu(id));
  }

  private bindKeys(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    // Stop the browser from scrolling the page with the arrow keys and space.
    kb.addCapture(CAPTURED_KEYS);

    // Space is a secondary drop key — always active, not user-configurable.
    kb.on('keydown-SPACE', () => this.press(BUTTON_COMMANDS.down));

    // Pause is always P and ESC — not rebindable, so they can never be lost.
    kb.on('keydown-P', () => this.press(PAUSE_COMMAND));
    kb.on('keydown-ESC', () => this.press(PAUSE_COMMAND));

    const bindings = this.session.settings.keyBindings;

    // Left and right are held, not tapped: Phaser's keydown does not repeat,
    // so the session times the hold repeats (see SteerHold).
    const leftKey = bindings.left;
    const rightKey = bindings.right;
    if (leftKey) {
      kb.on(`keydown-${leftKey}`, () => this.steer('left', true));
      kb.on(`keyup-${leftKey}`, () => this.steer('left', false));
    }
    if (rightKey) {
      kb.on(`keydown-${rightKey}`, () => this.steer('right', true));
      kb.on(`keyup-${rightKey}`, () => this.steer('right', false));
    }

    for (const action of BINDABLE_ACTIONS) {
      if (action === 'left' || action === 'right') continue; // handled above
      const key = bindings[action];
      if (!key) continue;
      kb.on(`keydown-${key}`, () => this.press(ACTION_COMMANDS[action]));
    }

    // A key released while the window is in the background never sends keyup, so the piece would keep sliding.
    this.game.events.on('blur', () => {
      this.steer('left', false);
      this.steer('right', false);
    });
  }

  private steer(dir: 'left' | 'right', down: boolean): void {
    if (down) this.handle(this.session.steerDown(dir));
    else this.session.steerUp(dir);
  }

  /** Passes the saved settings to the audio and the board. */
  private applySettings(): void {
    const { muted, reducedMotion, swipeEnabled } = this.session.settings;
    audio.setMuted(muted);
    this.board.setReducedMotion(reducedMotion);
    this.board.setSwipeEnabled(swipeEnabled);
  }

  /** Plays what the session asked for, then redraws as far as it asked. */
  private handle(update: Update): void {
    for (const event of update.events) this.play(event);
    if (update.redraw !== 'none') this.refresh(update.redraw === 'animated');
  }

  private play(event: SessionEvent): void {
    if (playChange(this.board, event)) return;
    switch (event.type) {
      case 'gameOver':
        audio.play('gameOver');
        break;
      case 'showGameOver':
        this.scene.start('GameOver', { mode: event.mode, score: event.score, best: event.best, timeMs: event.timeMs, bestTimeMs: event.bestTimeMs, newBest: event.newBest, daily: event.daily });
        break;
      case 'restart':
        this.scene.restart({ mode: this.mode });
        break;
      case 'exitToMenu':
        this.scene.start('Menu');
        break;
      case 'instructions':
        openInstructions(this);
        break;
      case 'startTutorial':
        this.scene.start('Tutorial');
        break;
      case 'openControls':
        this.scene.start('Controls', { from: 'Play', mode: this.mode });
        break;
    }
  }

  private refresh(animate: boolean): void {
    const { state, evaluated, shovelArmed } = this.session;
    this.board.render(state, evaluated.words, evaluated.badRuns, shovelArmed);
    this.lookAhead.render(state);
    this.controls.update(this.session.controls());
    const hud = this.session.hud();
    this.hud.render(hud, animate && !this.session.settings.reducedMotion);
    this.board.setFaded(hud.faded);
    this.lookAhead.setFaded(hud.faded);
    this.pauseMenu.render(this.session.menuOpen ? this.session.menuItems() : null);
  }
}
