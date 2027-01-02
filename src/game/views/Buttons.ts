import type Phaser from 'phaser';
import { BUTTON_COMMANDS } from '../logic/controls';
import type { Command, ControlId, ControlState } from '../logic/controls';
import { BLOCK, BUTTON_ROWS, EDGE, hex, HOLD_REPEAT, PALETTE, RADIUS } from '../../ui/theme';
import type { BlockSize, Rect } from '../../ui/theme';
import { BlockView } from './BlockView';
import { makeLabel } from './text';

export type IconName = 'pause' | 'restart' | 'finish' | 'settings' | 'left' | 'right' | 'down' | 'freeze' | 'shovel';

export interface ButtonOptions {
  /** Top-left corner and size, in canvas pixels. Keep both sides at least 44 px (touch rule). */
  x: number;
  y: number;
  w: number;
  h: number;
  onPress: () => void;
  icon?: IconName;
  /** Size of the piece picture, for a button that can show one (`block` in its state). */
  block?: BlockSize;
  /** Text size when the button has a single line of text. Defaults to 12. */
  labelSize?: number;
  /** Text size of the second line (ottom). Defaults to 21, the size of the piece letters; menus use a small note. */
  bottomSize?: number;
  /** Hold the button to fire onPress again: first after `delay` ms, then every `interval` ms. */
  repeat?: { delay: number; interval: number };
  /** The finger lifted, or slid off. Left and right use this to end a hold. */
  onRelease?: () => void;
  /**
   * Delay the `onPress` callback by this many milliseconds after the visual press.
   * Use on scene-switching buttons: without it the scene changes before Phaser renders the pressed state.
   * The scale pop plays immediately; only the action is delayed.
   */
  pressDelay?: number;
}

/** What a button shows. Decided in logic/controls.ts; the button only draws it. */
export type ButtonState = ControlState;

/** Gap between a picture or icon and the note beside it, and the width an icon takes up in that sum. */
const NOTE_GAP = 8;
const ICON_W = 22;

/** A tappable button that reacts on touch-down (a falling-piece game cannot wait for the finger to lift). */
export class Button {
  private readonly root: Phaser.GameObjects.Container;
  private readonly face: Phaser.GameObjects.Graphics;
  private readonly topText: Phaser.GameObjects.Text;
  private readonly bottomText: Phaser.GameObjects.Text;
  private readonly noteText: Phaser.GameObjects.Text;
  private readonly hintText: Phaser.GameObjects.Text;
  private readonly icon: Phaser.GameObjects.Graphics | null;
  private readonly block: BlockView | null;
  private state: ButtonState = {};
  private pressed = false;
  private delayTimer: Phaser.Time.TimerEvent | null = null;
  private repeatTimer: Phaser.Time.TimerEvent | null = null;
  private readonly scene: Phaser.Scene;
  private readonly o: ButtonOptions;

  constructor(scene: Phaser.Scene, o: ButtonOptions) {
    this.scene = scene;
    this.o = o;
    this.face = scene.add.graphics();
    this.topText = makeLabel(scene, 0, 0, '', { size: o.labelSize ?? 12, weight: 600 });
    this.bottomText = makeLabel(scene, 0, 0, '', { size: o.bottomSize ?? 21, weight: o.bottomSize ? 600 : undefined });
    this.noteText = makeLabel(scene, 0, 0, '', { size: 16, weight: 600 }).setOrigin(0, 0.5);
    this.hintText = makeLabel(scene, 0, 0, '', { size: 13, weight: 600, color: PALETTE.hint });
    this.icon = o.icon ? this.makeIcon(o.icon) : null;
    this.block = o.block ? new BlockView(scene, 0, 0, o.block) : null;
    const parts: Phaser.GameObjects.GameObject[] = [this.face, this.topText, this.bottomText, this.noteText, this.hintText];
    if (this.icon) parts.push(this.icon);
    if (this.block) parts.push(this.block.root);
    this.root = scene.add.container(o.x + o.w / 2, o.y + o.h / 2, parts);
    this.root.setSize(o.w, o.h).setInteractive({ useHandCursor: true });
    this.root.on('pointerdown', () => this.press());
    for (const event of ['pointerup', 'pointerout', 'pointerupoutside']) this.root.on(event, () => this.release());
    this.redraw();
  }

  update(next: ButtonState): void {
    this.state = { ...this.state, ...next };
    this.redraw();
  }

  /** A hidden button also stops receiving touches. */
  setVisible(visible: boolean): void {
    this.root.setVisible(visible);
    if (!visible) this.release();
  }

