import Phaser from 'phaser';
import { audio } from '../../audio';
import type { Dictionary } from '../../core/words';
import * as storage from '../../storage';
import { KEY_BINDINGS, CAPTURED_KEYS } from '../logic/controls';
import type { Command } from '../logic/controls';
import { currentSettings } from '../logic/settings';
import { TutorialSession } from '../logic/tutorial';
import type { TutorialEvent, TutorialUpdate } from '../logic/tutorial';
import { BoardView } from '../views/BoardView';
import { ControlPanel } from '../views/Buttons';
import type { MenuItemId } from '../logic/session';
import { playChange } from '../views/feedback';
import { FocusRing } from '../views/FocusRing';
import { Hud } from '../views/HUD';
import { LessonCard } from '../views/LessonCard';
import { LookAheadView } from '../views/LookAheadView';
import { PauseMenu } from '../views/PauseMenu';

/**
 * The tutorial: short lessons on a real board with the real buttons, where only the button a step teaches works.
 * Like Play it makes no decisions: the TutorialSession (logic/tutorial.ts) holds the lesson and this draws it.
 * It never touches the saved game; leaving (finished or skipped) always goes back to the main menu.
 */
export class Tutorial extends Phaser.Scene {
  private session!: TutorialSession;
  private board!: BoardView;
  private controls!: ControlPanel;
  private hud!: Hud;
  private lookAhead!: LookAheadView;
  private card!: LessonCard;
  private ring!: FocusRing;
  private pauseMenu!: PauseMenu;
  private reduced = false;

  constructor() {
    super('Tutorial');
  }

  create(): void {
    this.session = new TutorialSession({ dict: this.registry.get('dict') as Dictionary, store: storage });

    this.board = new BoardView(this, (row, col) => this.handle(this.session.tapCell(row, col)), (command) => this.press(command));
    this.lookAhead = new LookAheadView(this);
    this.ring = new FocusRing(this);
    // Skip button lives at the restart-icon slot; Pause has its normal icon and opens the two-item menu.
    this.hud = new Hud(this, (command) => this.press(command), () => this.handle(this.session.skip()));
    this.controls = new ControlPanel(this, (command) => this.press(command), (dir, down) => this.steer(dir, down));
    // After the board, so it covers the top rows and catches the touches on them.
    this.card = new LessonCard(this, () => this.handle(this.session.next()));
    // Last: drawn above everything so it catches touches in the button-rows area while open.
    this.pauseMenu = new PauseMenu(this, (id) => this.pressPauseMenu(id));

    const { muted, reducedMotion } = currentSettings(storage);
    audio.setMuted(muted);
    this.reduced = reducedMotion;
    this.board.setReducedMotion(reducedMotion);
    this.ring.setReducedMotion(reducedMotion);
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
    kb.addCapture(CAPTURED_KEYS);
    // Pause (P, Esc) is bound too, and the session ignores it: there is nothing to pause in a lesson.
    for (const { key, command } of KEY_BINDINGS) {
      if (key === 'LEFT' || key === 'RIGHT') {
        const dir = key === 'LEFT' ? 'left' : 'right';
        kb.on(`keydown-${key}`, () => this.steer(dir, true));
        kb.on(`keyup-${key}`, () => this.steer(dir, false));
      } else {
        kb.on(`keydown-${key}`, () => this.press(command));
      }
    }
    this.game.events.on('blur', () => {
      this.steer('left', false);
      this.steer('right', false);
    });
  }

  private steer(dir: 'left' | 'right', down: boolean): void {
    if (down) this.handle(this.session.steerDown(dir));
    else this.session.steerUp(dir);
  }

  private handle(update: TutorialUpdate): void {
    for (const event of update.events) this.play(event);
    if (this.session.left) return;
    if (update.redraw !== 'none') this.refresh(update.redraw === 'animated');
  }

  private pressPauseMenu(id: MenuItemId): void {
    this.handle(this.session.tutorialMenu(id));
  }

  private play(event: TutorialEvent): void {
    if (playChange(this.board, event)) return;
    if (event.type === 'leave') this.scene.start('Menu');
  }

  private refresh(animate: boolean): void {
    const s = this.session;
    this.board.render(s.state, s.evaluated.words, s.evaluated.badRuns, s.shovelArmed);
    this.board.setFaded(s.menuOpen);
    this.lookAhead.render(s.state);
    this.lookAhead.setFaded(s.menuOpen);
    this.controls.update(s.controls());
    this.hud.render(
      { score: s.score, shovelCaption: s.shovelCaption, pauseOn: s.menuOpen, faded: s.menuOpen, status: s.status },
      animate && !this.reduced,
      { disabled: !s.finishAllowed, on: s.finishAllowed },
    );
    this.ring.render(s.focus);
    this.card.render(s.card, s.lessonNumber, s.lessonCount);
    this.pauseMenu.render(s.menuOpen ? s.tutorialMenuItems() : null);
  }
}
