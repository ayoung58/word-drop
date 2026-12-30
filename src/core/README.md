# Word Drop core

Where this folder sits in the rest of the app is in [docs/CODE_STRUCTURE.md](../../docs/CODE_STRUCTURE.md). This file is how to call the rules.

The game rules as pure TypeScript. No Phaser, no DOM, no browser storage, no Math.random, no Date.now.
Tests use Vitest (`npm test`).

## Use

```ts
import { createGame, step, evaluate, createDictionary, parseWordList, buttonPreview, dailySeed, FALL_INTERVAL_MS } from './core';

const dict = createDictionary(parseWordList(wordListText)); // ENABLE, loaded by the view
let state = createGame(dailySeed('2026-11-24'));            // or any number for a Classic game

state = step(state, { type: 'moveLeft' });                  // every change goes through step()
state = step(state, { type: 'tick' });                      // the view sends one every FALL_INTERVAL_MS (fixed)

const { words, badRuns, score } = evaluate(state, dict);      // words: closed (scored) and open; badRuns: letters side by side that are not a word (penalised)
const buttons = buttonPreview(state);                       // for each pool: the letter on its button, and the look-ahead after it
```

`step` never changes the state you pass in. Invalid actions (switching back, no charges, shoveling an empty cell) return an unchanged copy.

## Actions

`moveLeft`, `moveRight`, `drop` (soft drop), `tick` (gravity), `switch` (to `vowel`, `consonant` or `filler`), `wildcard`, `reserve` (store the falling piece, or use the stored one), `freeze`, `shovel` (with `row` and `col`).

## Rules in code

- `config.ts`: board size, `MIN_WORD_LENGTH`, costs (`FILLER_COST` is 0 for now), `FALL_INTERVAL_MS`, the Scrabble `TILE_SET` (points and copies), the vowel and consonant bags derived from it, powerup counts.
- `pieces.ts`: one-way switching, when the reserve can be used, letters returned to their queue, button previews and look-ahead. Vowels and consonants have separate random sequences. The next piece starts as the last type chosen (filler included, wildcard excluded).
- `scoring.ts`: whole-run words, closed by edge or filler, across and down, premium multipliers, wildcards. Any other run of 2 or more letters is a bad run and costs the plain points of its letters. `evaluate` takes an optional `minLength` to try other minimum lengths.
- `game.ts`: spawning, falling, locking, powerups, game over.

## Differences from the HTML prototype

- Freeze lasts `FREEZE_TICKS` gravity ticks instead of 6 seconds, so the core stays deterministic. The view just keeps sending ticks.
- Pause, and the pause while the shovel is armed, are view jobs: stop sending ticks.
- Premium squares come from the seed, so a daily board is the same for everyone.
- The word list is passed in. The prototype's small list and suffix shortcut are gone; use a real list (ENABLE).
- Wildcard words are matched by pattern against the dictionary.

## Not included yet

Rendering, input, sound, saved scores, the limited-pool mode, leaderboards and versus. To verify scores on a server later, store `seed` plus the list of actions and replay them through `step`.
