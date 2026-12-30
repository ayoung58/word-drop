import { describe, expect, it } from 'vitest';
import { LOOK_AHEAD } from '../../core/config';
import { createGame, step } from '../../core/game';
import type { BadRun, WordHit } from '../../core/types';
import { badCells, blockPicture, chargesLeft, lookAhead, markWords, pieceFace, shovelPenaltyCaption, tileFill } from './labels';

const word = (cells: [number, number][], closed: boolean): WordHit => ({ text: 'CAT', cells, direction: 'across', closed, points: 0 });
const run = (cells: [number, number][]): BadRun => ({ text: 'XQ', cells, direction: 'across', penalty: 0 });

describe('pieceFace', () => {
  it('draws a letter, a filler and a wildcard each in their own way', () => {
    expect(pieceFace('vowel', 'A')).toBe('letter');
    expect(pieceFace('consonant', 'T')).toBe('letter');
    expect(pieceFace('filler', null)).toBe('filler');
    expect(pieceFace('wildcard', '?')).toBe('wildcard');
  });

  it('draws a wildcard that fell from a bag as a wildcard, although its kind is vowel or consonant', () => {
    expect(pieceFace('vowel', '?')).toBe('wildcard');
    expect(pieceFace('consonant', '?')).toBe('wildcard');
  });
});

describe('blockPicture', () => {
  it('shows a letter with its points', () => {
    expect(blockPicture('vowel', 'E')).toEqual({ face: 'letter', letter: 'E', points: 1 });
    expect(blockPicture('consonant', 'Q')).toEqual({ face: 'letter', letter: 'Q', points: 10 });
  });

  it('shows a filler as a bare dark block, with no letter and no number', () => {
    expect(blockPicture('filler', null)).toEqual({ face: 'filler', letter: '', points: null });
  });

  it('shows a question mark for the powerup and for a wildcard from a bag', () => {
    const wild = { face: 'wildcard', letter: '?', points: null };
    expect(blockPicture('wildcard', '?')).toEqual(wild);
    expect(blockPicture('consonant', '?')).toEqual(wild);
  });
});

describe('lookAhead', () => {
  it('has five vowels and five consonants', () => {
    const ahead = lookAhead(createGame(3));
    expect(LOOK_AHEAD).toBe(5);
    expect(ahead.vowel).toHaveLength(5);
    expect(ahead.consonant).toHaveLength(5);
  });

  it('starts with the letter on the button, then the four after it', () => {
    const s = createGame(3);
    // The vowel is falling, so it is not in its queue any more; the consonant on the button is still the head of its queue.
    expect(lookAhead(s).vowel.map((b) => b.letter)).toEqual([s.piece?.letter, ...s.vowelQueue.slice(0, 4)]);
    expect(lookAhead(s).consonant.map((b) => b.letter)).toEqual(s.consonantQueue.slice(0, 5));
  });

  it('keeps the lit letter the same as the button after a switch and after storing a piece', () => {
    let s = step(createGame(3), { type: 'switch', to: 'consonant' });
    expect(lookAhead(s).consonant[0]?.letter).toBe(s.piece?.letter);
    s = step(s, { type: 'reserve' });
    expect(lookAhead(s).consonant[0]?.letter).toBe(s.piece?.letter);
    expect(lookAhead(s).vowel[0]?.letter).toBe(s.vowelQueue[0]);
  });

  it('moves up by one when a piece has landed', () => {
    let s = createGame(3);
    const before = lookAhead(s).vowel;
    while (s.placed < 1) s = step(s, { type: 'drop' });
    // The letter that was lit has been placed, so the one after it is lit now.
    expect(lookAhead(s).vowel[0]).toEqual(before[1]);
  });
});

describe('chargesLeft', () => {
  it('is a times sign and the number', () => {
    expect(chargesLeft(2)).toBe('\u00d72');
    expect(chargesLeft(0)).toBe('\u00d70');
  });
});
describe('markWords', () => {
  it('marks closed words as scored and open ones as open', () => {
    const marks = markWords([word([[0, 0], [0, 1]], true), word([[1, 0]], false)]);
    expect(marks.get('0,0')).toBe('scored');
    expect(marks.get('1,0')).toBe('open');
  });

  it('lets a scored word win over an open word on a shared letter, in either order', () => {
    const closed = word([[0, 0]], true);
    const open = word([[0, 0]], false);
    expect(markWords([closed, open]).get('0,0')).toBe('scored');
    expect(markWords([open, closed]).get('0,0')).toBe('scored');
  });
});

describe('badCells', () => {
  it('lists every letter of every bad run, once', () => {
    const cells = badCells([run([[0, 0], [0, 1]]), run([[0, 1], [1, 1]])]);
    expect([...cells].sort()).toEqual(['0,0', '0,1', '1,1']);
  });

  it('is empty when there are no bad runs', () => {
    expect(badCells([]).size).toBe(0);
  });
});

describe('tileFill (the color behind a placed letter)', () => {
  const states = ['none', 'open', 'scored'] as const;

  it('uses the word color when the square has no premium', () => {
    expect(tileFill('none', 0)).toBe('tile');
    expect(tileFill('open', 0)).toBe('open');
    expect(tileFill('scored', 0)).toBe('ok');
  });

  it('uses the x2 color on an x2 square, whatever the letter is doing', () => {
    for (const word of states) expect(tileFill(word, 2), word).toBe('x2');
  });

  it('uses the x3 color on an x3 square, whatever the letter is doing', () => {
    for (const word of states) expect(tileFill(word, 3), word).toBe('x3');
  });
});

describe('shovelPenaltyCaption (next to the main score)', () => {
  it('is hidden until the shovel has been used', () => {
    expect(shovelPenaltyCaption(0)).toBeNull();
  });

  it('shows the total as a parenthesised negative, no prose', () => {
    expect(shovelPenaltyCaption(5)).toBe('(-5)');
    expect(shovelPenaltyCaption(15)).toBe('(-15)');
  });
});