import { describe, expect, it } from 'vitest';
import { cellAt } from './board';
import { createGame, step } from './game';
import type { Action, GameState, SwitchTarget } from './types';

/**
 * Plays `count` pieces, choosing the type of each with `choose`, and returns the letters in the order they were placed.
 * The board is dug out as it goes, so a long game does not end.
 */
function lettersPlaced(seed: number, count: number, choose: (i: number) => SwitchTarget): Record<'vowel' | 'consonant', string[]> {
  const out = { vowel: [] as string[], consonant: [] as string[] };
  let s: GameState = createGame(seed);
  const act = (a: Action): void => void (s = step(s, a));
  for (let i = 0; i < count; i++) {
    act({ type: 'switch', to: choose(i) });
    const p = s.piece;
    if (!p) throw new Error('no piece');
    if (p.letter && (p.kind === 'vowel' || p.kind === 'consonant')) out[p.kind].push(p.letter);
    const placed = s.placed;
    while (s.placed === placed) act({ type: 'drop' });
    for (let c = 0; c < 8; c++) if (cellAt(s.grid, 9, c)) act({ type: 'shovel', row: 9, col: c });
  }
  return out;
}

// What makes a Daily leaderboard fair: the letters are the same for everyone, whatever order they pick the types in.
describe('the vowel and consonant sequences', () => {
  it('do not depend on the order in which the player chooses types', () => {
    const vowelsFirst = lettersPlaced(2026, 60, (i) => (i < 30 ? 'vowel' : 'consonant'));
    const consonantsFirst = lettersPlaced(2026, 60, (i) => (i < 30 ? 'consonant' : 'vowel'));
    const mixed = lettersPlaced(2026, 60, (i) => (i % 2 ? 'vowel' : 'consonant'));
    expect(vowelsFirst.vowel).toHaveLength(30);
    expect(consonantsFirst).toEqual(vowelsFirst);
    expect(mixed).toEqual(vowelsFirst);
  });

  it('are different for another seed', () => {
    expect(lettersPlaced(1, 40, (i) => (i % 2 ? 'vowel' : 'consonant'))).not.toEqual(lettersPlaced(2, 40, (i) => (i % 2 ? 'vowel' : 'consonant')));
  });
});
