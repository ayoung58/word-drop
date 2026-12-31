# Word Drop: code structure

How the game code is arranged, and how one player action moves through it. Use this to find the file that owns a behaviour. The rules of the game are in [GDD.md](GDD.md). What is finished and what is next is in [PROJECT_STATUS_AND_ROADMAP.md](PROJECT_STATUS_AND_ROADMAP.md). How to call the rules from a test is in [src/core/README.md](../src/core/README.md).

Install and hosting files (the manifest, the service worker, self-hosted fonts) are outside this map. They never see a turn.

The layer rules live in `.cursor/rules/word-drop.mdc`. `src/architecture.test.ts` reads the source as text and fails `npm test` when a file crosses a boundary (Phaser inside core, a colour outside `theme.ts`, `localStorage` outside `src/storage`, `any` anywhere).

## Layers

Dependencies point inward. A file may import the boxes below it.

```mermaid
flowchart BT
  core["src/core"]
  storage["src/storage"]
  logic["src/game/logic"]
  draw["src/game/scenes and src/game/views"]
  edge["theme, audio, word-list loader"]
  storage --> core
  logic --> core
  logic --> storage
  draw --> logic
  draw --> edge
  edge --> core
```

| Box | Question it answers | What it is allowed to touch |
| --- | --- | --- |
| `src/core` | What does this action do to the board, and what is that board worth? | Other core files. The seeded generator in `rng.ts` is the only randomness. |
| `src/storage` | What is remembered after a reload? | `localStorage`, and the `GameState` type so a saved game can hold one. `daily.ts` and `streak.ts` are pure functions on that data. |
| `src/game/logic` | What should the screen do about it? | Core, and the storage functions. No Phaser, no `localStorage`, no clock, no `Math.random`. The scene passes in the time and the seed. |
| `src/game/scenes`, `src/game/views` | What does the player see and press? | Logic, theme, and audio. A scene hands input and the frame clock to a session and draws what comes back. It does not call `step`, `evaluate`, or `createGame`. |
| `src/ui/theme.ts` | What colour, size, and position? | `BOARD_W` and `BOARD_H` from core, so the tiles line up with the grid. Every hex colour in the project is in this file. `NightGrid.dc.html` beside it is a design sketch; the game does not load it. |
| `src/audio` | Which synthesised sound? | The Web Audio API. No sound files. |
| `src/game/dictionary.ts` | Which file becomes the dictionary? | Core's `parseWordList` and `createDictionary`, plus the Vite URL of `public/words/enable.txt`. |
| `src/main.ts` | Where does the process start? | It calls `startGame` in `src/game/main.ts`, which creates the Phaser game and lists the scenes. |

`src/ui/theme.ts` importing the board size is the one inward exception: layout has to know how many cells exist. Core never imports theme, game, audio, or storage.

