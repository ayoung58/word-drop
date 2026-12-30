export type LetterType = 'vowel' | 'consonant';
export type PieceKind = LetterType | 'filler' | 'wildcard';
/** Types a player can switch to. The wildcard is a powerup, not a switch target. */
export type SwitchTarget = LetterType | 'filler';

export type Cell = { kind: 'letter'; letter: string } | { kind: 'filler' } | null;
export type Grid = Cell[][];

export interface Piece {
  row: number;
  col: number;
  kind: PieceKind;
  /** 'A'-'Z', '?' for a wildcard, null for a filler. */
  letter: string | null;
  /** Types the player has already left for this piece. They cannot switch back to them. */
  left: SwitchTarget[];
  /** It came out of the reserve, so it must be placed: it cannot be switched or reserved again. */
  fromReserve: boolean;
}

/** A piece waiting in the reserve. A wildcard that fell from a bag keeps the kind of that bag, with the letter '?'. */
export interface ReservedPiece {
  kind: SwitchTarget;
  letter: string | null;
}

export interface Charges {
  wildcard: number;
  freeze: number;
}

/** Which game this is. Only a label: the seed alone decides the board and the letters. */
export type GameMode = 'classic' | 'daily';

/** Plain data only (no classes or functions), so it can be cloned, saved and replayed. */
export interface GameState {
  seed: number;
  /** Optional so saves from before the Daily mode stay valid; absent means Classic. */
  mode?: GameMode;
  /** One generator per bag, so the letters do not depend on the order in which the player picks types. */
  rng: { vowel: { s: number }; consonant: { s: number } };
  grid: Grid;
  /** 0 = no premium, otherwise 2 or 3. */
  premium: number[][];
  piece: Piece | null;
  vowelQueue: string[];
  consonantQueue: string[];
  /** The type the player last chose (vowel, consonant or filler). The next piece starts as this. A wildcard does not count. */
  lastType: SwitchTarget;
  placed: number;
  /** Points spent on the shovel. */
  spent: number;
  charges: Charges;
  reserve: ReservedPiece | null;
  /** A piece was put in the reserve this turn, so it cannot be taken out until something has landed. */
  reserveLocked: boolean;
  freezeTicksLeft: number;
  over: boolean;
  /**
   * Fillers put on the board by finishing early. They cost nothing, whatever FILLER_COST is.
   * Optional (absent until the player finishes early) so earlier games, saves and replays stay valid unchanged.
   */
  freeFillers?: number;
}

export type Action =
  | { type: 'moveLeft' }
  | { type: 'moveRight' }
  /** Soft drop: move the piece down one row now (works while frozen). */
  | { type: 'drop' }
  /** One gravity step. The view sends these on a timer. */
  | { type: 'tick' }
  | { type: 'switch'; to: SwitchTarget }
  | { type: 'wildcard' }
  /** Puts the falling piece in the empty reserve, or swaps the reserved piece in. */
  | { type: 'reserve' }
  | { type: 'freeze' }
  | { type: 'shovel'; row: number; col: number }
  /**
   * Finish early: the falling piece is dropped and one filler goes into the next empty cell
   * (bottom row first, left to right). The view sends these quickly until the board is full and the game is over.
   */
  | { type: 'fill' };

export interface WordHit {
  text: string;
  cells: [number, number][];
  direction: 'across' | 'down';
  /** True when both ends touch the board edge or a filler. Only closed words score. */
  closed: boolean;
  points: number;
}

/** Two or more letters in a row (across or down) that do not form a word. They cost the points of their letters. */
export interface BadRun {
  text: string;
  cells: [number, number][];
  direction: 'across' | 'down';
  /** Plain letter points, with no premium multiplier. A wildcard is 0. */
  penalty: number;
}

export interface Evaluation {
  words: WordHit[];
  badRuns: BadRun[];
  wordPoints: number;
  /** Total of every bad run's penalty. */
  penaltyPoints: number;
  fillerCount: number;
  /** What is on the board: wordPoints minus penaltyPoints minus filler costs. Shown as the main score. */
  boardScore: number;
  /** Total shovel costs so far. Shown apart from the main score. */
  shovelPenalty: number;
  /** boardScore minus shovelPenalty. The game's real score. */
  score: number;
}