  private press(): void {
    if (this.state.disabled) return;
    this.pressed = true;
    this.redraw();
    // A quick scale-down squish on every press makes it feel like a real button (mobile-first).
    this.root.setScale(1);
    this.scene.tweens.killTweensOf(this.root);
    this.scene.tweens.add({ targets: this.root, scaleX: 0.93, scaleY: 0.93, duration: 55, yoyo: true, ease: 'Quad.easeOut' });
    if (this.o.pressDelay) {
      // Delay action so the pressed state renders before the scene changes (scene-switching buttons only).
      this.scene.time.delayedCall(this.o.pressDelay, () => this.o.onPress());
    } else {
      this.o.onPress();
    }
    const repeat = this.o.repeat;
    if (!repeat) return;
    this.delayTimer = this.scene.time.delayedCall(repeat.delay, () => {
      this.repeatTimer = this.scene.time.addEvent({ delay: repeat.interval, loop: true, callback: () => this.o.onPress() });
    });
  }

  /**
   * Cancels any active hold-repeat without changing the visual pressed state or firing onRelease.
   * Used by ControlPanel to stop the down-button repeat when a piece lands.
   */
  cancelRepeat(): void {
    this.delayTimer?.remove();
    this.repeatTimer?.remove();
    this.delayTimer = null;
    this.repeatTimer = null;
  }

  private release(): void {
    this.cancelRepeat();
    if (!this.pressed) return;
    this.pressed = false;
    this.redraw();
    this.o.onRelease?.();
  }

  private redraw(): void {
    const { w, h } = this.o;
    // A pressed button sinks into its own edge, like a physical key.
    const drop = this.pressed ? EDGE : 0;
    this.face.clear();
    if (!this.pressed) {
      this.face.fillStyle(hex(PALETTE.shadow));
      this.face.fillRoundedRect(-w / 2, -h / 2 + EDGE, w, h, RADIUS);
    }
    this.face.fillStyle(hex(PALETTE.tile));
    this.face.fillRoundedRect(-w / 2, -h / 2 + drop, w, h, RADIUS);
    const width = this.state.on ? 2 : 1;
    this.face.lineStyle(width, hex(this.state.on ? PALETTE.accent : PALETTE.line));
    this.face.strokeRoundedRect(-w / 2 + width / 2, -h / 2 + drop + width / 2, w - width, h - width, RADIUS);

    const { top, bottom, hint } = this.state;
    const twoLines = top !== undefined && bottom !== undefined;
    this.topText.setText(top ?? '').setY((twoLines ? -h / 2 + 14 : 0) + drop);
    this.bottomText.setText(bottom ?? '').setY(h / 2 - 17 + drop);
    this.hintText.setText(hint ?? '').setY(drop);
    this.layoutPicture(drop);
    this.root.setAlpha(this.state.disabled ? 0.4 : 1);
  }

  /** The block or icon in the middle of the button, moved left just enough to centre it together with its note. */
  private layoutPicture(y: number): void {
    const note = this.state.note ?? '';
    this.noteText.setText(note);
    const pictureW = this.o.block?.size ?? ICON_W;
    const x = note === '' ? 0 : -(NOTE_GAP + this.noteText.width) / 2;
    this.noteText.setPosition(x + pictureW / 2 + NOTE_GAP, y);
    this.icon?.setPosition(x, y);
    this.block?.root.setPosition(x, y);
    this.block?.draw(this.state.block ?? null);
  }