Two words for the same pair of modes exist today. Core calls it `GameMode` (`'classic' | 'daily'`). Storage and the menu call it `ModeId`. They are the same union. Section [Target layout](#target-layout) joins them.

## The turn

`step` changes the board. `evaluate` reads the board and returns the score. They are separate so a score can be recomputed from a saved board, and so a lesson can score with the same function as a real game. The session is the place that decides whether a tick, a tap, or a save happens. The scene is the place that can see the clock, the keyboard, and the canvas.

```mermaid
flowchart TD
  clock["Scene update sends the frame time"]
  input["A button or key becomes a Command"]
  session["PlaySession or TutorialSession"]
  step["step in core/game.ts"]
  evaluate["evaluate in core/scoring.ts"]
  describe["describeChange in logic/events.ts"]
  policy["The session saves, ends the game, or advances a lesson"]
  draw["The scene plays the events and the views redraw"]
  input --> session
  clock --> session
  session --> step
  step --> evaluate
  evaluate --> describe
  describe --> policy
  policy --> draw
```

`step` returns a new state and leaves the one it was given unchanged. An illegal action (switching back to a type already left, a shovel with no charges) comes back as a copy of the same state, and `describeChange` then returns an empty list.

## Flows

### Boot

1. `src/main.ts` calls `startGame`.
2. Phaser starts `scenes/Boot.ts`.
3. Boot loads `public/words/enable.txt` and `dictionary.ts` turns the text into a core `Dictionary` (words of `MIN_WORD_LENGTH` to 8 letters). The dictionary is stored on the Phaser registry under `'dict'`. A missing file warns and leaves an empty dictionary, so nothing can score.
4. Boot waits for the UI font, then starts `Menu`.

Spare lists in `data/wordlists/` are for tests and credits. They are not shipped. Everything under `public/` is.

### Screens

| Scene | Opened from | Comes back as |
| --- | --- | --- |
| `Menu` | Boot, and exit from Play | Classic or Daily starts `Play` (`resume: true` continues a save). A saved game asks Continue or New game. With no save, the first time starts `Tutorial`; after the tutorial has been seen, a new game starts straight away. |
| `Play` | Menu, or Play again on Game Over | Game over starts `GameOver`. Pause can open the menu, the tutorial, or How to play. |
| `Tutorial` | Menu, Settings, or pause | Finishing or skipping returns to `Menu`. |
| `Settings` | Menu | Back returns to `Menu`. |
| `Instructions` | Menu, Settings, or pause, via `openInstructions` | Launched on top. The scene underneath is paused, so a game in progress keeps its state. |
| `GameOver` | Play, after a short wait | Menu, or Play again in the same mode. |

`scenes/Menu.ts` reads the clock with `new Date()`, passes the date into `menuModel`, and draws the model. The continue-or-new choice is `classicChoice` / `dailyChoice` in `logic/menu.ts`.

### A drop

1. `scenes/Play.ts` `create` builds a `PlaySession` with the dictionary, the storage module, a Classic seed from `Math.random`, the mode, and today's date from `localDate(new Date())`. Daily ignores that seed and uses `dailySeed(date)` inside the session.
2. Each frame, `update` calls `session.frame(delta)`. While the game is running, one `tick` action is sent per `FALL_INTERVAL_MS`. A long frame does not catch up with extra ticks. Pause, an armed shovel, and "tap to resume" on a continued game all work by sending no ticks.
3. A press follows `KEY_BINDINGS` or `BUTTON_COMMANDS` in `logic/controls.ts` to a `Command`, then `session.press`. A swipe on the board becomes the same move commands: `BoardView` passes pointer positions to `SwipeTracker` in `logic/swipe.ts`, which answers with one direction per swipe. Left and right report down and up, not only a press: `SteerHold` in `logic/steer.ts` counts the repeats, and while either is held `frame` does not advance the fall gap.
4. `press` routes the command: an action goes to `act`, and the others toggle pause, arm the shovel, or ask for a confirming second press (restart, finish, and, in Daily, exit).
5. `act` and the gravity tick both end in `apply`: `step`, then `evaluate`, then `describeChange`. A landing or a switch resets the fall timer so the next piece gets a full interval. A landing or a shovel autosaves.
6. The session returns an `Update`: a list of events, and whether to redraw `none`, `still`, or `animated`.
7. `Play.handle` gives board events to `views/feedback.ts` and handles the rest itself (game over, restart, leave, settings). `refresh` paints `BoardView`, `ControlPanel`, `Hud`, and `PauseMenu` from the session.

The same shape is used by the tutorial. `scenes/Tutorial.ts` forwards input and the clock to `TutorialSession`, and shares `feedback.ts`, `BoardView`, `ControlPanel`, and `Hud` with Play.

The game clock is `elapsedMs` in the session. `frame` adds the frame time only while the game is running, so the pause menu and an armed shovel stop it without a separate timer. Core knows nothing about it.

### Scoring

`evaluate` in `core/scoring.ts` scans every row and column. A dictionary run scores when both ends touch the edge or a filler. Any other run of two or more letters is a bad run. The number is word points, minus bad-run penalties, minus filler costs, minus shovel points already stored on the state as `spent`.

Nothing in a scene recomputes that. `logic/labels.ts` turns the evaluation into what a tile should look like (`markWords`, `badCells`, `tileFill`). `BoardView` and `TileView` paint those marks. Letter points printed on a tile come from `letterValue` in `core/config.ts`; that lookup is display.

Instruction examples go through the same `evaluate`, in `logic/instructions.ts`, so a page cannot drift from the rules.

### Save

Three different things are stored, all through the `Store` interface on `PlaySession`. The real implementation is `src/storage`. Tests pass a fake from `logic/testkit.ts`. Scenes pass the module in; they do not read `localStorage`.

| What | When | Who writes it | Who reads it |
| --- | --- | --- | --- |
| Game in progress, one slot per mode (`word-drop-game-classic`, `word-drop-game-daily`) | After each landing and shovel, and when leaving to the menu or the tutorial if at least one piece has landed | `toSavedGame` in `logic/saves.ts`, called from the session | `restorableGame` or `restorableDaily`. A continued piece is sent back to the top with `restartDrop`. A Daily save from another date is ignored. |
| Classic best score and its time | Game over, when `beats` in `storage/best.ts` says so (higher score, or the same score in less time) | `concludeClassic` in the session | `menuModel`, and the Game Over screen |
| Today's Daily tries, best result, and streak | First landing counts a try (`startDailyTry`). Game over records the result (`finishDaily`, which calls `countDay` in `storage/streak.ts`) | the session | `menuModel`, and the Game Over screen |

`logic/saves.ts` checks `STATE_VERSION` and the shape of the board before a save is trusted. Settings and `tutorialSeen` live on the same `StoredData` object, under the key `word-drop`. `logic/settings.ts` flips sound and motion. The session and `scenes/Settings.ts` both call it, and the scene then mutes `audio`.

The persisted Daily summary is the `DailyShare` type in `storage/index.ts` (score, word count, longest word, and a colour grid with no letters). `logic/share.ts` builds that grid and the share text. The type stays in storage because it is the saved blob; the encoding stays in `share.ts` because it is a picture of the board.

### Tutorial

`logic/tutorialLessons.ts` is the lesson script: boards as strings, which buttons a step allows, and the caption. `lessonState` in `logic/tutorial.ts` builds a real `GameState` from that script (fixed seed, empty premiums unless the lesson names some, the piece parked on `TUTORIAL_SPAWN_ROW`). From there every change goes through `step` and `evaluate`, and `describeChange` produces the same events as a real game.

`TutorialSession` allows only the buttons the current step teaches, and restarts the lesson step when the landing is wrong. It writes one field, `tutorialSeen`. It does not touch the saved game, the best score, or the streak, so Continue is still there afterwards.

### Game over

1. `step` sets `over` when a new piece has no column, or when finish-early has filled the last empty cell.
2. The session's `conclude` clears the in-progress save, records the Classic best or the Daily result, and emits `gameOver`.
3. `frame` waits `GAME_OVER_DELAY_MS` (shorter when reduced motion is on), then emits `showGameOver` with the result.
4. Play starts `scenes/GameOver.ts`. `logic/gameOver.ts` turns the result into the lines on that screen. The scene draws them.

Finish early is a run of `fill` actions, one empty cell each `FINISH_STEP_MS`, bottom row first. Each fill is a normal `apply`, so a word that closes is announced like any other landing. Those fillers are counted on `freeFillers` and cost nothing.

## Where to look

Open the file in the last column. Tests sit beside the file they cover. The Play session's tests are split by topic: `session.test.ts`, `session.clock.test.ts`, `session.menu.test.ts`, `session.daily.test.ts`, `session.saves.test.ts`.

| You want | Open |
| --- | --- |
| Board size, fall speed, costs, letter values and bags | `src/core/config.ts` |
| The shape of a state, a piece, or an action | `src/core/types.ts` |
| Moving, falling, locking, powerups, shovel, fill, game over | `src/core/game.ts` (`createGame`, `step`, `restartDrop`) |
| Words, bad runs, and the score | `src/core/scoring.ts` (`evaluate`) |
| Grid, premiums, collapse, which column a piece can enter | `src/core/board.ts` |
| Queues, one-way switching, the reserve, the look-ahead | `src/core/pieces.ts` |
| The dictionary type and wildcard matching | `src/core/words.ts` |
| Seeds, including the Daily seed | `src/core/rng.ts` |
| Gravity, pause, shovel, confirmations, autosave, ending a game | `src/game/logic/session.ts` (`PlaySession`) |
| "Did a word just close?" as an animation event | `src/game/logic/events.ts` |
| Button enabled state, and which key does what | `src/game/logic/controls.ts` |
| Tile colours, block pictures, the look-ahead lists, the shovel caption | `src/game/logic/labels.ts` |
| Swipes into moves | `src/game/logic/swipe.ts` |
| Hold-to-repeat for left and right | `src/game/logic/steer.ts` |
| How a time is written | `src/game/logic/time.ts` |
| Which result is better (score, then time) | `src/storage/best.ts` |
| Continue / new game / first-run tutorial | `src/game/logic/menu.ts` |
| Lesson script, then the tutorial brain | `src/game/logic/tutorialLessons.ts`, then `tutorial.ts` |
| How to play pages | `src/game/logic/instructions.ts` |
| Share grid and share text | `src/game/logic/share.ts` |
| Lines on the Game Over screen | `src/game/logic/gameOver.ts` |
| Sound and motion labels | `src/game/logic/settings.ts` |
| Validate a saved game | `src/game/logic/saves.ts` |
| Streak arithmetic, then the words on screen | `src/storage/streak.ts`, then `src/game/logic/streakLabels.ts` |
| Today's tries and the Daily best | `src/storage/daily.ts` |
| Keys, JSON, and damaged saves | `src/storage/index.ts` |
| The play screen's wiring | `src/game/scenes/Play.ts` |
| Drawing the board, one tile, the ten buttons, the header | `views/BoardView.ts`, `TileView.ts`, `Buttons.ts`, `HUD.ts` |
| Drawing a small block (buttons and look-ahead), the look-ahead column | `views/BlockView.ts`, `LookAheadView.ts` |
| Landing squash, word pulse, and the sounds that go with them | `src/game/views/feedback.ts` |
| Colours and layout rectangles | `src/ui/theme.ts` |
| Loading the word list | `src/game/dictionary.ts` and `scenes/Boot.ts` |

`logic/dates.ts` formats a `Date` the scene already read. Logic never constructs one.

## Target layout

This is a plan. The tree above is the one to follow until these moves happen. Each move keeps the layer rules: rules stay in core, screen policy stays free of Phaser, and `localStorage` stays in `src/storage`.

The current split into core, logic, and scenes is doing its job. The strain is inside `src/game/logic`, where a flat list of files hides three kinds of code, and inside `session.ts`, which is the play policy, the daily write-up, the header model, and the type home for other screens.

Do the moves in this order. Folder renames come last, after each file has one job, because a rename touches every import and does not by itself make a turn easier to follow. `architecture.test.ts` allows subfolders of `logic/`, `scenes/`, and `views/`; it only hardcodes paths for `core/game.ts`, `ui/theme.ts`, and `scenes/Play.ts`.

### 1. One mode type

Delete `ModeId`. Storage, the menu, and the session use `GameMode` from `src/core/types.ts`.

### 2. Move the shared types out of `session.ts`

`TutorialSession` imports `MenuItem`, `Redraw`, and `FINISH_STEP_MS` from the play session, and `logic/gameOver.ts` imports `GameOverResult` from it. A lesson file should not depend on the play brain to name a button.

| Move | To |
| --- | --- |
| `Redraw`, `MenuItem`, `MenuItemId`, `HudModel` | a small `src/game/logic/screen.ts` |
| `GameOverResult`, `DailyOutcome` | `src/game/logic/gameOver.ts`, next to `gameOverModel` |
| `GAME_OVER_DELAY_MS`, `RESTART_CONFIRM_MS`, `FINISH_STEP_MS` | `src/game/logic/timing.ts` |

`session.ts` then imports those, and the tutorial stops importing `session.ts`.

### 3. One function for "apply this action"

`PlaySession.apply` and the matching private method in `TutorialSession` both call `step`, `evaluate`, and `describeChange`, and both reset the fall timer on a landing or a switch.

Add `applyAction` in `src/game/logic/turn.ts`. It takes the state, the evaluation, the action, and the dictionary, and returns the next state, the next evaluation, and the `ChangeEvent` list. Both sessions call it and then do their own policy: the play session saves or ends the game, the tutorial session accepts or retries the lesson.

Keep the two session classes. A lesson's allowed buttons and a Daily try are different policies.

Move `concludeClassic` and `concludeDaily` into `logic/gameOver.ts` as functions the session calls. "What is written when a game ends, and what the Game Over screen is told" then lives in one file. `logic/saves.ts` stays the in-progress snapshot only.

### 4. Views draw

`views/feedback.ts` both animates the board and calls `audio.play`. Play and the tutorial share it so a landing looks and sounds the same, which is worth keeping as a single mapper.

Split that mapper. `feedback.ts` only calls `BoardView`. A `playSound` next to it, or a short function in `src/audio`, maps a `ChangeEvent` to a sound. `Play.ts` and `Tutorial.ts` call both. Scenes already play the game-over sting themselves; board sounds join them there.

The architecture test currently allows a view to import audio. After the split, the test can grow a check that `views/` does not import `src/audio`.

### 5. Split the button file

`views/Buttons.ts` is the general `Button` (hit area, hold-to-repeat, icons) and the `ControlPanel` (the ten game buttons, wired to `BUTTON_COMMANDS`).

| File | Holds |
| --- | --- |
| `views/Button.ts` | `Button` and the icons |
| `views/ControlPanel.ts` | the ten play buttons |

Menu, Settings, pause, and the lesson card keep importing `Button`.

### 6. Separate the save shape from the disk

`storage/index.ts` is the data types, the JSON repair for old saves, and the `localStorage` calls.

| File | Holds |
| --- | --- |
| `storage/types.ts` | `StoredData`, `SavedGame`, `Settings`, `DailyShare`, `DailyRecord` |
| `storage/local.ts` | `load`, `save`, `loadGame`, `saveGame`, `clearGame` |
| `storage/daily.ts`, `storage/streak.ts` | unchanged pure functions |
| `storage/index.ts` | re-exports, so scenes can keep `import * as storage` |

`DailyShare` stays in `types.ts`. `share.ts` stays the encoder.

### 7. Group the logic files

After the splits above, group by the question a reader is asking. Tests move with their source.

```
src/game/logic/play/       session.ts  turn.ts  timing.ts  events.ts  controls.ts  saves.ts  screen.ts
src/game/logic/tutorial/   tutorial.ts  tutorialLessons.ts
src/game/logic/screens/    menu.ts  settings.ts  instructions.ts  gameOver.ts  labels.ts  share.ts  streakLabels.ts  dates.ts
```

`labels.ts` sits with the screens because it describes paint, even though the play session asks it for the shovel caption.

### Leave these where they are

Core is already one file per job (`config`, `types`, `rng`, `words`, `board`, `pieces`, `scoring`, `game`). `theme.ts` keeps the board-size import. `dictionary.ts` stays the loader between `public/words` and core. `audio/index.ts` stays a single module. The scene list stays flat: there are seven scenes, and `game/main.ts` is the list. Tests stay next to the code they cover.
