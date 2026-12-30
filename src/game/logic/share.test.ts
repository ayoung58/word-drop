import { describe, expect, it } from 'vitest';
import { BOARD_H, BOARD_W } from '../../core/config';
import { createGame, step } from '../../core/game';
import { createGrid, setCell } from '../../core/board';
import { evaluate } from '../../core/scoring';
import { createDictionary } from '../../core/words';
import type { GameState } from '../../core/types';
import { boardRows, EMOJI, shareResult, shareText } from './share';

const dict = createDictionary(['CAT', 'DOG', 'STARE']);

/** A board with the given letters ('.' empty, '#' filler) at the bottom rows, nothing else. */
function boardWith(lines: string[]): GameState {
  const s = { ...createGame(1), piece: null, grid: createGrid() };
  lines.forEach((line, i) => {
    const row = BOARD_H - lines.length + i;
    [...line].forEach((ch, col) => {
      if (ch === '#') setCell(s.grid, row, col, { kind: 'filler' });
      else if (ch !== '.') setCell(s.grid, row, col, { kind: 'letter', letter: ch });
    });
  });
  return s;
}

describe('boardRows', () => {
  it('has one character per cell, the size of the board', () => {
    const s = createGame(1);
    const rows = boardRows(s, evaluate(s, dict));
    expect(rows).toHaveLength(BOARD_H);
    expect(rows.every((r) => r.length === BOARD_W)).toBe(true);
  });

  it('marks fillers, closed words, open words, bad runs, lone letters and empty cells, and never shows a letter', () => {
    const s = boardWith(['CAT#Q.XZ']);
    const rows = boardRows(s, evaluate(s, dict));
    // C A T are a closed word (filler right of T, edge left of C), # is a filler, Q is a lone letter, . is empty, X Z are a bad run.
    expect(rows[BOARD_H - 1]).toBe('GGGFL.RR');
    expect(rows.slice(0, BOARD_H - 1).every((r) => r === '.'.repeat(BOARD_W))).toBe(true);
    // None of the board's letters (C A T Q X Z) appear, only cell codes.
    expect(rows.join('')).toMatch(/^[FRGYL.]+$/);
  });

  it('marks a valid word that is not closed yet as open', () => {
    const s = boardWith(['.CAT....']);
    expect(boardRows(s, evaluate(s, dict))[BOARD_H - 1]).toBe('.YYY....');
  });

  it('shows a letter that is in a scored word and in a bad run as red: the penalty is real, so it is shown', () => {
    // CAT across is closed (edge to filler). Under the C a letter makes a two-letter bad run down.
    const s = boardWith(['CAT#....', 'Q.......']);
    const rows = boardRows(s, evaluate(s, dict));
    expect(rows[BOARD_H - 2]?.[0]).toBe('R');
    expect(rows[BOARD_H - 2]?.slice(1, 3)).toBe('GG');
  });
});

describe('shareResult', () => {
  it('counts the closed words and the length of the longest', () => {
    const s = boardWith(['CAT#....', 'STARE#..']);
    const e = evaluate(s, dict);
    const r = shareResult(s, e, 61_000);
    expect(r.score).toBe(e.score);
    expect(r).toMatchObject({ timeMs: 61_000, words: 2, longest: 5 });
  });

  it('has no words and a longest of 0 for an empty board', () => {
    const s = createGame(1);
    expect(shareResult(s, evaluate(s, dict), 0)).toMatchObject({ words: 0, longest: 0 });
  });

  it('does not count open words', () => {
    const s = boardWith(['.CAT....']);
    expect(shareResult(s, evaluate(s, dict), 0)).toMatchObject({ words: 0, longest: 0 });
  });

  it('works on a board from real play', () => {
    let s = createGame(4);
    for (let i = 0; i < 60; i++) s = step(s, { type: 'drop' });
    expect(shareResult(s, evaluate(s, dict), 0).rows).toHaveLength(BOARD_H);
  });
});

describe('shareText', () => {
  const result = { score: 42, timeMs: 61_000, words: 5, longest: 6, rows: ['GGFRL...', 'Y.......'] };
  const text = shareText('2026-11-28', result, 3, { streak: 4, longestStreak: 9 });
  const lines = text.split('\n');

  it('starts with the game name and the date', () => {
    expect(lines[0]).toBe('WORDROP Daily 2026-11-28');
  });

  it('gives the score, the words and the longest word length', () => {
    expect(lines[1]).toBe('Score 42 \u00b7 5 words \u00b7 longest 6');
  });

  it('gives the tries and the streak with the longest streak', () => {
    expect(lines[2]).toBe('3 tries \u00b7 Streak 4 (longest 9)');
  });

  it('ends with the board as colored squares, one line per row', () => {
    expect(lines.slice(3)).toEqual([`${EMOJI.G}${EMOJI.G}${EMOJI.F}${EMOJI.R}${EMOJI.L}${EMOJI['.']}${EMOJI['.']}${EMOJI['.']}`, `${EMOJI.Y}${EMOJI['.']}${EMOJI['.']}${EMOJI['.']}${EMOJI['.']}${EMOJI['.']}${EMOJI['.']}${EMOJI['.']}`]);
  });

  it('says "1 word" and "1 try" in the singular and leaves out "longest" when there is no word', () => {
    const one = shareText('2026-11-28', { ...result, words: 1, longest: 3 }, 1, { streak: 1, longestStreak: 1 }).split('\n');
    expect(one[1]).toBe('Score 42 \u00b7 1 word \u00b7 longest 3');
    expect(one[2]).toBe('1 try \u00b7 Streak 1');
    const none = shareText('2026-11-28', { ...result, words: 0, longest: 0 }, 2, { streak: 0, longestStreak: 0 }).split('\n');
    expect(none[1]).toBe('Score 42 \u00b7 0 words');
  });

  it('shows a negative score with a minus sign', () => {
    expect(shareText('2026-11-28', { ...result, score: -6 }, 1, { streak: 1, longestStreak: 1 })).toContain('Score -6');
  });
});