  /** Icons are stroked paths, like the SVG icons in the mockup. */
  private makeIcon(name: IconName): Phaser.GameObjects.Graphics {
    const g = this.scene.add.graphics();
    g.lineStyle(3, hex(PALETTE.ink));
    g.fillStyle(hex(PALETTE.ink));
    const path = (...pts: number[]): void => {
      g.beginPath();
      g.moveTo(pts[0] ?? 0, pts[1] ?? 0);
      for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i] ?? 0, pts[i + 1] ?? 0);
      g.strokePath();
    };
    switch (name) {
      case 'pause':
        g.fillRect(-5.5, -7, 3, 14);
        g.fillRect(2.5, -7, 3, 14);
        break;
      case 'left':
        path(4, -8, -4, 0, 4, 8);
        break;
      case 'right':
        path(-4, -8, 4, 0, -4, 8);
        break;
      case 'down':
        path(-8, -4, 0, 4, 8, -4);
        break;
      case 'freeze': {
        // A snowflake: three lines through the middle, each with a small V near both ends.
        g.lineStyle(2, hex(PALETTE.ice));
        for (let i = 0; i < 6; i++) {
          const a = degToRad(i * 60 - 90);
          const at = (r: number, turn: number): [number, number] => [Math.cos(a + turn) * r, Math.sin(a + turn) * r];
          path(0, 0, ...at(11, 0));
          path(...at(10, 0.38), ...at(6, 0), ...at(10, -0.38));
        }
        break;
      }
      case 'shovel': {
        // Drawn upright (grip, shaft, blade), then tilted like a shovel stuck in the ground.
        g.lineStyle(2.5, hex(PALETTE.ink));
        path(-4, -12, 4, -12);
        path(0, -12, 0, 2);
        path(-5.5, 1, 5.5, 1, 5.5, 7, 3, 11, 0, 13, -3, 11, -5.5, 7, -5.5, 1);
        g.fillPath();
        g.setRotation(degToRad(40));
        break;
      }
      case 'finish': {
        // A flag on a pole: the "finish" mark of a race.
        g.lineStyle(2.5, hex(PALETTE.ink));
        path(-5, 8, -5, -8);
        g.fillTriangle(-5, -8, 8, -4, -5, 1);
        break;
      }
      case 'settings': {
        // A cog: a ring with eight short teeth.
        g.lineStyle(2.5, hex(PALETTE.ink));
        g.strokeCircle(0, 0, 5);
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          path(Math.cos(a) * 7, Math.sin(a) * 7, Math.cos(a) * 10, Math.sin(a) * 10);
        }
        break;
      }
      case 'restart': {
        // An almost-full circle with an arrowhead at its end.
        const r = 7;
        const end = degToRad(-40);
        g.lineStyle(2.5, hex(PALETTE.ink));
        g.beginPath();
        g.arc(0, 0, r, degToRad(20), end, false);
        g.strokePath();
        const ex = r * Math.cos(end);
        const ey = r * Math.sin(end);
        // Tangent (direction of travel) and its normal at the end of the arc.
        const tx = -Math.sin(end);
        const ty = Math.cos(end);
        g.fillTriangle(ex + tx * 5, ey + ty * 5, ex - ty * 4, ey + tx * 4, ex + ty * 4, ey - tx * 4);
        break;
      }
    }
    return g;
  }
}

const degToRad = (deg: number): number => (deg * Math.PI) / 180;

/** The hold-to-repeat timings live in theme.ts, next to the piece glide they must stay in step with. */
const REPEAT: Partial<Record<ControlId, { delay: number; interval: number }>> = HOLD_REPEAT;

const ICONS: Partial<Record<ControlId, IconName>> = { freeze: 'freeze', shovel: 'shovel', left: 'left', down: 'down', right: 'right' };
const BLOCKS: Partial<Record<ControlId, BlockSize>> = { vowel: BLOCK.button, consonant: BLOCK.button, reserve: BLOCK.button, filler: BLOCK.button, wildcard: BLOCK.power };

/** The three rows under the board: piece type, powerups, and move/drop. */
export class ControlPanel {
  private readonly buttons = {} as Record<ControlId, Button>;

  /**
   * Every press is handed to `press` as a command.
   * Left and right report press-down and release to `steer` so the session can manage hold behaviour
   * (SteerHold freezes the fall gap while held).
   * Down uses the Button's own built-in repeat so the timer stays in Buttons.ts; call `releaseDown()`
   * to cancel the repeat when a piece lands so the next piece does not fast-drop automatically.
   */
  constructor(scene: Phaser.Scene, press: (command: Command) => void, steer: (dir: 'left' | 'right', down: boolean) => void) {
    const rows: [ControlId[], Rect[]][] = [
      [['vowel', 'consonant', 'reserve', 'filler'], BUTTON_ROWS.switch],
      [['wildcard', 'freeze', 'shovel'], BUTTON_ROWS.power],
      [['left', 'down', 'right'], BUTTON_ROWS.move],
    ];
    for (const [ids, rects] of rows) {
      ids.forEach((id, i) => {
        const rect = rects[i];
        if (!rect) return;
        const lateral = id === 'left' || id === 'right';
        this.buttons[id] = new Button(scene, {
          ...rect,
          icon: ICONS[id],
          block: BLOCKS[id],
          repeat: REPEAT[id],
          onPress: () => (lateral ? steer(id as 'left' | 'right', true) : press(BUTTON_COMMANDS[id])),
          onRelease: lateral ? () => steer(id as 'left' | 'right', false) : undefined,
        });
      });
    }
  }

  /**
   * Cancels the down button's hold-repeat without releasing it visually.
   * Called when a piece lands so the next piece does not start fast-dropping automatically.
   */
  releaseDown(): void {
    this.buttons.down?.cancelRepeat();
  }

  /** Draws the state of every button, as decided by controlStates. */
  update(states: Record<ControlId, ControlState>): void {
    for (const id of Object.keys(this.buttons) as ControlId[]) this.buttons[id].update(states[id]);
  }
}
