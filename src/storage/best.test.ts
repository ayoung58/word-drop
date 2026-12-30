import { describe, expect, it } from 'vitest';
import { beats } from './best';

describe('beats (which of two results is better)', () => {
  it('goes by the score first, whatever the times are', () => {
    expect(beats({ score: 20, timeMs: 90_000 }, { score: 19, timeMs: 1_000 })).toBe(true);
    expect(beats({ score: 19, timeMs: 1_000 }, { score: 20, timeMs: 90_000 })).toBe(false);
  });

  it('gives a tie to the faster game', () => {
    expect(beats({ score: 20, timeMs: 1_000 }, { score: 20, timeMs: 2_000 })).toBe(true);
    expect(beats({ score: 20, timeMs: 2_000 }, { score: 20, timeMs: 1_000 })).toBe(false);
  });

  it('is false for two equal results, so the earlier one stays', () => {
    expect(beats({ score: 20, timeMs: 1_000 }, { score: 20, timeMs: 1_000 })).toBe(false);
    expect(beats({ score: 20, timeMs: null }, { score: 20, timeMs: null })).toBe(false);
  });

  it('counts an unknown time as slower than any known one', () => {
    expect(beats({ score: 20, timeMs: 9_999_999 }, { score: 20, timeMs: null })).toBe(true);
    expect(beats({ score: 20, timeMs: null }, { score: 20, timeMs: 9_999_999 })).toBe(false);
  });

  it('works for negative scores', () => {
    expect(beats({ score: -3, timeMs: 5 }, { score: -4, timeMs: 1 })).toBe(true);
  });
});
