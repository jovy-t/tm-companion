export type ResourceKey =
  | 'megacredits'
  | 'steel'
  | 'titanium'
  | 'plants'
  | 'energy'
  | 'heat'

export type Amounts = Record<ResourceKey, number>

export type GameMode = 'solo' | 'multiplayer'

/** Everything about one player's board at a single moment. */
export interface Snapshot {
  terraformRating: number
  stock: Amounts
  production: Amounts
}

/** The three global parameters on the game board. */
export type ParameterKey = 'oxygen' | 'temperature' | 'oceans'

/**
 * The shared state of Mars. Kept apart from the player's own board so that
 * multiplayer sync can share it between players later.
 * Oxygen is a percentage (0 to 14), temperature is in °C (-30 to +8, in steps
 * of 2) and oceans is the number of ocean tiles placed (0 to 9).
 */
export interface Globals {
  oxygen: number
  temperature: number
  oceans: number
}

/** The level on a track that set off a bonus. */
export interface Trigger {
  parameter: ParameterKey
  level: number
}

/** Where a parameter step came from. */
export type RaiseSource = 'button' | 'heat' | 'plants' | 'bonus'

/** Something that happened to the parameters. Turned into text when shown. */
export type GameEvent =
  | { kind: 'convert'; resource: 'heat' | 'plants' }
  | {
      kind: 'raise'
      parameter: ParameterKey
      from: number
      to: number
      trGained: number
      source: RaiseSource
      /** Set when source is 'bonus': the level that set it off. */
      trigger?: Trigger
    }
  | { kind: 'heatProduction'; trigger: Trigger }

/** What the board looked like when a generation ended, and right after production ran. */
export interface HistoryEntry {
  generation: number
  before: Snapshot
  after: Snapshot
  /** Parameters at the end of the generation. Missing in games saved before Phase 2. */
  globals?: Globals
  /** Parameter events during the generation. Missing in games saved before Phase 2. */
  events?: GameEvent[]
}

export interface Game {
  mode: GameMode
  generation: number
  /** True once the final production phase of a solo game has run. */
  ended: boolean
  board: Snapshot
  /** The board when the game began. Missing in games saved before this was tracked. */
  startBoard?: Snapshot
  /** The global parameters. Shared by every player in a real game. */
  globals: Globals
  /** Parameter events so far this generation. */
  events: GameEvent[]
  history: HistoryEntry[]
}
