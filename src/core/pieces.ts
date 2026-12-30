import { CONSONANT_BAG, LOOK_AHEAD, QUEUE_LENGTH, VOWEL_BAG } from './config';
import { pickChar } from './rng';
import type { GameState, LetterType, Piece, PieceKind } from './types';

/** Tops both letter queues up to QUEUE_LENGTH. Mutates the state it is given. */
export function refillQueues(s: GameState): void {
  while (s.vowelQueue.length < QUEUE_LENGTH) s.vowelQueue.push(pickChar(s.rng.vowel, VOWEL_BAG));
  while (s.consonantQueue.length < QUEUE_LENGTH) s.consonantQueue.push(pickChar(s.rng.consonant, CONSONANT_BAG));
}

/** Puts the letter a piece is holding back at the front of its queue. Mutates the state. */
export function returnLetter(s: GameState, piece: Piece): void {
  if (!piece.letter) return;
  if (piece.kind === 'vowel') s.vowelQueue.unshift(piece.letter);
  else if (piece.kind === 'consonant') s.consonantQueue.unshift(piece.letter);
}

/**
 * Whether the reserve button does anything now. Not in the turn a piece was put in, and not for a piece that came
 * out of it. The wildcard powerup cannot go in (an unused charge is already saved), but it can be swapped out.
 */
export function canUseReserve(s: GameState): boolean {
  const p = s.piece;
  if (!p || p.fromReserve || s.reserveLocked) return false;
  return s.reserve !== null || p.kind !== 'wildcard';
}

/**
 * Changes a piece to another kind. The letter it was holding goes back to the front
 * of its queue, so switching away and back never burns letters. Mutates the state.
 */
export function setPieceKind(s: GameState, piece: Piece, kind: PieceKind): void {
  returnLetter(s, piece);
  piece.kind = kind;
  piece.letter = null;
  // The next piece starts as the last type the player chose, filler included. The wildcard is
  // left out: it is a one-off powerup, so the piece after it goes back to vowel or consonant.
  if (kind !== 'wildcard') s.lastType = kind;
  if (kind === 'vowel' || kind === 'consonant') {
    const queue = kind === 'vowel' ? s.vowelQueue : s.consonantQueue;
    piece.letter = queue.shift() ?? null;
    refillQueues(s);
  } else if (kind === 'wildcard') {
    piece.letter = '?';
  }
}

export interface PoolPreview {
  /** The letter you would get by choosing this pool now. */
  now: string;
  /** The LOOK_AHEAD letters after that, soonest first. */
  upcoming: string[];
}

/** What the vowel and consonant buttons and the look-ahead should show. */
export function buttonPreview(s: GameState): Record<LetterType, PoolPreview> {
  const preview = (type: LetterType): PoolPreview => {
    const queue = type === 'vowel' ? s.vowelQueue : s.consonantQueue;
    // A piece from the reserve is not the next letter of its bag, so the button shows the queue instead.
    const active = s.piece?.kind === type && !s.piece.fromReserve;
    return active
      ? { now: s.piece?.letter ?? '', upcoming: queue.slice(0, LOOK_AHEAD) }
      : { now: queue[0] ?? '', upcoming: queue.slice(1, LOOK_AHEAD + 1) };
  };
  return { vowel: preview('vowel'), consonant: preview('consonant') };
}
