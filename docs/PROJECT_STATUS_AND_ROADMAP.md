# Word Drop: Project Status and Roadmap

*Written 23 November 2026, after the "prototype V1" commit. Updated 25 November 2026 after the M0 code work, after the first ten playtest games (M1 feedback, section 2.8), and again after M2 (the screen logic moved out of Phaser, section 2.3). This is the engineering status and plan. The game design itself lives in `docs/GDD.md` (the GDD). The project rules live in `.cursor/rules/word-drop.mdc`. Credits and licences are in `CREDITS.md`.*

*Update this file at the end of each milestone: tick things off, move finished items into section 2, and add new findings to section 4.*

## Contents

1. [Summary](#1-summary)
2. [What is implemented](#2-what-is-implemented)
3. [MVP checklist against the GDD](#3-mvp-checklist-against-the-gdd)
4. [Things to fix and files to populate](#4-things-to-fix-and-files-to-populate)
5. [Testing strategy and test backlog](#5-testing-strategy-and-test-backlog)
6. [Roadmap in milestones](#6-roadmap-in-milestones)
7. [Decisions needed from you](#7-decisions-needed-from-you)
8. [Appendix: file map, commands, phone playtest checklist](#8-appendix)

---

## 1. Summary

| Area | Status |
| --- | --- |
| Game rules (`src/core`) | Done and tested (minimum word length 3, bad-run penalties, Scrabble letter frequencies, free fillers, fixed fall speed). Missing: game modes (Daily, Limited pool). |
| Playable screen (Phaser) | Done as a first version: board, touch buttons, powerups, pause, shovel, game over, animations, sound. Checked by hand in a desktop browser only, not yet on the S23. |
| Word list | **Added** (`enable.txt` plus two spare lists, all identical to upstream). Loads and filters correctly in tests (about 80,600 words of 3 to 8 letters). Not yet played with by hand, which is M1. |
| Quality gates | TypeScript `strict` on, 331 tests in 17 files (including architecture guards and screen-logic tests), CI workflow written (needs your first push to run). |
| Saved data | Best score, settings (sound, reduced motion) and one saved game per mode are saved through `src/storage`. The streak is only a data shape, with no logic yet (M4.3). |
| Menu, settings, instructions | **Done in M4.1** (493 tests in 24 files): menu, Continue / New game popup, text instructions with example boards, settings, pause menu, finish early, autosave. |
| Guided tutorial | **Code done in M4.2** (11 interactive lessons, forced controls, skippable, replayable from Settings and the pause menu). Waiting for your review and your own edits to the lessons. |
| Daily mode, streak | Not started (M4.3). Daily is shown on the menu as "Coming soon". |
| Web deployment, installable web app | Not started. |
| Android (Capacitor, cloud build, Play) | Not started. |
| Automated tests for the screen code | **Done in M2.** Pause, shovel, restart, gravity timing and game over are plain code in `src/game/logic/` with tests. The Phaser files only draw. |

**Where you are in the GDD schedule:** the Week 1 items are done except "load a real word list" and "touch controls working on your S23" (built, untested on the phone). Roughly half of Week 2 (board, HUD, powerup buttons, theme, sound, pause, game over) is also built.

**The single most important next step** is to play the real game with the word list and look into the unexplained instant Game Over (M1). The word list is now in, but nobody has played with it by hand yet.

---

## 2. What is implemented

### 2.1 Architecture (follows the rules file)

```
src/core      Pure rules. No Phaser, no browser. Deterministic (seeded rng).
src/game      Phaser scenes and views. Draws state, sends actions to core.
src/ui        theme.ts: every color, size, radius, font and layout number.
src/audio     Synthesized sound effects (Web Audio), no audio files.
src/storage   Saved data (localStorage today, swappable).
src/main.ts   Entry point: starts the Phaser game.
```

The data flow is one loop: a player action (touch, key) or a gravity tick goes into `step(state, action)` in core, which returns the new state. A `PlaySession` (`src/game/logic/session.ts`, no Phaser) owns that loop: it calls `step`, compares the old and new state (`events.ts`) and hands `Play.ts` a list of events (animations and sounds) plus how much to redraw. The scene and views only draw what the session says.

### 2.2 Core (`src/core`)

| File | What it does |
| --- | --- |
| `config.ts` | Board size 8x10, `MIN_WORD_LENGTH` (3), costs (filler 0, shovel 5), peek and freeze lengths, starting charges (2 each), `FALL_INTERVAL_MS` (700, fixed), and the Scrabble `TILE_SET` (points and copies per letter) with the vowel and consonant bags and `LETTER_VALUES` derived from it. `letterValue(letter)` looks up points. |
| `types.ts` | `GameState`, `Piece`, `Cell`, `Action`, `WordHit`, `BadRun`, `Evaluation`. State is plain data (cloneable, savable, replayable). |
| `rng.ts` | Seeded random generator, `hashSeed`, `dailySeed(date)`. |
| `words.ts` | `createDictionary` (case-insensitive, length filter that defaults to `MIN_WORD_LENGTH`, `?` wildcard lookup), `parseWordList`. |
| `board.ts` | Grid, premium squares (five x2, three x3), column collapse for the shovel, spawn column, bounds helpers. |
| `pieces.ts` | Letter queues, one-way type switching, button previews (current and next letter), remembering the last type chosen (vowel, consonant or filler). |
| `scoring.ts` | `evaluate`: finds whole-run words across and down, marks them closed or open, applies premium multipliers, finds bad runs (two or more letters that are not a word) and subtracts their letters, subtracts filler and shovel costs. Takes an optional `minLength`. |
| `game.ts` | `createGame(seed)`, `step(state, action)`: moving, falling, locking, switching, wildcard, peek, freeze, shovel, game over. Never mutates its input. |
| `index.ts` | Re-exports everything. |

Game rules implemented in core match the rules file: closed-word scoring in both directions, premium multipliers multiplied together, one-way switching that resets after landing, wildcard refund, shovel collapse, game ends when no piece can enter.

### 2.3 Screen (`src/game`, `src/ui`)

| File | What it does |
| --- | --- |
| `main.ts` | Creates the Phaser game: 360x640, scale to fit, three simultaneous touch points. |
| `scenes/Boot.ts` | Loads the word list (if present), builds the dictionary, waits for the web font, starts Play. |
| `scenes/Play.ts` | The play screen, now thin (about 100 lines, no decisions). Forwards keys, button presses, board taps and the frame clock to the `PlaySession`, plays the events it returns (animations, sounds, changing scene) and redraws the board, buttons and header from it. |
| `scenes/GameOver.ts` | Final score, best score or "NEW BEST", Play again button. |
| `scenes/Menu.ts` | Title drawn as tiles (WORD scored green, sharing the D with DROP), best score, streak, Classic (with the Continue / New game popup when a game is saved), Daily (greyed out, "Coming soon"), How to play and a settings icon. Boot now starts here. The popup is created last so it draws and takes touches above the buttons. |
| `scenes/Instructions.ts`, `scenes/Settings.ts` | Instructions: seven text pages with example boards, opened as an overlay from the menu, settings or pause menu. Settings: sound, motion, How to play. |
| `views/PauseMenu.ts`, `views/ContinueDialog.ts`, `views/ExampleBoardView.ts` | The pause mini menu (replaces the three button rows, so the board stays visible), the Continue popup, and small example boards for the instructions. They draw only. |
| `logic/tutorial.ts`, `logic/tutorialLessons.ts`, `scenes/Tutorial.ts`, `views/LessonCard.ts`, `views/FocusRing.ts`, `views/feedback.ts` | The tutorial. `tutorialLessons.ts` is plain data (the lessons); `tutorial.ts` is `TutorialSession`, which plays them on a real board through core. The scene and the two views only draw; `feedback.ts` plays board animations and sounds and is shared with `Play.ts`. See "M4.2 design notes". |
| `logic/menu.ts`, `logic/instructions.ts`, `logic/settings.ts`, `logic/saves.ts` | What the menu shows, the instruction pages (examples are scored by the real `evaluate`, so they cannot go out of date), setting labels and changes, and turning a state into a saved game and back (with validation). All tested. |
| `views/BoardView.ts` | 80 cell tiles plus the falling piece. Green for scored words, yellow for valid open words. Landing squash, word pulse, shovel pop, piece glide. |
| `views/TileView.ts` | One tile: empty, premium, letter (with its points in the corner, and a red border when it is in a bad run), filler, falling piece (accent border and glow). |
| `views/Buttons.ts` | `Button` (reacts on touch-down, pressed look, hold-to-repeat, dims when unavailable, can show letters with subscript points) and `ControlPanel`, which builds the ten buttons in three rows from `theme.ts` and draws the states that `controlStates` returns. A press is passed on as a command. |
| `views/HUD.ts` | Score with count-up animation, status text, pause and restart buttons. Draws a `HudModel` from the session; it decides nothing. |
| `views/text.ts` | Shared text helper (font, high-density rendering). |
| `logic/session.ts` | `PlaySession`: the play screen's brain. Holds the state, evaluation, `paused`, `shovelArmed`, `restartArmed`, `ending` and the gravity timer. `frame(deltaMs)`, `act`, `togglePause`, `toggleShovel`, `tapCell`, `restart` and `press(command)` each return an `Update` (events to play, and a `none`, `still` or `animated` redraw). Also gives the button states, the header model and the status text, and saves the best score at game over. Takes the dictionary, a store and a seed. Tested in `session.test.ts`. |
| `logic/events.ts` | `describeChange(before, after, action, previousWords, words)`: the list of things that just happened (landed, word scored with its pulse size, one chime sized by the longest new word, shoveled, switched, powerup). Empty for an invalid action. Tested in `events.test.ts`. |
| `logic/controls.ts` | What each of the ten buttons shows and whether it is selected or disabled (`controlStates`), plus what each button and key does (`BUTTON_COMMANDS`, `KEY_BINDINGS`). Tested in `controls.test.ts`. |
| `logic/labels.ts` | Plain functions (no Phaser) for what the screen shows: pool button letters with points, powerup captions, filler caption, which letters are scored, open or in a bad run. Tested in `labels.test.ts`. |
| `dictionary.ts` | Turns the word list text into a core dictionary; warns in the console if it is missing. |
| `ui/theme.ts` | Palette B "Night Grid" from `NightGrid.dc.html`, layout numbers (including the button rows and header buttons, via `rowRects`), helpers `cellCenter` and `cellAtPoint`. Layout is tested in `theme.test.ts`. |

**Controls**

| Action | Touch | Keyboard |
| --- | --- | --- |
| Move left / right | Left / Right buttons (hold to repeat) | Left / Right arrows |
| Soft drop | Down button (hold to repeat) | Down arrow or Space |
| Switch to vowel / consonant / filler | Three buttons | Q / W / E |
| Wildcard, Peek, Freeze | Powerup buttons | 1 / 2 / 3 |
| Shovel | Shovel button, then tap a tile | 4, then tap a tile |
| Pause | Pause button | P or Esc |
| Restart (not saved to best) | Restart button, twice within 2 seconds | none |
| Finish early (fills the board, saves best) | Flag button, twice within 2 seconds, or End game in the pause menu | none |

**Behaviours decided by the session** (`logic/session.ts`; not game rules, but locked in by tests since M2, so tell me before they change):

- Pause and the armed shovel work by not sending gravity ticks. The board stays visible while paused, so the player can plan.
- **Changed in M4.1:** Pause opens a small menu (Resume, Exit to menu, End game, How to play, Sound, Motion) in place of the button rows. While it is open the game buttons, the shovel and the header Restart and Finish do nothing (the board and score are faded and Restart and Finish drawn disabled); only Resume (or Pause again) closes it. This replaces "any other button resumes". An armed shovel still just stops the game until a tile is tapped or Pause cancels it.
- **Finish early:** the falling piece is discarded and every empty cell is filled with a filler, bottom row first, one every 30 ms. Those fillers are free (even if `FILLER_COST` rises); words they close score. Then the game ends and the score is saved if it beats the best. Restart never saves the score.
- **Saved game:** saved on every landing, shovel and exit to menu; cleared when the game ends or a new game starts. Continue resumes paused ("TAP TO RESUME"). One slot per mode, under its own storage key.
- **Reduced motion:** no tile bumps or piece glide, no score count-up, and a shorter game over wait. Finish early still fills the board one cell at a time (it is the ending itself, and filling at once felt wrong in testing).
- Tapping an empty cell with the shovel armed does nothing and keeps it armed.
- Pressing Pause while the shovel is armed only cancels the shovel (the game then runs).
- A tap in the 4 px gap between two tiles picks the nearer tile (`cellAtPoint`), so the shovel is easy to aim. Only taps outside the board are ignored. (The old comment said gaps return null; the code never did. The comment was fixed, the behaviour kept.)
- At game over all ten buttons dim for the 0.7 s before the Game Over screen. This is the only visible change in M2, and the buttons did nothing at that point anyway.
- A full restart needs two taps within 2 seconds so a stray tap cannot lose a game.
- Every Classic game uses a new random seed (`Play.ts` uses `Math.random`, which is allowed outside core, and gives the seed to the session).
- Game over waits 0.7 s so the last landing animation finishes. The Game Over screen ignores Space and Enter for 0.8 s so a held key cannot skip it.

### 2.4 Audio (`src/audio`)

Six synthesized effects: land (soft thunk), score (rising chime, one note more for longer words), shovel, switch, powerup, game over. No files and no licences. Audio is skipped until the first touch or key press (browsers require this; the unlock listens to `pointerdown`, `touchend`, `click` and `keydown` for iOS). There is no mute setting yet.

### 2.5 Storage (`src/storage`)

`load()` and `save()` for `{ bestScore, streak, lastPlayedDate }` in localStorage. Only `bestScore` is used so far.

### 2.6 Tests

331 tests in 17 files, all passing (about 4 seconds). Run with `npm test`.

| File | Covers |
| --- | --- |
| `core/words.test.ts`, `scoring.test.ts`, `rng.test.ts`, `game.test.ts` | Dictionary, scoring (including the 3-letter minimum), rng, and the game step rules. |
| `core/board.test.ts`, `pieces.test.ts`, `config.test.ts` | Grid and premium squares, collapse and spawn, queues and switching, button previews, and the pinned configuration values. |
| `core/invariants.test.ts` | Random games: many seeds, hundreds of random actions each, checking the board and state rules after every step, plus games played until the board is full. |
| `core/replay.test.ts` | Same seed and actions give the same state, JSON round trip, a golden game that fails if any rule changes by accident. (`core/testkit.ts` builds the random action lists.) |
| `architecture.test.ts` | The rules file as tests: core is pure, colours only in `theme.ts`, `localStorage` only in `src/storage`, no `any`. |
| `game/logic/labels.test.ts` | The screen decisions in `labels.ts`: subscript letters, parentheses, "free", which letters are marked, tile fill color (premium wins), shovel caption. |
| `game/logic/events.test.ts` | `describeChange`: a landing only when `placed` goes up, a word only when newly closed, the chime length, shovel, switch and powerup events, nothing for an invalid action. |
| `game/logic/controls.test.ts` | `controlStates` (left-behind types, wildcard rules, peek and freeze active, peek's extra letter, armed shovel, no piece disables everything) and the command and key tables. |
| `game/logic/session.test.ts` | `PlaySession`: gravity interval and no speed-up, timer reset on switch and landing, pause, shovel, restart, status text, game over with a fake store, and the instant Game Over investigation (section 4.3). |
| `ui/theme.test.ts` | `cellAtPoint` and `cellCenter` for every cell, gaps and outside the board, 44 px touch targets, and the layout fitting in 640 px without overlap. |
| `storage/storage.test.ts` | `load` and `save` with a fake `localStorage`: defaults, corrupted JSON, older saves, a fresh object per load, round trip. |
| `game/wordlists.test.ts` | The real files in `public/words` and `data/wordlists`: counts, plain a-z, and the dictionary built from `enable.txt` (3 to 8 letters). |

### 2.7 Project setup

Vite, TypeScript (`strict`), Phaser 4, Vitest installed. `.cursor/rules/word-drop.mdc` in place. Git remote is `github.com/ayoung58/word-drop`. Scripts: `dev`, `build` (`tsc` then `vite build`), `preview`, `test`. `vite.config.ts` sets `base: './'`, so the build works from any folder. `.github/workflows/ci.yml` runs `npm ci`, `npm test` and `npm run build` on every push to `main` and every pull request. `README.md`, `CREDITS.md` and a placeholder `public/favicon.svg` exist.

### 2.8 Changes after the first ten games (M1 feedback)

These were your notes after playing ten games. Each one is built, tested and written into the GDD (section 3) and the rules file.

- [x] **Fixed fall speed.** Pieces no longer speed up. `FALL_INTERVAL_MS` is 700 and `fallIntervalMs()` was removed.
- [x] **Filler stays selected.** The next piece starts as the last type chosen: vowel, consonant or filler. A wildcard is a one-off powerup, so the piece after it goes back to the previous type.
- [x] **Points on the tiles.** Scores were already Scrabble-style. Each tile shows its points in the bottom-right corner (wildcard 0). The Vowel and Consonant buttons show a small subscript for the next letter, and for the letter after it while peek is on.
- [x] **Scrabble letter frequencies.** `TILE_SET` in `config.ts` holds points and copies for each letter. The vowel pool has 43 chances (E is 12 in 43) and the consonant pool 55. Y counts once in each pool. The blank is not drawn (see decision 14).
- [x] **Filler is free.** `FILLER_COST` is 0. The button says "free". The rule is kept, so it can be set back to 1 or any other number.
- [x] **Parentheses** around the Wildcard, Peek and Freeze counts.
- [x] **Shovel total shown apart.** The main score is `boardScore` (words, minus bad runs, minus fillers). The shovel total is shown beside it in small text: `(shovel penalty: -5)`, hidden until the shovel is used. The final score still takes it off (`score = boardScore - shovelPenalty`).
- [x] **Premium color on letters.** A letter on an x2 or x3 square takes that square's color as its fill, whether scored, pending or wrong (`tileFill` in `logic/labels.ts`, tested). Penalties stay unmultiplied, as before.
- [x] **Penalty for letters that are not a word.** Any run of two or more letters side by side (across or down) that is not a word costs the plain points of its letters.

How the penalty works, as built:

| Question | Answer |
| --- | --- |
| What is a run? | A maximal stretch of letters in a row or column. MAYBE inside MAYBEJ is not a word, and MAYBEJ is one bad run. |
| What is a bad run? | A run of 2 or more letters that is shorter than `MIN_WORD_LENGTH` or not in the dictionary. A lone letter is never penalised. |
| Is it penalised before it is closed? | Yes. Open or closed does not matter. A valid word that is not closed yet is neither scored nor penalised. |
| Do premium squares apply? | No. They multiply words only. A penalty is the plain letter points, and a wildcard is 0. |
| Is a letter penalised twice? | Once for each bad run it sits in, so across and down can both charge it. |
| What if `MIN_WORD_LENGTH` becomes 2? | Nothing else changes. `BIT` over `OF.` then scores IF and OF and penalises BO. With 3, OF, IF and BO are all penalised. Both cases, and your GEAR / MAYBE / BEE example, are tests in `scoring.test.ts`. |
| How is it shown? | A red border on the letters that cost points, and the score includes the penalty. |

The score is now: words, minus bad-run penalties, minus filler costs, minus shovel costs. `evaluate()` returns `badRuns` and `penaltyPoints` next to `words` and `wordPoints`.

**Tests changed:** the filler-cost, `fallIntervalMs` and old bag tests were replaced. Two scoring tests were rewritten, because a two-letter word or a MAYBEJ run is now penalised instead of ignored. The golden game in `replay.test.ts` was re-recorded on purpose. New tests cover the tile table, bag counts, `pickChar` frequencies, filler memory, the penalty rules, both examples, and the screen decisions in `labels.test.ts`.

---

## 3. MVP checklist against the GDD

The GDD's MVP scope is: Classic and Daily board; the four powerups; light and dark themes; sound; first-run tutorial; local best score and streak; no accounts, no ads.

| MVP item | Status | Milestone |
| --- | --- | --- |
| Classic mode | Done, word list in place, needs hand play (M1) | M1 |
| Daily board (same seed and premium layout for everyone) | Core has `dailySeed`. No mode, no menu, no UI. | M4 |
| Wildcard, peek, freeze, shovel | Done | M3 (tuning) |
| Night Grid theme (dark) | Done | |
| Light theme | Not started | M5 |
| Sound | Effects done. No mute, not tested on a phone. | M3, M5 |
| First-run tutorial | Not started | M5 |
| Local best score | Done | |
| Local streak | Not started (fields exist, no logic) | M4 |
| Pause, game over, restart | Done | |
| Installable web app (home screen) | Not started | M6 |
| Free host link, itch.io page | Not started | M6 |
| Android build, Play closed test | Not started | M7 |

---

## 4. Things to fix and files to populate

Priority: **High** blocks real play or breaks a project rule. **Medium** should be done before the public web release. **Low** is cleanup.

### 4.1 Files that are empty, stubs or missing

| Item | Priority | Detail |
| --- | --- | --- |
Done in M0 (kept here as a record): `public/words/enable.txt` added, `docs/GDD.md` is the full plan, `README.md` and `CREDITS.md` written, placeholder `public/favicon.svg`, `.github/workflows/ci.yml` written.

| Item | Priority | Detail |
| --- | --- | --- |
| ~~`eowl.txt` and `freq-word.txt` shipped in the build~~ | Done | Moved to `data/wordlists/` (outside `public/`), so the build no longer carries them. Rule of thumb: everything in `public/` is shipped to players. `CREDITS.md` explains the EOWL licence condition if it is ever used. |
| `eowl.txt` has 219 garbled accented lines | Low | It is an upstream problem. Recorded in `wordlists.test.ts`. Only matters if EOWL is ever used. |
| Real favicon and app icons | Medium | The favicon is a placeholder (a W tile). Real icons come in M6 and M7. |
| `src/game/scenes/Menu.ts` | Medium | Empty placeholder. Built in M4. |
| Android workflow in `.github/workflows/` | Later | M7. |
| `public/sounds/`, `public/fonts/` | Low | Not needed yet (sound is synthesized). Fonts need self-hosting in M6. |
| `capacitor.config.ts` | Later | M7. |
| `CREDITS.md`: fonts, icon, any assets | Medium | Word lists are credited. Chakra Petch is listed as "to be completed"; finish when fonts are self-hosted (M6). |
| Project licence (`LICENSE`) | Medium | None chosen. Needed before the code is public. See section 7. |

### 4.2 Rule conflicts and decisions already made but not applied

None open. Both items below were resolved in M0:

- `MIN_WORD_LENGTH` is now **3** (your decision). The scoring tests were updated first. The dictionary default follows the constant, and scoring tests use a 2-letter dictionary to prove the scoring itself rejects short words.
- `tsconfig.json` now has `"strict": true`. It compiled with zero errors.

### 4.3 Bugs and risks found

| Item | Priority | Detail |
| --- | --- | --- |
| Unexplained instant Game Over in one browser test | Medium (was High) | In a scripted test (reload, then send key events for wildcard, left, drop) the game ended with score 0 almost immediately. **M2 result: not reproducible in the logic.** `session.test.ts` runs wildcard, left, drop for 300 seeds, doubled key presses, and a 2-minute first frame: never over. A game only ends when every column is full, which takes 80 landings and 440 soft drops, so a script that sends many `drop` events fills the board in an instant. That is the likeliest explanation. Also checked: Phaser removes keyboard listeners when a scene shuts down, so a restart cannot double the keys, and a long frame gives one gravity tick, not a burst. What no Vitest test can rule out is something in Phaser or the browser itself, so keep the phone check in M3: if a real game ends within a few seconds of starting, note what was pressed. |
| Audio may stay silent on iPhone | Medium | Code fixed in M0: the unlock now also listens to `touchend` and `click`. Still unverified without an iPhone. |
| Blurry rendering on high-density phone screens | Medium | The canvas is 360x640 and scaled up by CSS, so shapes may look soft on the S23 (text is already rendered at screen density). Needs a look on the phone, then probably rendering the canvas at 2x or 3x. |
| Empty bars on tall phones | Medium | The S23 screen is taller than 16:9, and "scale to fit" leaves empty bands above and below the game. Options: leave it, or make the canvas height adapt and spread the layout. |
| Word list size and speed | Medium | ENABLE is 173,528 words (1.7 MB download), about 80,600 after filtering to 3 to 8 letters. Loading and parsing on a phone should be fast, but measure it. Consider pre-filtering the file to 3 to 8 letters at build time. Also, wildcard lookups scan every word of that length on each step. Likely fine, but add a performance test (section 5) and an index if it is slow. |
| Dictionary max length 8 while columns are 10 tall | Low | A vertical run of 9 or 10 valid letters cannot exist in the list, so it never scores. This is probably fine, but it should be a conscious decision. |
| Google Fonts loaded from the internet | Medium | Fails offline and inside a future Android app. Self-host the two Chakra Petch weights (licence is open) in M6. |
| Bundle size | Low | The built JavaScript is about 1.4 MB (Phaser). Fine for now. Revisit before the itch.io and portal releases. |
| Shovel when you are below 5 points | Low | Currently always allowed (score can go negative). This is an open GDD question. |
| Core README is slightly stale | Low | First lines talk about unzipping files. Trim when writing the project README. |
| `peek` display | Low | Shows "E . A" on the pool buttons. Check on the phone that it is readable. |

### 4.4 Rules still not implemented in the product

- Daily board mode and streak logic.
- Limited pool mode (GDD section 5, listed as a possible mode, not MVP).
- Light theme and a theme switch.
- Mute and other settings.

---

## 5. Testing strategy and test backlog

You asked to rely on Vitest rather than the browser. That works well for core, and it can also work for the screen **if the screen's logic is separated from Phaser**. Phaser needs a canvas, so scenes and views are hard to test, but the decisions they make are not.

### 5.1 Principles

1. Every rule change starts with a failing test (already in the rules file).
2. Anything that is a decision (what to animate, which button is enabled, what pause does) should live in plain functions or classes that do not import Phaser, so Vitest can test it.
3. Phaser files should only translate decisions into drawing. Those stay manual.
4. No new dependencies are needed for the tests below:
   - Reading source files in a test: use Vite's `import.meta.glob('/src/**/*.ts', { query: '?raw', eager: true })` instead of adding `@types/node`.
   - Fake browser storage: use `vi.stubGlobal('localStorage', ...)` instead of adding `jsdom`.
   - Random testing: use core's own seeded `createRng`, not a library.

### 5.2 What exists (331 tests, 17 files)

See section 2.6 for the file-by-file list. Done in M0: `board`, `pieces`, `config`, `replay` and `invariants` tests, the architecture guards, the extra scoring and words tests, and the word list test.

### 5.3 Core test backlog (what is still open)

| Test file | Tests still to write |
| --- | --- |
| `scoring.test.ts` | A run of 9 or 10 letters is never a word (dictionary maximum is 8; it is now penalised as a bad run). |
| `game.test.ts` | A new piece spawns at the nearest free column when the centre is blocked. Shovel under the falling piece moves the piece to a free column. Using the shovel on a filler removes it and costs 5. Freeze followed by a landing. Wildcard used twice refunds correctly. Invalid actions return an unchanged state for every action type. Actions after game over return the same object. (The random-play invariants already cover much of this indirectly.) |
| `rng.test.ts` | Seeds 0, negative and very large work. Generator state is plain JSON. (`pickChar` frequencies are tested.) |
| `words.test.ts` | A speed test with about 170,000 synthetic words (wildcard lookup should stay well under a few milliseconds). |

### 5.4 Word list tests

Done in `src/game/wordlists.test.ts`: all three files have the expected word counts, `enable.txt` and `freq-word.txt` are plain a-z, the dictionary built from `enable.txt` knows ordinary words, rejects non-words and 2-letter words, drops words over 8 letters, answers wildcard questions and has a sensible size, and a missing or HTML file gives an empty dictionary. A blocklist test is only needed if a blocklist is added (planned after M8).

### 5.5 Screen-logic tests (done in M2)

Extracted from `Play.ts`, `Buttons.ts`, `HUD.ts` and `theme.ts` into `src/game/logic/` (no Phaser imports). The table is the original plan; where the build differs, the note under it says so.

| New module | What it holds | Tests |
| --- | --- | --- |
| `events.ts` | `describeChange(before, after, action, previousWords)` returns a list of events: landed (with cell), word scored (with cells and length), shoveled, switched, powerup used. | A landing event only when `placed` goes up. A word event only for a newly closed word, not for one that was already closed. Longest word picks the chime length. Shovel and switch events. No events for an invalid action. |
| `controls.ts` | `controlStates(state, shovelArmed)` returns the label, selected and disabled state for each of the ten buttons. | Left-behind type is disabled. Wildcard disabled with no charges or on a filler. Peek and Freeze show as active. Peek shows the extra letter. Shovel shows as selected when armed. No piece disables everything. |
| `session.ts` | A `PlaySession` class holding the state, evaluation, `paused`, `shovelArmed`, `restartArmed`, `ending` and the gravity timer. Methods: `act`, `frame(deltaMs)`, `togglePause`, `toggleShovel`, `tapCell`, `restart`. Takes the dictionary, a storage object and a seed as inputs. | Gravity ticks at the right interval and speeds up. Paused and shovel-armed games send no ticks. Any button resumes and also performs its action. Pause pressed while shovel armed only cancels the shovel. Tapping an empty cell keeps the shovel armed. Restart needs two presses inside 2 seconds. Switching or landing resets the gravity timer. Game over saves a new best score and not a lower one. Full game over with a fake storage. |
| (existing) `theme.ts` | `cellCenter`, `cellAtPoint`, layout numbers. | `cellAtPoint(cellCenter(r, c))` returns `(r, c)` for every cell. A point in a gap or outside the board returns null. Every button row is at least 44 px tall and wide. The layout fits inside 640 px with no overlap. |
| `storage` | `load` and `save`. | Missing key gives defaults. Corrupted JSON gives defaults. Older saves missing a field get defaults for it. `load` returns a fresh object each call. (Needs `vi.stubGlobal('localStorage', ...)`; can be written before M2 since `storage` does not depend on Phaser.) |
| `dictionary.ts` | `buildDictionary`. | Covered in M0 by `wordlists.test.ts` (empty text, HTML text, real list). |

**Where the build differs from the plan above:**

- `describeChange` takes a fifth argument, the words found after the action, because it cannot know them from the two states alone. It also returns a single `chime` event (the longest new word) next to one `wordScored` event per word.
- `session.ts` does not "speed up": the fall speed is fixed since M1, so the test checks that it does *not* change as the board fills.
- Every session method returns an `Update` (`events` and `redraw`). The session also counts the 2 s restart window and the 0.7 s game over wait from the frame times it is given, so there are no timers in Phaser code, and tests need no fake clock.
- Button and key mappings (`BUTTON_COMMANDS`, `KEY_BINDINGS`) moved into `controls.ts`, and `rowRects` and the header button positions moved into `theme.ts`, because the 44 px layout tests need them.
- **`cellAtPoint` does not return null for a point in a gap.** A gap point goes to the nearer tile, which makes the shovel easier to aim. The plan said null, but the code never did that, so the test pins the real behaviour. Null is returned outside the board. Say if you want the strict version.
- With no piece (game over) all ten buttons are disabled, as the plan said. Before M2 only some were.

### 5.6 Architecture guard tests (done in M0)

`src/architecture.test.ts` turns the rules file into tests, so Cursor or a future you cannot quietly break them. It checks that core imports no Phaser or browser APIs and uses no `Math.random`, `Date.now` or `new Date`; that hex colours appear only in `src/ui/theme.ts`; that only `src/storage` touches `localStorage`; and that no file uses `any`. Since M2 it also checks rule 3: `src/game/logic` imports no Phaser and no browser globals, and scenes and views call no `step`, `evaluate` or `createGame`, read no rule constants (fall interval, costs, restart and game over delays), save nothing, and `Play.ts` and `HUD.ts` use no timers. The checks were proven not to be vacuous by adding a deliberate violation and watching them fail. Still open: a check that `src/game` and `src/ui` do not define their own letter values or scoring (hard to test exactly).

### 5.7 What stays manual

Look, feel, sound quality, touch comfort on the S23, performance on the phone, and balance. See the playtest checklist in section 8.3. If you later want a basic automated browser check (page loads, canvas appears), Playwright would do it, but that is a new dependency and I would ask first.

---

## 6. Roadmap in milestones

Each milestone ends with something you can run and check. "Code" is work I do in Cursor sessions. "You" is manual work that needs your accounts, your phone or your decision.

### M0: Housekeeping (small, do first)

**Goal:** the repo matches its own rules and the next steps have a safe base.

**Status: code done (25 November 2026). Waiting on your first push to prove CI is green.**

- **Code (all done)**
  - [x] `"strict": true` in `tsconfig.json`.
  - [x] Plan moved to `docs/GDD.md`.
  - [x] `README.md` and `CREDITS.md` written.
  - [x] Placeholder favicon.
  - [x] `.github/workflows/ci.yml`: on every push to `main` and every pull request, run `npm ci`, `npm test`, `npm run build`.
  - [x] `base: './'` in `vite.config.ts` (checked: `dist/index.html` uses `./assets/...`).
  - [x] Audio unlock events for iOS (`touchend`, `click`).
  - [x] `MIN_WORD_LENGTH` is 3, test first.
  - [x] Core tests: `board`, `pieces`, `config`, `replay`, `invariants`, plus the architecture guard tests and the word list test.
- **You**
  - [x] GDD location, minimum word length: decided.
  - [x] Commit and push, and check the **Actions** tab on GitHub shows a green run (see "Continuous integration" in `README.md`).
  - [x] Unused word lists moved to `data/wordlists/`.
- **Done when:** `npm test` and `npm run build` pass in CI on GitHub, and the rules file and the code agree. Locally both pass.

### M1: Real words (the game becomes playable)

**Goal:** closed words actually score, so you can judge the core game.

- **You**
  1. [x] ENABLE downloaded and placed at `public/words/enable.txt` (checked identical to upstream; licence in `CREDITS.md`).
  2. [x] Slang and offensive words: no blocklist for now (single-player). Moved to the end of the roadmap (after M8).
  3. [x] Unused lists moved out of `public/` to `data/wordlists/`.
  4. [x] Play ten games on the laptop and note what feels wrong. Feedback and the resulting changes are in section 2.8.
  - Blocks should not fall faster toward the end.
  - If filler was selected last, it should continue to stay selected after it is placed. (the vowel and consonant choice stay the same)
  - Do the current scores use scrabble-style scoring (i.e. rarer has a certain higher score?). If so, then the tiles should show them in the corner of the tile (so that they know how many points it is). Wildcards are zero. There should also be a small subscript score for the upcoming vowel and consonant.
  - The random generating for the vowels and consonants should follow a distribution roughly similar to scrabble's: 
  • 0 points: Blank ×2
• 1 point: E ×12, A ×9, I ×9, O ×8, N ×6, R ×6, T ×6, L ×4, S ×4, U ×4
• 2 points: D ×4, G ×3
• 3 points: B ×2, C ×2, M ×2, P ×2
• 4 points: F ×2, H ×2, V ×2, W ×2, Y ×2
• 5 points: K ×1
• 8 points: J ×1, X ×1
• 10 points: Q ×1, Z ×1
So, there's a 12/(12 + 9 + 9 + 8 + 4 + 1) chance of getting an "E". Y is counted as a vowel and a consonant, so it adds "1" to each. Similar proportions and probabilities should be built up for all letters. If there's an existing "constants"/config file, please add this there (along with scoring), and if not, please consolidate and create. 
  - Let's have the filler not subtract any score for now. 
  - Please wrap the Wildcard, Peek, and Freeze "remaining amounts" in parentheses.
  - There's a problem with having some adjacent letters NOT being words. We will subtract the score of all adjacent letters that are NOT words. 
  So as an example:
  GEAR.
  MAYBE
  BEE..
  Here, . represents filler. GMB, EAE, RB are not eligible 3+ letter words, so we subtract G points + M points + B points, and subtract E points... (continue for EAE and RB). AYE is a word, so we add points for that. E is on its own, so it's good; no points subtracted.
  I would like this designed so that if I do change minlength of a word to be 2 instead of 3, then:
  BIT
  OF.
  would have IF count as a word, and BO (if it is not a word) would give penalties. 

  Please document all changes in the correct and respective documents. Please make sure to create tests to test this new functionality, and remove tests that are conflicting with these requirements or tested legacy features.
- **Code**
  - Optional build step or script that filters the file to 3 to 8 letters, so the phone downloads less (about 1.7 MB today). I would only add a Node script, with no new dependency.
  - The word list tests and the credits file are already done (M0). The speed test is still open (section 5.3).
  - Show a visible message in the game (not only the console) if the word list fails to load.
- **Done when:** words turn yellow, then green when closed, the score changes, and the wordlist tests pass.

### M2: Make the screen testable

**Goal:** the logic in `Play.ts` can be tested in Vitest (section 5.5).

**Status: code done (26 November 2026).** 331 tests pass, `npm run build` passes, and a quick desktop browser check (pause, switch, armed shovel) looks the same as before. Still to do: your review of the behaviours below.

- **Code (all done)**
  - [x] Extract `events.ts`, `controls.ts` and `session.ts` into `src/game/logic/`.
  - [x] Make `Play.ts`, `Buttons.ts` and `HUD.ts` thin: they ask the session what to do and draw it. `Play.ts` went from about 220 to about 100 lines.
  - [x] Write all the tests from section 5.5, including the `theme.ts` layout tests and storage tests.
  - [x] Reproduction test for the instant Game Over bug: it is **not reproducible** in the logic (section 4.3), so the tests rule the causes out instead.
  - [x] Architecture guards for "the Phaser files contain no decisions" (section 5.6).
- **You:** review the pause, shovel and restart behaviours listed in section 2.3 and tell me if any should change; they are now locked in by tests. Two small points to confirm: a tap in a gap between tiles picks the nearer tile (the old comment claimed null), and all buttons dim during the 0.7 s game over wait. (ANSWERED: these are ok.)
- **Done when:** no behaviour changed, `npm test` covers pause, shovel, restart, gravity and game over, and the Phaser files contain no decisions. Met, apart from the one visible dimming change noted above.

### M3: Phone playtest and feel (GDD Week 2 to 3)

**Goal:** it feels good on the S23, and the open design questions get real answers.

- **You**
  - Run `npm run dev -- --host`, allow Node through the Windows firewall (private networks), open `http://<your IPv4>:5173` on the phone. Follow the checklist in section 8.3.
  - If the network blocks it, use a free tunnel tool, or deploy early (M6) and use that link.
  - Test with two or three friends and write down answers to the GDD section 6 questions: minimum word length, filler cost, shovel rules, pacing, vertical words closing, premium 
  squares.

ANSWERS:
- Minimum word length: ok for now.
- Filler cost of 0 is good for now
- Shovel rules ok for now.
- Vertical words closing ok, but need to test later on that it closes well when it is limited by top border.
- Premium squares ok, but need to note that it is x2 and x3 for whole word (in the future, may want to have x2 and x3 for just one letter).

(Some thoughts and considerations sprinkled into future milestones). 

- **Code** (driven by what you find) (THESE WILL BE CONTINUED TO BE CHANGED AND CONSIDERED IN FUTURE MILESTONES)
  - Sharpness on high-density screens (render the canvas at 2x or 3x).
  - Use of the extra height on tall phones.
  - Touch comfort: button sizes, hold-to-repeat timings, accidental restart.
  - Tuning: `FALL_INTERVAL_MS`, starting charges, peek and freeze lengths, filler and shovel costs (all in `config.ts`, with test updates).
  - Optional: tap-a-column or swipe controls (GDD section 12).
  - Performance check on the phone.
- **Done when:** you are happy playing a full game on the phone and the tuning values are agreed.

### M4: Menu, Daily board and streak (GDD Week 3)

**Goal:** the MVP's two modes and the retention hook.

- **Code**
**M4.1**: Menu and settings. **Status: code done (27 November 2026).** 493 tests pass, `tsc` and `npm run build` pass, and the menu, Continue popup, instructions pages, pause menu, finish flow, game over, settings and resume were checked in a desktop browser. Still to do: your review on the phone. Decisions you made: finish fills with free fillers; the pause popup keeps the board visible; Daily is greyed out; instructions are text with example boards (the guided tutorial is M4.2); autosave on landing and exit; reduced motion included.
  - Original brief (kept for reference). Build `Menu.ts`: title (Wordrop) (have this for title for now, a little play on words with the tail of "word" as head of "drop"), Classic (gives "continue" vs "new game" popup option (with ability to close), see below), Instructions, Daily (actual implementation in M4.3, but should also have "continue" vs "new game" popup option, as with classic), best score, streak (actual implementation M4.3), settings icon. Wire it between Boot and Play.
  - Allow the user to be able to end/finish the game preemptively (score still saved to leaderboard if it is bigger). Ending the game preemptively should cue a sped up version of the remaining free spots being filled up with filler blocks (kind of like "go" ending early). Maybe have another button between restart and pause button, with a suitable "finish" symbol. 
  - Instructions should appear in settings as well, can start a tutorial (if not too complicated to build, where it highlights the features of the board (should be modular so that if one feature changes, can just delete one part, not rebuild whole thing) and the game), or it could just be instructions in text if it is too complex to build.
     - Also, a note for future instructions, there should be explicit instructions on negative points, how it resets after it becomes pending word, and how score only added if word is secured.
     - For example, adding E on top of: 
       E
       EE, this would give a score of -8, since there are 4 "words", and each -2. 
    - If doing tutorials: have tutorial on first run (a short guided scripted game using a fixed seed, driven by the session so it is testable). (should have a skip button too). They can play the tutorial again later on if needed.
  - Pause button should also summon up a little mini menu (it really is the settings as well). Should have a "resume" button, exit to main menu, or end current game (which should have the same functionality as the in-game "end game"/finish button)
  - Settings: mute (saved), maybe reduced motion.
  - We want the user to be able to save their most recent game state if they exit to main menu, and allow them to continue or restart from that game in the main menu (restarting would NOT save the score of the previous game, unlike end game in the game).
**M4.1 design notes (the non-obvious choices, and why):**
  - **`freeFillers` is optional on `GameState`.** Fillers placed by Finish early are counted apart from paid ones, so they stay free even if `FILLER_COST` rises. Optional, so old saves, replays and the golden-game fingerprint are unchanged.
  - **Saved games are separate from best score and settings** (key `word-drop-game-<mode>`), and carry `STATE_VERSION`. A save is validated before use (version, board shape, cells, piece position, not already over); a bad or old one is dropped instead of crashing. Bump `STATE_VERSION` whenever `GameState` changes shape.
  - **Resume starts paused ("TAP TO RESUME")** so the piece cannot fall while the player is still getting their bearings.
  - **The pause menu replaces the three button rows** instead of floating over them. The board stays visible (your decision), and the old "any button resumes" rule is gone because a tap meant for the menu would otherwise move the piece.
  - **While the pause menu is open the board, score and captions are faded** (`FADED_ALPHA` in `theme.ts`) and Restart and Finish are drawn disabled; the session also ignores them, so it is both visible and enforced. The Pause button stays live and selected, because it is the way back out. Arming the shovel does not fade anything (it is a pause for one tap, not a menu).
  - **Restart and Finish share one confirm window** (two presses within 2 s). Arming one cancels the other, so a press on the wrong one cannot confirm by accident.
  - **The status text has a solid backing** in the header and covers the shovel total while a message shows, so two texts never print over each other.
  - **Hold-to-repeat timings and the piece glide live together in `theme.ts`** (`HOLD_REPEAT`, `PIECE_GLIDE_MS`), with a test that the glide is shorter than the fastest repeat. Found in testing: the glide was 60 ms but Down repeats every 50 ms, so with a held Down the piece lagged behind its cell and looked slower than with Reduced motion (which has no glide). Game logic was the same in both; only the drawing differed.
  - **The Continue popup is created after the other menu buttons**, because Phaser draws and hit-tests in creation order; created first, it was drawn under them. The pause menu is built last in `Play.ts` for the same reason.
  - **Instruction examples are scored by the real `evaluate`** (with a tiny dictionary), and tests assert the numbers shown (CAT 0 then +5, DOG x2 = 10, E block -4 then -8), so the text cannot drift from the rules.
  - **Reduced motion** turns off tile bumps, the piece glide, the score count-up, and shortens the Game Over wait. Finish early keeps its one-cell-at-a-time fill-in (changed after testing). The game's logic and speed are unchanged.

**M4.2: Tutorial** (guided, scripted, skippable, replayable from settings; uses the same fixed-seed idea as below. The text instructions from M4.1 stay as the reference.) **Status: code done (27 November 2026).** `tsc`, `npm run build` and the full test run pass, and the tutorial, the pause-menu entry, the Settings entry and the first-run start were checked in a desktop browser. Still to do: your review, and your own edits to the lessons.

Decisions you made: interactive mini-boards with a few lessons each; forced control (a step only lets through the button it teaches); topics move, word, switch, bad runs, premium, powerups, finish; bad run, then pending, then scored as one lesson; several bad runs on a 2 x 2 block; two versions of the penalty rule that are easy to switch; starts by itself the first time Classic is tapped; replay from Settings and the pause menu; always back to the main menu afterwards; Skip always visible and counts as seen.

**M4.2 design notes (the non-obvious choices, and why):**
  - **Lessons are data, not code.** `src/game/logic/tutorialLessons.ts` holds a `Lesson` list: a small board drawn as text rows (`_` empty, `.` filler, a letter is a tile), an optional premium layer, the first piece, the upcoming letters, and a list of steps. A step has the text, which buttons it allows, optional cells to outline, and a `done` test. To change a lesson, edit its entry; to remove one, delete its entry (the header counter and the tests follow). A step with no `done` is a "read" step with a Next button.
  - **Every number on screen comes from core.** Lesson text is a function of the real board evaluation (for example "DOG: 2 + 1 + 2 = 5, x 2 = 10"), and the tests play every lesson and check the scores. If scoring changes, the lessons say the new numbers or the tests fail.
  - **Forced control.** `TutorialSession.controls()` switches off every button the step does not teach and outlines the ones it does, and `press` ignores the rest, so it is both visible and enforced. The shovel can only be used on the outlined tile. Pause and Restart do nothing in a lesson.
  - **A slip restarts the lesson, with a notice.** If a piece lands where the step did not ask (for example in the wrong column), the lesson reloads and the card's title line says "Not quite. Let's try that again." in red until the next move. Nothing is lost, there are no lives.
  - **No gravity unless a step asks for it** (`fallMs`). Pieces only move when the player presses a button, so nobody is rushed while reading. The Freeze lesson turns gravity on (slow) because freezing only makes sense when something is falling.
  - **The card covers the top four board rows** and pieces start on row 4 (`TUTORIAL_SPAWN_ROW`, tied to `TUTORIAL.coveredRows` in `theme.ts` by a test). After a landing or a switch, the piece goes back to that row instead of the top, so the action is never hidden under the text. Lessons use at most the bottom five rows (`MAX_LESSON_ROWS`), and a caption is at most `MAX_CAPTION_CHARS` (175, about four lines in the card; both are tested).
  - **Finish in the tutorial needs two presses but has no time limit** (the game's two-second window would be a trap for someone who is reading).
  - **The penalty rule has a switch: `PENALTY_RULE` in `src/core/config.ts`** (`'perRun'` or `'perLetter'`). `perRun` is the current rule: every bad run costs the points of its letters, so a letter in two bad runs is paid twice (2 x 2 block of E: -8). `perLetter` is the possible future rule: subtract the points of every red-outlined letter once (the same block: -4). Change that one line and the game, the tutorial's numbers and its "several bad runs" lesson all follow; `evaluate` also takes `penaltyRule` as an option so both versions are tested side by side. Nothing else about the rule is decided: this only makes the change a one-line one.
  - **`tutorialSeen` is saved in `src/storage`.** It is set when the tutorial is finished or skipped, never anywhere else, and it is the only thing the tutorial writes. It never touches the saved Classic game, the best score or the settings (tested). `classicChoice` returns `ask` (a saved game exists), `tutorial` (first time) or `new`; a player with a saved game is never forced through the tutorial.
  - **Starting the tutorial from the pause menu saves the game first**, like Exit to menu, then the tutorial runs and returns to the main menu, where Continue is waiting. The pause menu now has seven buttons: two columns, then a row of three with slightly smaller type so "Motion: Reduced" fits.
  - **Sound and motion settings apply in the tutorial.** With reduced motion the focus ring does not pulse and tiles do not bump.
  - **Board animations and sounds are shared** (`views/feedback.ts`), so a landing or a scored word looks and sounds the same in the game and the tutorial.

**M4.3: extra modes and daily**
  - Mode parameter for `createGame(seed, mode)` in core (tests first). Daily uses `dailySeed(date)` with the date passed in by the view, so core stays free of clocks.
  - Daily rules: one result per day, same board for everyone, "already played today" state, share text.
  - Streak logic in `src/storage` (consecutive days played, resets after a missed day), with tests for month and year boundaries and time zones.
  - Pass the mode and seed through scenes; Game Over shows the daily result.
- **You**
  - Decide whether a Daily game can be replayed for practice and whether the streak counts on playing or on finishing.
  - Decide what time zone defines "today" (the player's local date is the simplest).
- **Done when:** Daily gives the same pieces and premium squares on two different devices on the same date, and the streak survives a page reload.

### M5: Polish and onboarding (GDD Week 3)

**Goal:** it looks and sounds finished.

- **Code**
  - Light theme: a second palette in `theme.ts` and a switch, saved in storage (derive it from the same identity; see GDD section 10).
  - Remaining feel items from the GDD: multiplier flash, bigger celebration for long words, and a game-over sting check. (Tile point values in the corner are done, see M1.)
  - Accessibility pass: contrast of the green and yellow states (they are also shown by color only, so consider a second cue such as a border or marker).
  
- **You**
  - Choose the final palette identity if not Night Grid (the GDD lists this as undecided), and approve the light variant.
  - Optional: commission a logo, app icon and screenshot template (the GDD suggests this is the best use of money).
  - Optional: a sound pack, if the synthesized sounds are not good enough.
- **Done when:** a stranger can start playing without being told the rules.

### M6: Web release (GDD Week 3 to 4)

**Goal:** a public link, installable from the browser.

- **Code**
  - Web app manifest, icons, and a small service worker so the game works offline and can be added to the home screen. A plugin like `vite-plugin-pwa` would be a new dependency, so I would ask first; a hand-written manifest and worker need none.
  - Self-host the Chakra Petch fonts under `public/fonts` and remove the Google link.
  - Page title, description and social preview image.
  - Optional: code-split the Phaser bundle if load time is a problem.
- **You**
  - Pick a host (Cloudflare Pages, Netlify, Vercel or GitHub Pages), connect the repo, build command `npm run build`, output folder `dist`. Every push then updates the link.
  - Create the itch.io page: upload the `dist` folder as a zip (HTML5 game), add screenshots, tags and a devlog.
  - Name, trademark and app store search before you commit publicly (GDD section 11).
  - Prepare short clips and the Reddit posts (GDD section 14), and one specific question to ask players.
- **Done when:** a friend can open the link on an iPhone, add it to their home screen, and play offline.

### M7: Android (start the Play clock early)

**Goal:** a debug APK on your S23, then Play internal testing, then the closed test.

- **Code**
  - Add Capacitor (`@capacitor/core`, `@capacitor/android`, `@capacitor/cli`), `capacitor.config.ts`, then `npx cap add android`. These are new dependencies, so I will ask first.
  - `.github/workflows/android-debug.yml` to build the APK in the cloud (GDD section 19), checking current action and Java versions.
  - Check audio, haptics and the saved data in the WebView.
- **You**
  - Create the Play Console developer account (one-time fee, currently $25) and start the **closed test as early as possible**: a new personal account needs at least 12 testers opted in for 14 continuous days before applying for production, so recruit 20 or more.
  - Write the privacy policy, fill the Data safety form and content rating, prepare the store listing (icon, screenshots, short and full descriptions).
  - Install the debug APK on the S23 (allow installs from your browser or file manager; check Google's current developer verification page).
- **Done when:** the app runs on the S23 from an APK, and the closed test is running with enough testers.

### M8: After the MVP (not scheduled)
- BIG DECISIONS: need to make sure that the penalty given is sufficient. 
i.e. decide between two cases:
Case 1:
E*
EE, adding E at the star gives -8 (-2 for each word)
Case 2: same scenario, but only -4, since it just totals the score of all red letters. 
- What happens if top is reached, and a letter is dropped on the right? Will never be able to get it to the left? How does the code decide which side to drop it, or does user get to choose?
- New feature: a "reserve" for either vowel or consonant. Pressing reserve and switching puts reserve back (and locks reserve option). If reserve empty, then pressing it adds active block to it. If reserve is not empty, swaps active with reserve (needs to lock the latest active vowel/consonant that was used)
- **Leaderboards:** start with the Daily board. Needs a small backend (Supabase or Firebase).
- **Different board sizes** can select from the menu.
- **Score verification:** the player submits the seed and the action list, and a server function replays it through `step`. The replay tests from section 5.3 are the foundation for this.
- **Async duel**, then only if people keep playing: live race and attack mode.
- **iPhone app:** Capacitor, Apple Developer Program, a macOS build (cloud service if you have no Mac).
- **Monetisation:** decide ads, remove-ads purchase or cosmetics only after you see how people play.
- **Limited pool mode** and other modes from the GDD.
- **Slang and offensive-word blocklist** (decided: not now, since the game is single-player). A blocklist file plus loader, with a test, if you later want it, for example before leaderboards or sharing.

### Suggested order and rough size

M0 and M1 are one or two sessions each. M2 is one or two sessions. M3 depends on your playtesting time. M4 and M5 are the largest code milestones. M6 is mostly your setup work. M7 depends on the Play Console timeline, so **start recruiting testers during M5 or M6**, not after.

---

## 7. Decisions needed from you

| # | Question | Needed by |
| --- | --- | --- |
| 1 | ~~Minimum word length~~ **Decided: 3.** | done |
| 2 | ~~Where the GDD lives~~ **Decided: `docs/GDD.md`.** | done |
| 3 | ~~Word lists~~ **Decided:** no blocklist for now (single-player; revisit after M8). Unused lists moved to `data/wordlists/`. | done |
| 12 | Project licence for your own code (MIT, all rights reserved, other)? Not needed to play, but needed before the repository is made public. | before M6 |
| 4 | Should the board stay visible while paused (current), or be hidden to prevent planning during a pause? (Built and tested as visible. Changing it is now a one-line change in `Play.ts` plus a test.) | M2 review |
| 5 | Shovel: allow it below 5 points (current), or lock it until you have enough? Should tiles above fall (current) or leave a gap? | M3 |
| 6 | Is Night Grid the final palette? Do you want a light variant derived from it? | M5 |
| 7 | Daily rules: practice replays, streak counted on play or finish, and which date defines "today"? | M4 |
| 8 | Which host: Cloudflare Pages, Netlify, Vercel or GitHub Pages? | M6 |
| 9 | Game name: has a trademark and store search been done? | before M6 |
| 10 | App identifier for Android (for example `com.yourname.worddrop`) and developer account name. | M7 |
| 13 | Penalty for open runs: two letters side by side cost points at once, even while you are still building a word (this is how it is built now, as you described it). Keep, or only penalise a run once it is closed off by a wall or filler? Decide after phone play. | M3 |
| 14 | The Scrabble blank is not drawn at random, because the Wildcard powerup is the blank. Should blanks also fall as pieces? | M3 |
| 11 | Approval to add dependencies when needed: Capacitor (M7). Optional: `vite-plugin-pwa` (M6), ESLint and Prettier (any time), Playwright (browser test). | as needed |

---

## 8. Appendix

### 8.1 File map

```
word-drop/
  .cursor/rules/word-drop.mdc        project rules (done)
  .github/workflows/ci.yml           tests + build on push (done; Android workflow in M7)
  docs/
    GDD.md                           the full design and build plan (done)
    PROJECT_STATUS_AND_ROADMAP.md    this file
  public/
    favicon.svg                      placeholder (real icon in M6)
    words/enable.txt                 the dictionary the game loads (done)
  data/wordlists/                    eowl.txt, freq-word.txt: spare lists, NOT shipped (done)
    sounds/, fonts/                  not needed yet / M6
  src/
    architecture.test.ts             the rules file as tests (done)
    core/                            rules, 7 modules + 9 test files (done)
    game/
      main.ts, dictionary.ts         done (wordlists.test.ts checks the real files)
      scenes/ Boot, Menu, Play, GameOver, Settings, Instructions   done
      views/  BoardView, TileView, Buttons, HUD, text   done
      logic/                         labels, events, controls, session + their tests (done, M2)
    ui/
      theme.ts                       done
      NightGrid.dc.html              design reference (not loaded by the game)
    audio/index.ts                   done (synthesized)
    storage/index.ts                 done (best score only)
    main.ts                          done
  index.html                         done (loads Google Font; self-host in M6)
  vite.config.ts                     base './' (done)
  tsconfig.json                      strict on (done)
  package.json
  README.md, CREDITS.md              done (CREDITS finished for word lists; fonts in M6)
```

### 8.2 Commands

| Command | What it does |
| --- | --- |
| `npm run dev -- --host` | Dev server reachable from your phone (port 5173, or the next free one). |
| `npm test` | Run all unit tests once. |
| `npm run build` | Type-check and make the production build in `dist`. |
| `npm run preview` | Serve the production build locally. |

### 8.3 Phone playtest checklist (S23)

1. Does the page fill the screen without scrolling, zooming or pull-to-refresh?
2. Is the text and are the tiles sharp? Are the empty bands above and below acceptable?
3. Can your thumb hit Left, Down and Right reliably? Does holding repeat at a comfortable speed?
4. Do two fingers work (hold Right, tap Filler)?
5. Is any button too small or too close to another? Did you ever restart by accident?
6. Do sounds play after the first touch? Is the landing sound pleasant after 50 repeats? Is the chime clear?
7. Is the piece speed fair at the start, after 20 pieces and after 50?
8. Do green and yellow read clearly outdoors and in a dark room?
9. Does the shovel flow (arm, tap, remove) make sense without explanation?
10. Does anything lag, stutter or heat the phone?
11. Does pause, rotate the phone, switch apps and come back leave the game in a good state?
12. Write down the first thing a new player asks you.

### 8.4 Dependencies in use

`phaser` 4.2.1 (runtime). `typescript`, `vite`, `vitest` (development). Nothing else. Any addition needs your approval (rules file).
