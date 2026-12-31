// Hold-to-repeat for left and right. The first move happens when the button or key goes down; this only
// counts the repeats after that. No Phaser: the session feeds in the frame time.
import { HOLD_REPEAT } from '../../ui/theme';

export type SteerDir = 'left' | 'right';

export class SteerHold {
  private dir: SteerDir | null = null;
  private heldMs = 0;
  private repeats = 0;

  get held(): boolean {
    return this.dir !== null;
  }

  get direction(): SteerDir | null {
    return this.dir;
  }

  start(dir: SteerDir): void {
    this.dir = dir;
    this.heldMs = 0;
    this.repeats = 0;
  }

  /** Ends the hold only for the direction that is held, so letting go of the other key does nothing. */
  stop(dir: SteerDir): void {
    if (this.dir === dir) this.dir = null;
  }

  clear(): void {
    this.dir = null;
  }

  /** Extra moves due in this frame. Zero until the hold has lasted the delay, so a tap stays one move. */
  takeRepeats(deltaMs: number): number {
    if (!this.dir) return 0;
    this.heldMs += deltaMs;
    const { delay, interval } = HOLD_REPEAT[this.dir];
    if (this.heldMs < delay) return 0;
    const due = 1 + Math.floor((this.heldMs - delay) / interval);
    const n = due - this.repeats;
    this.repeats = due;
    return n;
  }
}
