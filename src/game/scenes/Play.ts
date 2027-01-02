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

  /**
   * Whether the keyboard drop key is currently being held down.
   * Cleared on every landing so the next piece does not fast-drop automatically;
   * the player must release and re-press to start dropping the new piece fast.
   * (The button version is handled by Button.cancelRepeat via controls.releaseDown().)
   */
  private downHeld = false;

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
    // It uses the same downHeld flag so it also clears on landing.
    kb.on('keydown-SPACE', (event: KeyboardEvent) => {
      if (event.repeat && !this.downHeld) return;
      this.downHeld = true;
      this.press(BUTTON_COMMANDS.down);
    });
    kb.on('keyup-SPACE', () => { this.downHeld = false; });

    // ESC is always a fallback pause key that can never be lost, even if the player
    // rebinds their configured pause action to a different key.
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

    // Down (drop) is held too, but unlike left/right it does NOT freeze the fall gap.
    // After a landing the hold is cleared so the next piece only fast-drops when the
    // player explicitly re-presses (see clearDownHold called from handle()).
    const downKey = bindings.down;
    if (downKey) {
      kb.on(`keydown-${downKey}`, (event: KeyboardEvent) => {
        // event.repeat is true when the browser is auto-repeating a held key.
        // If downHeld was cleared by a landing, treat further auto-repeats as stale
        // and ignore them until the player lifts the key and presses again.
        if (event.repeat && !this.downHeld) return;
        this.downHeld = true;
        this.press(BUTTON_COMMANDS.down);
      });
      kb.on(`keyup-${downKey}`, () => { this.downHeld = false; });
    }

    for (const action of BINDABLE_ACTIONS) {
      if (action === 'left' || action === 'right' || action === 'down') continue; // handled above
      const key = bindings[action];
      if (!key) continue;
      kb.on(`keydown-${key}`, () => this.press(ACTION_COMMANDS[action]));
    }

    // A key released while the window is in the background never sends keyup, so the piece would keep sliding.
    this.game.events.on('blur', () => {
      this.steer('left', false);
      this.steer('right', false);
      this.downHeld = false;
    });
  }

  private steer(dir: 'left' | 'right', buttonDown: boolean): void {
    if (buttonDown) this.handle(this.session.steerDown(dir));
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
    for (const event of update.events) {
      this.play(event);
      // When a piece lands, clear the down hold so the next piece only fast-drops
      // when the player explicitly re-presses (lifting finger counts as re-press).
      if (event.type === 'landed') this.clearDownHold();
    }
    if (update.redraw !== 'none') this.refresh(update.redraw === 'animated');
  }

  private clearDownHold(): void {
    // keyboard hold: just clear the flag; autorepeat events will be ignored until key is released
    this.downHeld = false;
    // button hold: cancel the Button's internal repeat timer without releasing the button visually
    this.controls.releaseDown();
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
