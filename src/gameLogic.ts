import type {
  Amounts,
  Game,
  GameEvent,
  GameMode,
  Globals,
  ParameterKey,
  RaiseSource,
  ResourceKey,
  Snapshot,
  Trigger,
} from './types'

export const RESOURCE_KEYS: ResourceKey[] = [
  'megacredits',
  'steel',
  'titanium',
  'plants',
  'energy',
  'heat',
]

export const RESOURCE_LABELS: Record<ResourceKey, string> = {
  megacredits: 'M€',
  steel: 'Steel',
  titanium: 'Titanium',
  plants: 'Plants',
  energy: 'Energy',
  heat: 'Heat',
}

export const SOLO_LAST_GENERATION = 14
export const MIN_MEGACREDIT_PRODUCTION = -5

// ---------- Global parameters ----------

export const PARAMETER_KEYS: ParameterKey[] = ['oxygen', 'temperature', 'oceans']

export const PARAMETER_LABELS: Record<ParameterKey, string> = {
  oxygen: 'Oxygen',
  temperature: 'Temperature',
  oceans: 'Oceans',
}

/** Oxygen climbs 1% at a time, temperature 2 °C at a time, oceans 1 tile at a time. */
export const PARAMETER_RANGE: Record<
  ParameterKey,
  { min: number; max: number; step: number }
> = {
  oxygen: { min: 0, max: 14, step: 1 },
  temperature: { min: -30, max: 8, step: 2 },
  oceans: { min: 0, max: 9, step: 1 },
}

/** Heat or plants needed for one conversion. */
export const CONVERSION_COST = 8

export const START_GLOBALS: Globals = {
  oxygen: PARAMETER_RANGE.oxygen.min,
  temperature: PARAMETER_RANGE.temperature.min,
  oceans: PARAMETER_RANGE.oceans.min,
}

/** The levels you can reach by raising a parameter, lowest first. */
export function parameterLevels(parameter: ParameterKey): number[] {
  const { min, max, step } = PARAMETER_RANGE[parameter]
  const levels: number[] = []
  for (let level = min + step; level <= max; level += step) levels.push(level)
  return levels
}

export function isMaxed(globals: Globals, parameter: ParameterKey): boolean {
  return globals[parameter] >= PARAMETER_RANGE[parameter].max
}

export function isTerraformed(globals: Globals): boolean {
  return PARAMETER_KEYS.every((parameter) => isMaxed(globals, parameter))
}

/**
 * Bonus steps printed on the board. Reaching the level gives the reward.
 * - 8% oxygen: one temperature step
 * - -24 °C and -20 °C: 1 heat production
 * - 0 °C: an ocean tile
 */
export type BonusReward =
  | { type: 'raise'; parameter: ParameterKey }
  | { type: 'heatProduction' }

export interface Bonus {
  parameter: ParameterKey
  level: number
  reward: BonusReward
}

export const BONUSES: Bonus[] = [
  { parameter: 'oxygen', level: 8, reward: { type: 'raise', parameter: 'temperature' } },
  { parameter: 'temperature', level: -24, reward: { type: 'heatProduction' } },
  { parameter: 'temperature', level: -20, reward: { type: 'heatProduction' } },
  { parameter: 'temperature', level: 0, reward: { type: 'raise', parameter: 'oceans' } },
]

export function bonusesAt(parameter: ParameterKey, level: number): Bonus[] {
  return BONUSES.filter(
    (bonus) => bonus.parameter === parameter && bonus.level === level,
  )
}

// ---------- Setting up a game ----------

export function emptyAmounts(value = 0): Amounts {
  return {
    megacredits: value,
    steel: value,
    titanium: value,
    plants: value,
    energy: value,
    heat: value,
  }
}

/** Starting terraform rating and production differ between solo and multiplayer. */
export function modeDefaults(mode: GameMode): {
  terraformRating: number
  production: Amounts
} {
  return mode === 'solo'
    ? { terraformRating: 14, production: emptyAmounts(0) }
    : { terraformRating: 20, production: emptyAmounts(1) }
}

export function minProduction(key: ResourceKey): number {
  return key === 'megacredits' ? MIN_MEGACREDIT_PRODUCTION : 0
}

export function minStock(): number {
  return 0
}

export function createGame(mode: GameMode, board: Snapshot): Game {
  return {
    mode,
    generation: 1,
    ended: false,
    board,
    startBoard: board,
    globals: { ...START_GLOBALS },
    events: [],
    history: [],
  }
}

function isGlobals(value: unknown): value is Globals {
  if (typeof value !== 'object' || value === null) return false
  const g = value as Partial<Globals>
  const inRange = (parameter: ParameterKey, n: unknown) => {
    const { min, max, step } = PARAMETER_RANGE[parameter]
    return (
      typeof n === 'number' &&
      Number.isInteger(n) &&
      n >= min &&
      n <= max &&
      (n - min) % step === 0
    )
  }
  return (
    inRange('oxygen', g.oxygen) &&
    inRange('temperature', g.temperature) &&
    inRange('oceans', g.oceans)
  )
}

