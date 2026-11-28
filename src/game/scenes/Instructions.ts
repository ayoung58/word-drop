import Phaser from 'phaser';
import { GAME_W, hex, HOWTO, PAD_X, PALETTE } from '../../ui/theme';
import { exampleView, INSTRUCTION_PAGES } from '../logic/instructions';
import type { InstructionPage } from '../logic/instructions';
import { Button } from '../views/Buttons';
import { ExampleBoardView } from '../views/ExampleBoardView';
import { makeLabel } from '../views/text';

export interface InstructionsData {
  /** The scene that opened this one. It is paused underneath and resumed on close. */
  parent: string;
}

/** Opens How to play on top of a scene, which is paused (and so keeps its state) until the player closes it. */
export function openInstructions(from: Phaser.Scene): void {
  from.scene.pause();
  from.scene.launch('Instructions', { parent: from.scene.key } satisfies InstructionsData);
}

/** Gap between paragraphs and between example rows. */
const GAP = 10;
/** Space between an example board and the text beside it. */
const BESIDE = 14;

/** The How to play pages: a title, some text, and example boards scored by the real rules (see logic/instructions.ts). */
export class Instructions extends Phaser.Scene {
  private parentKey = 'Menu';
  private page = 0;
  /** Everything drawn for the current page, so the next page can remove it. */
  private shown: { destroy(): void }[] = [];
  private previous!: Button;
  private next!: Button;
  private dots!: Phaser.GameObjects.Graphics;

  constructor() {
    super('Instructions');
  }

  create(data: Partial<InstructionsData>): void {
    this.parentKey = data.parent ?? 'Menu';
    this.page = 0;
    this.shown = [];
    this.cameras.main.setBackgroundColor(PALETTE.bg);

    makeLabel(this, GAME_W / 2, HOWTO.titleY, 'HOW TO PLAY', { size: 22 });
    const [back, close, forward] = HOWTO.nav;
    if (!back || !close || !forward) return;
    this.previous = new Button(this, { ...back, labelSize: 14, onPress: () => this.go(-1) });
    new Button(this, { ...close, labelSize: 14, onPress: () => this.close() }).update({ top: 'Close', on: true });
    this.next = new Button(this, { ...forward, labelSize: 14, onPress: () => this.go(1) });
    this.dots = this.add.graphics();

    const kb = this.input.keyboard;
    kb?.on('keydown-LEFT', () => this.go(-1));
    kb?.on('keydown-RIGHT', () => this.go(1));
    kb?.on('keydown-ESC', () => this.close());
    this.render();
  }

  private go(step: number): void {
    const target = this.page + step;
    if (target < 0 || target >= INSTRUCTION_PAGES.length) return;
    this.page = target;
    this.render();
  }

  private close(): void {
    this.scene.stop();
    this.scene.resume(this.parentKey);
  }

  private render(): void {
    for (const item of this.shown) item.destroy();
    this.shown = [];
    const page = INSTRUCTION_PAGES[this.page];
    if (!page) return;
    this.previous.update({ top: 'Back', disabled: this.page === 0 });
    this.next.update({ top: 'Next', disabled: this.page === INSTRUCTION_PAGES.length - 1 });
    this.drawDots();
    this.drawPage(page);
  }

  private drawDots(): void {
    const count = INSTRUCTION_PAGES.length;
    const spacing = 16;
    const x0 = GAME_W / 2 - ((count - 1) * spacing) / 2;
    this.dots.clear();
    for (let i = 0; i < count; i++) {
      this.dots.fillStyle(hex(i === this.page ? PALETTE.accent : PALETTE.line));
      this.dots.fillCircle(x0 + i * spacing, HOWTO.dotsY, i === this.page ? 4 : 3);
    }
  }

  private drawPage(page: InstructionPage): void {
    const title = makeLabel(this, GAME_W / 2, HOWTO.textY + 4, page.title, { size: 16, color: PALETTE.accent });
    this.shown.push(title);
    let y = HOWTO.textY + 34;

    for (const paragraph of page.text) {
      const text = makeLabel(this, PAD_X, y, paragraph, { size: 14, weight: 600 }).setOrigin(0, 0).setAlpha(0.92).setLineSpacing(3);
      text.setWordWrapWidth(HOWTO.textW);
      this.shown.push(text);
      y += text.height + GAP;
    }

    y += GAP / 2;
    for (const example of page.examples) {
      const view = exampleView(example);
      const board = new ExampleBoardView(this, PAD_X, y, view);
      this.shown.push(board);

      const x = PAD_X + board.width + BESIDE;
      const says = makeLabel(this, x, y, example.says, { size: 12, weight: 600 }).setOrigin(0, 0).setAlpha(0.85);
      says.setWordWrapWidth(HOWTO.textW - board.width - BESIDE);
      const score = view.score;
      const color = score > 0 ? PALETTE.okBorder : score < 0 ? PALETTE.bad : PALETTE.ink;
      const line = makeLabel(this, x, y, `Score ${score > 0 ? '+' : ''}${score}`, { size: 16, color }).setOrigin(0, 0);
      const block = says.height + 4 + line.height;
      // Centre the words beside the board, or let them run taller than the board if they need to.
      const top = y + Math.max(0, (board.height - block) / 2);
      says.setY(top);
      line.setY(top + says.height + 4);
      this.shown.push(says, line);
      y += Math.max(board.height, block) + GAP + 2;
    }
  }
}
