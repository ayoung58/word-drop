// The How to play pages, as plain data. Each page stands alone: to change a rule's explanation, edit one page;
// to drop a feature, delete one page. Numbers in the text come from the game settings so they cannot go stale.
// Every example board is scored by core's own `evaluate`, so the numbers printed under it are never hand-typed.
import { createGrid } from '../../core/board';
import { BOARD_H, BOARD_W, FILLER_COST, MIN_WORD_LENGTH, SHOVEL_COST } from '../../core/config';
import { evaluate } from '../../core/scoring';
import { createDictionary } from '../../core/words';
import { badCells, markWords } from './labels';

/**
 * A small board to look at. In `rows`: a letter, `.` for a filler and `_` for an empty cell.
 * The top and left edges of the example are the real board edges, so a word that touches them is closed on that side.
 */
export interface ExampleBoard {
  rows: string[];
  /** Same shape as `rows`: `2` or `3` for a premium square, `.` for none. */
  premium?: string[];
  /** One line under the board. The score is added by the screen from `exampleView`. */
  says: string;
}

export interface InstructionPage {
  id: string;
  title: string;
  /** One paragraph per entry. */
  text: string[];
  examples: ExampleBoard[];
}

const fillerLine = FILLER_COST === 0 ? 'Fillers are free.' : `A filler costs ${FILLER_COST} points.`;

// The penalty explanation (pages 'penalty' and 'runs') describes the rule as built. Whether a run of several
// pairs should cost each pair or only its letters once is an open design question (roadmap, M8); if it changes, edit these two pages.
const PAGES: InstructionPage[] = [
  {
    id: 'goal',
    title: 'THE GOAL',
    text: [
      `Pieces fall one at a time onto a board of ${BOARD_W} by ${BOARD_H}. Each one is a vowel, a consonant or a black filler block.`,
      'Build words across (left to right) and down (top to bottom), like a crossword.',
      'Your score is live: it goes up when you make words and down when you break them.',
    ],
    examples: [],
  },
  {
    id: 'walls',
    title: 'WALLS CLOSE WORDS',
    text: [
      `A word needs at least ${MIN_WORD_LENGTH} letters. It only scores once it is closed: a wall on both ends, either the edge of the board or a filler.`,
      `${fillerLine} Use them like the black squares in a crossword.`,
      'Yellow means a real word that is not closed yet. Green means it is closed and has scored.',
    ],
    examples: [
      { rows: ['CAT_'], says: 'Open: no wall after it yet.' },
      { rows: ['CAT.'], says: 'The filler closes it.' },
    ],
  },
  {
    id: 'points',
    title: 'POINTS',
    text: [
      'Every letter is worth Scrabble points, shown in the corner of the tile. Rare letters are worth more.',
      'A word scores the points of its letters. A wildcard is worth 0.',
      'A square marked x2 or x3 multiplies the whole word. If a word covers several, they multiply together.',
    ],
    examples: [{ rows: ['DOG.'], premium: ['.2..'], says: '(2 + 1 + 2) x 2' }],
  },
  {
    id: 'penalty',
    title: 'MISTAKES COST POINTS',
    text: [
      'Two or more letters side by side that do not make a word cost the points of their letters. This counts even while you are still building.',
      'A letter on its own is never a mistake.',
      'When the letters become a real word the cost goes away. The word only adds points once it is closed.',
    ],
    examples: [
      { rows: ['CA__'], says: 'Not a word: C + A cost 4.' },
      { rows: ['CAT_'], says: 'A word, but not closed: no cost, no score.' },
      { rows: ['CAT.'], says: 'Closed: it scores.' },
    ],
  },
  {
    id: 'runs',
    title: 'EVERY ROW AND COLUMN',
    text: [
      'Each row and each column is checked on its own, so one letter can be charged twice: once across and once down.',
      'Watch out for blocks of the same letter. Adding one E to the corner below makes four pairs, each costing 2.',
    ],
    examples: [
      { rows: ['E_', 'EE'], says: 'Two pairs: 2 + 2.' },
      { rows: ['EE', 'EE'], says: 'Four pairs: 2 + 2 + 2 + 2.' },
    ],
  },
  {
    id: 'powerups',
    title: 'SWITCHING AND POWERUPS',
    text: [
      'The Vowel, Consonant and Filler buttons change the falling piece. Once you leave a type you cannot go back to it for that piece, and the drop starts again from the top.',
      'The next piece starts as the last type you chose.',
      'Wildcard: the piece fits any letter. Peek: shows the letter after the next one. Freeze: stops the fall for a few seconds.',
      `Shovel: tap a tile to remove it for ${SHOVEL_COST} points. The tiles above fall.`,
    ],
    examples: [],
  },
  {
    id: 'ending',
    title: 'ENDING THE GAME',
    text: [
      'The game ends when no new piece can enter the board. Your best score is saved.',
      'You can end it early with the Finish button (the flag). The empty spaces fill with free fillers, which close any open words so they score.',
      'The pause button opens a menu: you can exit and continue the game later.',
    ],
    examples: [],
  },
];

export const INSTRUCTION_PAGES: readonly InstructionPage[] = PAGES;

/** How one cell of an example is drawn. */
export interface ExampleCell {
  kind: 'empty' | 'filler' | 'letter';
  letter: string;
  word: 'none' | 'open' | 'scored';
  /** 0, 2 or 3. */
  premium: number;
  /** Part of a run that is not a word (red border). */
  bad: boolean;
}

export interface ExampleView {
  cells: ExampleCell[][];
  /** What core says the board scores. */
  score: number;
}

/** The only words the examples know, so what they show never depends on the big word list. */
const EXAMPLE_WORDS = createDictionary(['CAT', 'DOG']);

/** Scores an example with the real rules and says how each cell should look. */
export function exampleView(example: ExampleBoard): ExampleView {
  const grid = createGrid();
  const premium = Array.from({ length: BOARD_H }, () => Array<number>(BOARD_W).fill(0));
  example.rows.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const cell = grid[r];
      if (!cell) return;
      if (ch === '.') cell[c] = { kind: 'filler' };
      else if (ch !== '_') cell[c] = { kind: 'letter', letter: ch };
    });
  });
  example.premium?.forEach((row, r) => {
    [...row].forEach((ch, c) => {
      const line = premium[r];
      if (line && (ch === '2' || ch === '3')) line[c] = Number(ch);
    });
  });
  const result = evaluate({ grid, premium, spent: 0 }, EXAMPLE_WORDS);
  const marks = markWords(result.words);
  const bad = badCells(result.badRuns);
  const cells = example.rows.map((row, r) =>
    [...row].map((ch, c): ExampleCell => {
      const key = `${r},${c}`;
      const kind = ch === '.' ? 'filler' : ch === '_' ? 'empty' : 'letter';
      return { kind, letter: kind === 'letter' ? ch : '', word: marks.get(key) ?? 'none', premium: premium[r]?.[c] ?? 0, bad: bad.has(key) };
    }),
  );
  return { cells, score: result.score };
}
