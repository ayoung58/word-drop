import Phaser from 'phaser';
import { audio } from '../../audio';
import type { Dictionary } from '../../core/words';
import * as storage from '../../storage';
import { CAPTURED_KEYS, KEY_BINDINGS } from '../logic/controls';
import type { Command } from '../logic/controls';
import { PlaySession } from '../logic/session';
import type { SessionEvent, Update } from '../logic/session';
import { BoardView } from '../views/BoardView';
import { ControlPanel } from '../views/Buttons';
import { Hud } from '../views/HUD';

/** A different game each time. Math.random is fine here because this is the view, not src/core. */
const newSeed = (): number => Math.floor(Math.random() * 0x7fffffff);

/**
 * The play screen. It makes no decisions: input and the clock go to a PlaySession (logic/session.ts),
 * and this scene draws the state the session holds and plays the animations and sounds it asks for.
 */
export class Play extends Phaser.Scene {
  private session!: PlaySession;
  private board!: BoardView;
  private controls!: ControlPanel;
  private hud!: Hud;

  constructor() {
    super('Play');
  }

  create(): void {
    // The scene object is reused on restart, so everything starts fresh here.
    this.session = new PlaySession({ dict: this.registry.get('dict') as Dictionary, store: storage, seed: newSeed() });

    this.board = new BoardView(this, (row, col) => this.handle(this.session.tapCell(row, col)));
    this.hud = new Hud(this, (command) => this.press(command));
    this.controls = new ControlPanel(this, (command) => this.press(command));
    this.bindKeys();
    this.refresh(false);
  }

  override update(_time: number, delta: number): void {
    this.handle(this.session.frame(delta));
  }

  private press(command: Command): void {
    this.handle(this.session.press(command));
  }

  private bindKeys(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    // Stop the browser from scrolling the page with the arrow keys and space.
    kb.addCapture(CAPTURED_KEYS);
    for (const { key, command } of KEY_BINDINGS) kb.on(`keydown-${key}`, () => this.press(command));
  }

  /** Plays what the session asked for, then redraws as far as it asked. */
  private handle(update: Update): void {
    for (const event of update.events) this.play(event);
    if (update.redraw !== 'none') this.refresh(update.redraw === 'animated');
  }

  private play(event: SessionEvent): void {
    switch (event.type) {
      case 'landed':
        this.board.landed(event.row, event.col);
        audio.play('land');
        break;
      case 'wordScored':
        this.board.wordScored(event.cells, event.pulse);
        break;
      case 'chime':
        audio.play('score', event.length);
        break;
      case 'shoveled':
        this.board.shoveled(event.row, event.col);
        audio.play('shovel');
        break;
      case 'switched':
        audio.play('switch');
        break;
      case 'powerup':
        audio.play('powerup');
        break;
      case 'gameOver':
        audio.play('gameOver');
        break;
      case 'showGameOver':
        this.scene.start('GameOver', { score: event.score, best: event.best, newBest: event.newBest });
        break;
      case 'restart':
        this.scene.restart();
        break;
    }
  }

  private refresh(animate: boolean): void {
    const { state, evaluated, shovelArmed } = this.session;
    this.board.render(state, evaluated.words, evaluated.badRuns, shovelArmed);
    this.controls.update(this.session.controls());
    this.hud.render(this.session.hud(), animate);
  }
}