/**
 * Fills in what games saved before Phase 2 don't have: parameters at their
 * starting values and an empty event list.
 */
export function normalizeGame(game: Game): Game {
  const globals = isGlobals(game.globals) ? game.globals : { ...START_GLOBALS }
  const events = Array.isArray(game.events) ? game.events : []
  if (globals === game.globals && events === game.events) return game
  return { ...game, globals, events }
}

// ---------- Ending the game ----------

/**
 * Solo games end after generation 14, or earlier once all three parameters
 * are maxed (the game ends after that generation's production phase).
 * Multiplayer isn't tracking the parameters yet, so it never ends by itself.
 */
export function isFinalGeneration(game: Game): boolean {
  return (
    game.mode === 'solo' &&
    (game.generation >= SOLO_LAST_GENERATION || isTerraformed(game.globals))
  )
}

/** In solo you win only if terraforming is complete when the game ends. */
export function soloOutcome(game: Game): 'won' | 'lost' | null {
  if (game.mode !== 'solo' || !game.ended) return null
  return isTerraformed(game.globals) ? 'won' : 'lost'
}

// ---------- Raising parameters ----------

/**
 * One step up a track. Gives +1 TR (nothing at all if the parameter is
 * maxed) and then any bonus printed at the new level, which can set off
 * further steps.
 */
function raiseParameter(
  game: Game,
  parameter: ParameterKey,
  source: RaiseSource,
  trigger?: Trigger,
): Game {
  if (isMaxed(game.globals, parameter)) return game

  const from = game.globals[parameter]
  const to = from + PARAMETER_RANGE[parameter].step

  let next: Game = {
    ...game,
    globals: { ...game.globals, [parameter]: to },
    board: { ...game.board, terraformRating: game.board.terraformRating + 1 },
    events: [
      ...game.events,
      { kind: 'raise', parameter, from, to, trGained: 1, source, trigger },
    ],
  }

  const reached: Trigger = { parameter, level: to }
  for (const bonus of bonusesAt(parameter, to)) {
    if (bonus.reward.type === 'raise') {
      next = raiseParameter(next, bonus.reward.parameter, 'bonus', reached)
    } else {
      next = {
        ...next,
        board: {
          ...next.board,
          production: {
            ...next.board.production,
            heat: next.board.production.heat + 1,
          },
        },
        events: [...next.events, { kind: 'heatProduction', trigger: reached }],
      }
    }
  }
  return next
}

/** The + button: a card or standard project raised a parameter. Solo only. */
export function raiseByHand(game: Game, parameter: ParameterKey): Game {
  if (game.mode !== 'solo' || game.ended) return game
  return raiseParameter(game, parameter, 'button')
}

export function canConvertHeat(game: Game): boolean {
  return (
    game.mode === 'solo' &&
    !game.ended &&
    !isMaxed(game.globals, 'temperature') &&
    game.board.stock.heat >= CONVERSION_COST
  )
}

/** Spend 8 heat to raise the temperature one step. */
export function convertHeat(game: Game): Game {
  if (!canConvertHeat(game)) return game
  const spent: Game = {
    ...game,
    board: {
      ...game.board,
      stock: { ...game.board.stock, heat: game.board.stock.heat - CONVERSION_COST },
    },
    events: [...game.events, { kind: 'convert', resource: 'heat' }],
  }
  return raiseParameter(spent, 'temperature', 'heat')
}

export function canConvertPlants(game: Game): boolean {
  return game.mode === 'solo' && game.board.stock.plants >= CONVERSION_COST
}

/**
 * Spend 8 plants for a greenery tile. It raises oxygen one step, unless oxygen
 * is already maxed or the game is over. In both cases you still place the
 * tile, you just get no oxygen and no TR.
 */
export function convertPlants(game: Game): Game {
  if (!canConvertPlants(game)) return game
  const spent: Game = {
    ...game,
    board: {
      ...game.board,
      stock: {
        ...game.board.stock,
        plants: game.board.stock.plants - CONVERSION_COST,
      },
    },
    events: [...game.events, { kind: 'convert', resource: 'plants' }],
  }
  return game.ended ? spent : raiseParameter(spent, 'oxygen', 'plants')
}

// ---------- Wording ----------

const MINUS = '−'

export function formatTemperature(value: number): string {
  if (value < 0) return `${MINUS}${Math.abs(value)} °C`
  if (value > 0) return `+${value} °C`
  return '0 °C'
}

