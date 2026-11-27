import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { load, save } from './index';

/** A stand-in for the browser's localStorage, so these tests need no DOM library. */
function fakeStorage(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    data,
    getItem: (k: string): string | null => data.get(k) ?? null,
    setItem: (k: string, v: string): void => void data.set(k, v),
  };
}

const DEFAULTS = { bestScore: 0, streak: 0, lastPlayedDate: '' };

let fake: ReturnType<typeof fakeStorage>;
const use = (initial?: Record<string, string>): void => {
  fake = fakeStorage(initial);
  vi.stubGlobal('localStorage', fake);
};

beforeEach(() => use());
afterEach(() => vi.unstubAllGlobals());

describe('load', () => {
  it('gives the defaults when nothing has been saved', () => {
    expect(load()).toEqual(DEFAULTS);
  });

  it('gives the defaults when the saved text is not valid JSON', () => {
    use({ 'word-drop': '{not json' });
    expect(load()).toEqual(DEFAULTS);
  });

  it('gives the defaults when the saved text is empty', () => {
    use({ 'word-drop': '' });
    expect(load()).toEqual(DEFAULTS);
  });

  it('gives the defaults when storage cannot be read (private mode, blocked)', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('blocked');
      },
    });
    expect(load()).toEqual(DEFAULTS);
  });

  it('fills in a field that an older save does not have', () => {
    use({ 'word-drop': JSON.stringify({ bestScore: 42 }) });
    expect(load()).toEqual({ bestScore: 42, streak: 0, lastPlayedDate: '' });
  });

  it('keeps every field of a complete save', () => {
    const saved = { bestScore: 120, streak: 3, lastPlayedDate: '2026-11-25' };
    use({ 'word-drop': JSON.stringify(saved) });
    expect(load()).toEqual(saved);
  });

  it('returns a new object on every call, so changing one cannot change the defaults or the next load', () => {
    const a = load();
    a.bestScore = 999;
    expect(load()).toEqual(DEFAULTS);
    expect(load()).not.toBe(load());
  });
});

describe('save', () => {
  it('writes under the "word-drop" key as JSON', () => {
    const data = { bestScore: 55, streak: 2, lastPlayedDate: '2026-11-26' };
    save(data);
    expect(JSON.parse(fake.data.get('word-drop') ?? 'null')).toEqual(data);
  });

  it('can be read back by load', () => {
    const data = { bestScore: -4, streak: 1, lastPlayedDate: '2026-11-26' };
    save(data);
    expect(load()).toEqual(data);
  });

  it('replaces an earlier save', () => {
    save({ bestScore: 10, streak: 0, lastPlayedDate: '' });
    save({ bestScore: 30, streak: 0, lastPlayedDate: '' });
    expect(load().bestScore).toBe(30);
  });
});
