import type Phaser from 'phaser';
import { BUTTON_COMMANDS } from '../logic/controls';
import type { Command, ControlId, ControlState } from '../logic/controls';
import type { PoolLetter } from '../logic/labels';
import { BUTTON_ROWS, EDGE, hex, HOLD_REPEAT, PALETTE, POINTS_SIZE, RADIUS } from '../../ui/theme';
import type { Rect } from '../../ui/theme';
import { makeLabel } from './text';

export type IconName = 'pause' | 'restart' | 'finish' | 'settings' | 'left' | 'right' | 'down';

export interface ButtonOptions {
  /** Top-left corner and size, in canvas pixels. Keep both sides at least 44 px (touch rule). */
  x: number;
  y: number;
  w: number;
  h: number;
  onPress: () => void;
  icon?: IconName;
  /** Text size when the button has a single line of text. Defaults to 12. */
  labelSize?: number;
  /** Text size of the second line (ottom). Defaults to 21, the size of the piece letters; menus use a small note. */
  bottomSize?: number;
  /** Hold the button to fire onPress again: first after `delay` ms, then every `interval` ms. */
  repeat?: { delay: number; interval: number };
  /**
   * Delay the `onPress` callback by this many milliseconds after the visual press.
   * Use on scene-switching buttons: without it the scene changes before Phaser renders the pressed state.
   * The scale pop plays immediately; only the action is delayed.
   */
  pressDelay?: number;
}

/** What a button shows. Decided in logic/controls.ts; the button only draws it. */
export type ButtonState = ControlState;

/** Most letters a pool button shows at once: the next one, and the one after it while peek is on. */
const MAX_POOL_LETTERS = 2;
/** Gap between a letter and its subscript, and around the dot between two letters. */
const SUB_GAP = 2;
const DOT_GAP = 7;

/** A tappable button that reacts on touch-down (a falling-piece game cannot wait for the finger to lift). */
export class Button {
  private readonly root: Phaser.GameObjects.Container;
  private readonly face: Phaser.GameObjects.Graphics;
  private readonly topText: Phaser.GameObjects.Text;
  private readonly bottomText: Phaser.GameObjects.Text;
  /** Pre-made pieces for a pool button: a big letter and a small subscript per letter, and the dot between them. */
  private readonly poolLetters: Phaser.GameObjects.Text[] = [];
  private readonly poolSubs: Phaser.GameObjects.Text[] = [];
  private readonly poolDot: Phaser.GameObjects.Text;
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
    for (let i = 0; i < MAX_POOL_LETTERS; i++) {
      this.poolLetters.push(makeLabel(scene, 0, 0, '', { size: 21 }).setOrigin(0, 0.5));
      this.poolSubs.push(makeLabel(scene, 0, 0, '', { size: POINTS_SIZE.button, weight: 600 }).setOrigin(0, 0.5).setAlpha(0.75));
    }
    this.poolDot = makeLabel(scene, 0, 0, '\u00b7', { size: 21 }).setOrigin(0, 0.5);
    const parts: Phaser.GameObjects.GameObject[] = [this.face, this.topText, this.bottomText, ...this.poolLetters, ...this.poolSubs, this.poolDot];
    if (o.icon) parts.push(this.makeIcon(o.icon));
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

  private release(): void {
    this.delayTimer?.remove();
    this.repeatTimer?.remove();
    this.delayTimer = null;
    this.repeatTimer = null;
    if (!this.pressed) return;
    this.pressed = false;
    this.redraw();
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

    const { top, bottom, pool } = this.state;
    const twoLines = top !== undefined && (bottom !== undefined || pool !== undefined);
    this.topText.setText(top ?? '').setY((twoLines ? -h / 2 + 14 : 0) + drop);
    this.bottomText.setText(pool ? '' : (bottom ?? '')).setY(h / 2 - 17 + drop);
    this.layoutPool(pool ?? [], h / 2 - 17 + drop);
    this.root.setAlpha(this.state.disabled ? 0.4 : 1);
  }

  /** Lays out "E1 · A1" centred on the button: big letters, small points beside each, a dot between. */
  private layoutPool(pool: PoolLetter[], y: number): void {
    const shown = pool.slice(0, MAX_POOL_LETTERS);
    const widths = shown.map((p, i) => {
      this.poolLetters[i]?.setText(p.letter);
      this.poolSubs[i]?.setText(String(p.points));
      return (this.poolLetters[i]?.width ?? 0) + SUB_GAP + (this.poolSubs[i]?.width ?? 0);
    });
    const total = widths.reduce((n, w) => n + w, 0) + (shown.length > 1 ? DOT_GAP * 2 + this.poolDot.width : 0);
    let x = -total / 2;
    for (let i = 0; i < MAX_POOL_LETTERS; i++) {
      const letter = this.poolLetters[i];
      const sub = this.poolSubs[i];
      const used = i < shown.length;
      letter?.setVisible(used);
      sub?.setVisible(used);
      if (!used || !letter || !sub) continue;
      letter.setPosition(x, y);
      sub.setPosition(x + letter.width + SUB_GAP, y + 6); // lower than the letter, like a subscript
      x += (widths[i] ?? 0) + DOT_GAP;
      if (i === 0 && shown.length > 1) {
        this.poolDot.setPosition(x, y);
        x += this.poolDot.width + DOT_GAP;
      }
    }
    this.poolDot.setVisible(shown.length > 1).setY(y);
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

const ICONS: Partial<Record<ControlId, IconName>> = { left: 'left', down: 'down', right: 'right' };

/** The three rows under the board: piece type, powerups, and move/drop. */
export class ControlPanel {
  private readonly buttons = {} as Record<ControlId, Button>;

  /** Every press is handed to `press` as a command; the session decides what it means. */
  constructor(scene: Phaser.Scene, press: (command: Command) => void) {
    const rows: [ControlId[], Rect[]][] = [
      [['vowel', 'consonant', 'filler'], BUTTON_ROWS.switch],
      [['wildcard', 'peek', 'freeze', 'shovel'], BUTTON_ROWS.power],
      [['left', 'down', 'right'], BUTTON_ROWS.move],
    ];
    for (const [ids, rects] of rows) {
      ids.forEach((id, i) => {
        const rect = rects[i];
        if (!rect) return;
        this.buttons[id] = new Button(scene, { ...rect, icon: ICONS[id], repeat: REPEAT[id], onPress: () => press(BUTTON_COMMANDS[id]) });
      });
    }
  }

  /** Draws the state of every button, as decided by controlStates. */
  update(states: Record<ControlId, ControlState>): void {
    for (const id of Object.keys(this.buttons) as ControlId[]) this.buttons[id].update(states[id]);
  }
}
