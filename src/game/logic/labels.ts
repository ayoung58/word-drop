// What the screen shows, decided in plain functions with no Phaser, so Vitest can check it.
// The Phaser views (Buttons, BoardView) only draw what these return.
import { letterValue, LOOK_AHEAD } from '../../core/config';
import { buttonPreview } from '../../core/pieces';
import type { BadRun, GameState, LetterType, PieceKind, WordHit } from '../../core/types';

export type PieceFace = 'letter' | 'wildcard' | 'filler';

/**
 * How a piece is drawn. A wildcard that fell from a bag is a vowel or consonant to the rules (it can be switched and
 * reserved like one), but the player must see that it is a wildcard, so the letter decides and not the kind.
 */
export function pieceFace(kind: PieceKind, letter: string | null): PieceFace {
  if (kind === 'filler') return 'filler';
  return kind === 'wildcard' || letter === '?' ? 'wildcard' : 'letter';
}

/** A small picture of a piece, for the buttons and the look-ahead column. */
export interface BlockPicture {
  face: PieceFace;
  letter: string;
  /** Null where a number would say nothing: a filler has no letter, and a wildcard is worth 0. */
  points: number | null;
}

export function blockPicture(kind: PieceKind, letter: string | null): BlockPicture {
  const face = pieceFace(kind, letter);
  if (face === 'filler') return { face, letter: '', points: null };
  if (face === 'wildcard') return { face, letter: '?', points: null };
  return { face, letter: letter ?? '', points: letterValue(letter ?? '') };
}

/** The look-ahead column: for each kind, the letter on its button (lit, because it comes first), then the ones after it. */
export function lookAhead(state: GameState): Record<LetterType, BlockPicture[]> {
  const preview = buttonPreview(state);
  const column = (type: LetterType): BlockPicture[] => [preview[type].now, ...preview[type].upcoming].slice(0, LOOK_AHEAD).map((letter) => blockPicture(type, letter));
  return { vowel: column('vowel'), consonant: column('consonant') };
}

/** How many uses a powerup has left, e.g. "x2" with a real times sign. */
export const chargesLeft = (n: number): string => `\u00d7${n}`;

export type WordMark = 'scored' | 'open';

/** Which letters belong to a scored word or an open word. A letter shared by both counts as scored. Keys are "row,col". */
export function markWords(words: readonly WordHit[]): Map<string, WordMark> {
  const marks = new Map<string, WordMark>();
  for (const w of words) {
    for (const [r, c] of w.cells) {
      const key = `${r},${c}`;
      if (w.closed) marks.set(key, 'scored');
      else if (!marks.has(key)) marks.set(key, 'open');
    }
  }
  return marks;
}

/** Letters that sit in a run that is not a word (they cost points). Keys are "row,col". */
export function badCells(badRuns: readonly BadRun[]): Set<string> {
  return new Set(badRuns.flatMap((run) => run.cells.map(([r, c]) => `${r},${c}`)));
}

/** Keys of the palette colors a placed letter can be filled with. */
export type TileFill = 'tile' | 'open' | 'ok' | 'x2' | 'x3';

/**
 * Fill behind a placed letter. A premium square wins over the word state, so the player can always see
 * which letters sit on an x2 or x3 square, even when the letter is wrong or its word is still open.
 * (The word state is still shown by the border, and a bad run never gets the multiplier: that is in core.)
 */
export function tileFill(word: 'none' | WordMark, premium: number): TileFill {
  if (premium === 3) return 'x3';
  if (premium === 2) return 'x2';
  return word === 'scored' ? 'ok' : word === 'open' ? 'open' : 'tile';
}

/** The number line of the shovel column, e.g. "(-10)". Null until the shovel has been used. */
export function shovelPenaltyCaption(spent: number): string | null {
  return spent > 0 ? `(-${spent})` : null;
}