import { describe, expect, it } from 'vitest';
import { HOLD_REPEAT } from '../../ui/theme';
import { SteerHold } from './steer';

const { delay, interval } = HOLD_REPEAT.left;

describe('SteerHold', () => {
  it('asks for no extra move until the hold has lasted the delay', () => {
    const h = new SteerHold();
    h.start('left');
    expect(h.takeRepeats(delay - 1)).toBe(0);
    expect(h.takeRepeats(1)).toBe(1);
  });

  it('then asks for one more move every interval', () => {
    const h = new SteerHold();
    h.start('right');
    h.takeRepeats(delay);
    expect(h.takeRepeats(interval - 1)).toBe(0);
    expect(h.takeRepeats(1)).toBe(1);
    expect(h.takeRepeats(interval * 3)).toBe(3);
  });

  it('stops repeating once that direction is released', () => {
    const h = new SteerHold();
    h.start('left');
    h.stop('right'); // the other key does not end this hold
    expect(h.held).toBe(true);
    h.stop('left');
    expect(h.held).toBe(false);
    expect(h.takeRepeats(delay + interval * 4)).toBe(0);
  });
});