export function formatParameter(parameter: ParameterKey, value: number): string {
  switch (parameter) {
    case 'oxygen':
      return `${value}%`
    case 'temperature':
      return formatTemperature(value)
    case 'oceans':
      return `${value} of ${PARAMETER_RANGE.oceans.max}`
  }
}

function formatLevel(parameter: ParameterKey, level: number): string {
  switch (parameter) {
    case 'oxygen':
      return `${level}% oxygen`
    case 'temperature':
      return formatTemperature(level)
    case 'oceans':
      return `ocean ${level}`
  }
}

/** For the "Bonus steps" key: what each marked level gives you. */
export function describeBonus(bonus: Bonus): string {
  const level = formatLevel(bonus.parameter, bonus.level)
  if (bonus.reward.type === 'heatProduction') {
    return `${level}: heat production +1`
  }
  return bonus.reward.parameter === 'oceans'
    ? `${level}: place an ocean tile`
    : `${level}: ${PARAMETER_LABELS[bonus.reward.parameter].toLowerCase()} +1 step`
}

export function describeEvent(event: GameEvent): string {
  switch (event.kind) {
    case 'convert':
      return event.resource === 'heat'
        ? `Spent ${CONVERSION_COST} heat`
        : `Spent ${CONVERSION_COST} plants on a greenery tile`

    case 'heatProduction':
      return `Bonus at ${formatLevel(event.trigger.parameter, event.trigger.level)}: heat production +1`

    case 'raise': {
      const body =
        event.parameter === 'oceans'
          ? `Ocean tile placed, ${formatParameter('oceans', event.to)}`
          : `${PARAMETER_LABELS[event.parameter]} ${formatParameter(event.parameter, event.from)} → ${formatParameter(event.parameter, event.to)}`
      const tr = event.trGained > 0 ? ` (+${event.trGained} TR)` : ''
      const prefix =
        event.source === 'bonus' && event.trigger
          ? `Bonus at ${formatLevel(event.trigger.parameter, event.trigger.level)}: `
          : ''
      return `${prefix}${body}${tr}`
    }
  }
}

/** Did this event put a tile on the map? Placement bonuses are up to you. */
export function placesTile(event: GameEvent): boolean {
  return (
    (event.kind === 'convert' && event.resource === 'plants') ||
    (event.kind === 'raise' && event.parameter === 'oceans')
  )
}

// ---------- The production phase ----------

/**
 * The production phase, in rulebook order:
 * 1. All energy becomes heat.
 * 2. M€ rises by your TR plus your M€ production (which can be negative).
 * 3. Every other resource rises by its production.
 */
export function applyProduction(board: Snapshot): Snapshot {
  const stock: Amounts = { ...board.stock }

  stock.heat += stock.energy
  stock.energy = 0

  stock.megacredits += board.terraformRating + board.production.megacredits
  stock.steel += board.production.steel
  stock.titanium += board.production.titanium
  stock.plants += board.production.plants
  stock.energy += board.production.energy
  stock.heat += board.production.heat

  return {
    terraformRating: board.terraformRating,
    stock,
    production: { ...board.production },
  }
}

export function runProductionPhase(game: Game): Game {
  if (game.ended) return game

  const after = applyProduction(game.board)
  const entry = {
    generation: game.generation,
    before: game.board,
    after,
    globals: game.globals,
    events: game.events,
  }
  const final = isFinalGeneration(game)

  return {
    ...game,
    generation: final ? game.generation : game.generation + 1,
    ended: final,
    board: after,
    events: [],
    history: [...game.history, entry],
  }
}

export interface Change {
  resource: ResourceKey
  kind: 'stock' | 'production'
  /** How much it went up (positive) or down (negative). */
  delta: number
  /** The level it ended at. */
  now: number
}

/**
 * The board at the start of a generation: the game's starting board for
 * generation 1, otherwise the board right after the previous production phase.
 * Pass a history index to look at a past generation; leave it out for the
 * generation in progress. Returns null if the starting board wasn't saved.
 */
export function startOfGeneration(
  game: Game,
  historyIndex: number = game.history.length,
): Snapshot | null {
  if (historyIndex <= 0) return game.startBoard ?? null
  return game.history[historyIndex - 1].after
}

/** What changed between two boards, one entry per resource that moved. */
export function diffBoards(start: Snapshot, end: Snapshot): Change[] {
  const changes: Change[] = []
  for (const resource of RESOURCE_KEYS) {
    const stockDelta = end.stock[resource] - start.stock[resource]
    if (stockDelta !== 0) {
      changes.push({
        resource,
        kind: 'stock',
        delta: stockDelta,
        now: end.stock[resource],
      })
    }
    const productionDelta = end.production[resource] - start.production[resource]
    if (productionDelta !== 0) {
      changes.push({
        resource,
        kind: 'production',
        delta: productionDelta,
        now: end.production[resource],
      })
    }
  }
  return changes
}
