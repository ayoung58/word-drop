import { describe, expect, it } from 'vitest';
import { BUTTON_COMMANDS } from './controls';
import { SWIPE_DISTANCE, SwipeTracker } from './swipe';

/** Swipes from (100, 100) through the given points, and returns the commands that came out. */
function swipe(...points: [number, number][]) {
  const t = new SwipeTracker();
  t.begin(100, 100);
  return points.map(([x, y]) => t.move(x, y)).filter((c) => c !== null);
}

describe('SwipeTracker', () => {
  it('moves the piece one cell right, left or down', () => {
    expect(swipe([100 + SWIPE_DISTANCE, 100])).toEqual([BUTTON_COMMANDS.right]);
    expect(swipe([100 - SWIPE_DISTANCE, 100])).toEqual([BUTTON_COMMANDS.left]);
    expect(swipe([100, 100 + SWIPE_DISTANCE])).toEqual([BUTTON_COMMANDS.down]);
  });

  it('ignores a small movement, so a shaky tap is not a swipe', () => {
    const d = SWIPE_DISTANCE - 1;
    expect(swipe([100 + d, 100], [100, 100 + d], [100 - d, 100 - d])).toEqual([]);
  });

  it('answers as soon as the finger has gone far enough, and adds up small steps', () => {
    expect(swipe([110, 100], [120, 100], [130, 100])).toEqual([BUTTON_COMMANDS.right]);
  });

  it('moves one cell for one swipe, however long it is', () => {
    expect(swipe([130, 100], [200, 100], [300, 100], [300, 300])).toEqual([BUTTON_COMMANDS.right]);
  });

  it('goes by the longer direction when the swipe is slanted', () => {
    expect(swipe([140, 115])).toEqual([BUTTON_COMMANDS.right]);
    expect(swipe([115, 140])).toEqual([BUTTON_COMMANDS.down]);
  });

  it('does nothing for a swipe up', () => {
    expect(swipe([100, 60], [100, 20])).toEqual([]);
  });

  it('works again after the finger was lifted', () => {
    const t = new SwipeTracker();
    t.begin(100, 100);
    expect(t.move(140, 100)).toEqual(BUTTON_COMMANDS.right);
    t.end();
    t.begin(140, 100);
    expect(t.move(180, 100)).toEqual(BUTTON_COMMANDS.right);
  });

  it('ignores a movement that did not begin on the board, and one after the finger was lifted', () => {
    const t = new SwipeTracker();
    expect(t.move(500, 100)).toBeNull();
    t.begin(100, 100);
    t.end();
    expect(t.move(500, 100)).toBeNull();
  });
});
