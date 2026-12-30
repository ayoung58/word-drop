import { describe, expect, it } from 'vitest';
import { BOARD_H, BOARD_W, MIN_WORD_LENGTH, SHOVEL_COST } from '../../core/config';
import { exampleView, INSTRUCTION_PAGES } from './instructions';
import type { ExampleBoard } from './instructions';

const page = (id: string) => {
  const found = INSTRUCTION_PAGES.find((p) => p.id === id);
  if (!found) throw new Error(`no page ${id}`);
  return found;
};
const allExamples = INSTRUCTION_PAGES.flatMap((p) => p.examples.map((example, index) => ({ page: p.id, index, example })));

describe('the instruction pages', () => {
  it('has at least a page each for the goal, walls, points, penalties, powerups and the end', () => {
    expect(INSTRUCTION_PAGES.map((p) => p.id)).toEqual(['goal', 'walls', 'points', 'penalty', 'runs', 'switching', 'reserve', 'powerups', 'ending']);
  });

  it('gives every page a unique id, a title and some text, so one page can be removed or edited alone', () => {
    const ids = INSTRUCTION_PAGES.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of INSTRUCTION_PAGES) {
      expect(p.title.length, p.id).toBeGreaterThan(0);
      expect(p.text.length, p.id).toBeGreaterThan(0);
      for (const line of p.text) expect(line.trim().length, p.id).toBeGreaterThan(0);
    }
  });

  it('takes the numbers in its text from the game settings, so it cannot go out of date', () => {
    const everything = INSTRUCTION_PAGES.flatMap((p) => p.text).join(' ');
    expect(everything).toContain(`${MIN_WORD_LENGTH} letters`);
    expect(everything).toContain(`${SHOVEL_COST} points`);
  });

  it('says that a word scores only when it is closed, and that a finished word replaces its penalty', () => {
    expect(page('walls').text.join(' ')).toMatch(/closed/i);
    expect(page('penalty').text.join(' ')).toMatch(/cost/i);
  });

  it('explains swiping, the look-ahead, the reserve and the clock, and no longer mentions Peek', () => {
    expect(page('goal').text.join(' ')).toMatch(/swipe/i);
    expect(page('reserve').text.join(' ')).toMatch(/column on the right.*same letter.*reserve/is);
    expect(page('ending').text.join(' ')).toMatch(/faster/i);
    expect(INSTRUCTION_PAGES.flatMap((p) => p.text).join(' ')).not.toMatch(/peek/i);
  });

  it('says what can be kept in the reserve, and that a reserved piece must be placed', () => {
    expect(page('reserve').text.join(' ')).toMatch(/letter, a filler or a wildcard.*must be placed/is);
  });

  it('says how Daily differs from Classic', () => {
    expect(page('ending').text.join(' ')).toMatch(/daily.*same pieces/is);
  });

  it('writes multipliers with the same sign as the board', () => {
    const everything = INSTRUCTION_PAGES.flatMap((p) => [...p.text, ...p.examples.map((e) => e.says)]).join(' ');
    expect(everything).toContain('×2');
    expect(everything).not.toMatch(/\bx ?\d/);
  });

  it('explains the early finish', () => {
    expect(page('ending').text.join(' ')).toMatch(/finish/i);
  });
});

describe('example boards', () => {
  it.each(allExamples)('$page example $index is a tidy rectangle that fits the board, using only known symbols', ({ example }) => {
    const width = example.rows[0]?.length ?? 0;
    expect(example.rows.length).toBeGreaterThan(0);
    expect(example.rows.length).toBeLessThanOrEqual(BOARD_H);
    expect(width).toBeGreaterThan(0);
    expect(width).toBeLessThanOrEqual(BOARD_W);
    for (const row of example.rows) {
      expect(row.length).toBe(width);
      expect(row).toMatch(/^[A-Z_.]+$/);
    }
    if (example.premium) {
      expect(example.premium).toHaveLength(example.rows.length);
      for (const row of example.premium) expect(row).toMatch(new RegExp(`^[.23]{${width}}$`));
    }
    expect(example.says.length).toBeGreaterThan(0);
  });

  const board = (rows: string[], premium?: string[]): ExampleBoard => ({ rows, premium, says: 'x' });

  describe('exampleView', () => {
    it('marks a valid word with no wall as open, and scores nothing', () => {
      const v = exampleView(board(['CAT_']));
      expect(v.cells[0]?.slice(0, 3).map((c) => c.word)).toEqual(['open', 'open', 'open']);
      expect(v.cells[0]?.[3]?.kind).toBe('empty');
      expect(v.score).toBe(0);
    });

    it('marks a word closed by a filler as scored, with its letters added up', () => {
      const v = exampleView(board(['CAT.']));
      expect(v.cells[0]?.slice(0, 3).map((c) => c.word)).toEqual(['scored', 'scored', 'scored']);
      expect(v.cells[0]?.[3]?.kind).toBe('filler');
      expect(v.score).toBe(3 + 1 + 1);
    });

    it('gives letters that are not a word a red border and a negative score', () => {
      const v = exampleView(board(['CA__']));
      expect(v.cells[0]?.slice(0, 2).map((c) => c.bad)).toEqual([true, true]);
      expect(v.score).toBe(-(3 + 1));
    });

    it('multiplies a closed word by the premium squares under it', () => {
      const v = exampleView(board(['DOG.'], ['.2..']));
      expect(v.cells[0]?.[1]?.premium).toBe(2);
      expect(v.score).toBe((2 + 1 + 2) * 2);
    });

    it('leaves a lone letter alone', () => {
      const v = exampleView(board(['E___']));
      expect(v.cells[0]?.[0]).toMatchObject({ kind: 'letter', word: 'none', bad: false });
      expect(v.score).toBe(0);
    });

    it('reads down as well as across', () => {
      const v = exampleView(board(['C', 'A', 'T', '.']));
      expect(v.score).toBe(5);
      expect(v.cells.map((r) => r[0]?.word)).toEqual(['scored', 'scored', 'scored', 'none']);
    });
  });

  // The numbers the pages promise. If the scoring rules change, these fail and the text needs another look.
  describe('what the pages promise', () => {
    const score = (id: string, index: number): number => {
      const example = page(id).examples[index];
      if (!example) throw new Error(`no example ${index} on ${id}`);
      return exampleView(example).score;
    };

    it('walls: an open word scores 0, then +5 once a filler closes it', () => {
      expect(score('walls', 0)).toBe(0);
      expect(score('walls', 1)).toBe(5);
    });

    it('points: a premium square doubles the whole word', () => {
      expect(score('points', 0)).toBe(10);
    });

    it('penalty: CA costs 4, CAT has no cost and no score yet, and CAT with a wall scores 5', () => {
      expect([0, 1, 2].map((i) => score('penalty', i))).toEqual([-4, 0, 5]);
    });

    it('runs: the pair of E costs 4, and the fourth E makes it -8 (two across, two down, 2 each)', () => {
      expect(score('runs', 0)).toBe(-4);
      expect(score('runs', 1)).toBe(-8);
    });
  });
});
