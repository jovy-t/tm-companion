import { describe, expect, it } from 'vitest'
import {
  BONUSES,
  START_GLOBALS,
  canConvertHeat,
  canConvertPlants,
  convertHeat,
  convertPlants,
  createGame,
  describeBonus,
  describeEvent,
  emptyAmounts,
  isFinalGeneration,
  isTerraformed,
  normalizeGame,
  parameterLevels,
  placesTile,
  raiseByHand,
  runProductionPhase,
  soloOutcome,
} from './gameLogic'
import { reducer } from './store'
import type { Game, Globals, ParameterKey, Snapshot } from './types'

const board = (overrides: Partial<Snapshot> = {}): Snapshot => ({
  terraformRating: 14,
  stock: emptyAmounts(0),
  production: emptyAmounts(0),
  ...overrides,
})

/** A solo game with the parameters and stockpiles you want. */
function solo(
  globals: Partial<Globals> = {},
  stock: Partial<Snapshot['stock']> = {},
  extra: Partial<Game> = {},
): Game {
  const base = createGame('solo', board({ stock: { ...emptyAmounts(0), ...stock } }))
  return { ...base, globals: { ...base.globals, ...globals }, ...extra }
}

function raiseTimes(game: Game, parameter: ParameterKey, times: number): Game {
  let next = game
  for (let i = 0; i < times; i++) next = raiseByHand(next, parameter)
  return next
}

const MAXED: Globals = { oxygen: 14, temperature: 8, oceans: 9 }

describe('the tracks', () => {
  it('start at 0%, -30 °C and no oceans', () => {
    expect(START_GLOBALS).toEqual({ oxygen: 0, temperature: -30, oceans: 0 })
    expect(createGame('solo', board()).globals).toEqual(START_GLOBALS)
  })

  it('have 14 oxygen steps, 19 temperature steps and 9 ocean tiles', () => {
    expect(parameterLevels('oxygen')).toHaveLength(14)
    const temperature = parameterLevels('temperature')
    expect(temperature).toHaveLength(19)
    expect(temperature[0]).toBe(-28)
    expect(temperature[temperature.length - 1]).toBe(8)
    expect(parameterLevels('oceans')).toHaveLength(9)
  })

  it('has the four bonus steps printed on the board', () => {
    expect(BONUSES.map(describeBonus)).toEqual([
      '8% oxygen: temperature +1 step',
      '−24 °C: heat production +1',
      '−20 °C: heat production +1',
      '0 °C: place an ocean tile',
    ])
  })
})

describe('raising a parameter with the + button', () => {
  it('moves oxygen up 1% and gives 1 TR', () => {
    const next = raiseByHand(solo(), 'oxygen')
    expect(next.globals.oxygen).toBe(1)
    expect(next.board.terraformRating).toBe(15)
  })

  it('moves temperature up 2 °C and gives 1 TR', () => {
    const next = raiseByHand(solo(), 'temperature')
    expect(next.globals.temperature).toBe(-28)
    expect(next.board.terraformRating).toBe(15)
  })

  it('places an ocean tile and gives 1 TR', () => {
    const next = raiseByHand(solo(), 'oceans')
    expect(next.globals.oceans).toBe(1)
    expect(next.board.terraformRating).toBe(15)
  })

  it('gives nothing once a parameter is maxed', () => {
    for (const parameter of ['oxygen', 'temperature', 'oceans'] as const) {
      const game = solo(MAXED)
      expect(raiseByHand(game, parameter)).toBe(game)
    }
  })

  it('does nothing in multiplayer, which does not track parameters yet', () => {
    const game = createGame('multiplayer', board())
    expect(raiseByHand(game, 'oxygen')).toBe(game)
  })

  it('does nothing once the game has ended', () => {
    const game = solo({}, {}, { ended: true })
    expect(raiseByHand(game, 'oxygen')).toBe(game)
  })

  it('adds up to every step gaining exactly 1 TR', () => {
    // 14 + 19 + 9 = 42 steps, bonus steps included, so TR 14 + 42.
    let game = solo()
    game = raiseTimes(game, 'oxygen', 14)
    game = raiseTimes(game, 'temperature', 19)
    game = raiseTimes(game, 'oceans', 9)
    expect(game.globals).toEqual(MAXED)
    expect(game.board.terraformRating).toBe(14 + 42)
    expect(isTerraformed(game.globals)).toBe(true)
  })
})

describe('bonus steps', () => {
  it('8% oxygen also raises temperature one step', () => {
    const next = raiseByHand(solo({ oxygen: 7 }), 'oxygen')
    expect(next.globals.oxygen).toBe(8)
    expect(next.globals.temperature).toBe(-28)
    expect(next.board.terraformRating).toBe(16)
    expect(next.events.map((e) => e.kind)).toEqual(['raise', 'raise'])
    expect(describeEvent(next.events[1])).toBe(
      'Bonus at 8% oxygen: Temperature −30 °C → −28 °C (+1 TR)',
    )
  })

  it('does not set off the oxygen bonus before 8%', () => {
    const next = raiseByHand(solo({ oxygen: 6 }), 'oxygen')
    expect(next.globals.oxygen).toBe(7)
    expect(next.globals.temperature).toBe(-30)
  })

  it('-24 °C gives 1 heat production', () => {
    const next = raiseByHand(solo({ temperature: -26 }), 'temperature')
    expect(next.globals.temperature).toBe(-24)
    expect(next.board.production.heat).toBe(1)
    expect(next.board.terraformRating).toBe(15)
    expect(describeEvent(next.events[1])).toBe(
      'Bonus at −24 °C: heat production +1',
    )
  })

  it('-20 °C gives 1 heat production', () => {
    const next = raiseByHand(solo({ temperature: -22 }), 'temperature')
    expect(next.globals.temperature).toBe(-20)
    expect(next.board.production.heat).toBe(1)
  })

  it('0 °C places an ocean tile and gives 1 TR for it', () => {
    const next = raiseByHand(solo({ temperature: -2 }), 'temperature')
    expect(next.globals.temperature).toBe(0)
    expect(next.globals.oceans).toBe(1)
    expect(next.board.terraformRating).toBe(16)
    expect(next.events).toHaveLength(2)
  })

  it('0 °C gives no ocean when all 9 are already placed', () => {
    const next = raiseByHand(solo({ temperature: -2, oceans: 9 }), 'temperature')
    expect(next.globals.temperature).toBe(0)
    expect(next.globals.oceans).toBe(9)
    expect(next.board.terraformRating).toBe(15)
  })

  it('8% oxygen gives no temperature step when temperature is maxed', () => {
    const next = raiseByHand(solo({ oxygen: 7, temperature: 8 }), 'oxygen')
    expect(next.globals.oxygen).toBe(8)
    expect(next.globals.temperature).toBe(8)
    expect(next.board.terraformRating).toBe(15)
  })

  it('chains: oxygen to 8% can reach 0 °C and then place an ocean', () => {
    const next = raiseByHand(solo({ oxygen: 7, temperature: -2 }), 'oxygen')
    expect(next.globals).toEqual({ oxygen: 8, temperature: 0, oceans: 1 })
    expect(next.board.terraformRating).toBe(17)
    expect(next.events.map(describeEvent)).toEqual([
      'Oxygen 7% → 8% (+1 TR)',
      'Bonus at 8% oxygen: Temperature −2 °C → 0 °C (+1 TR)',
      'Bonus at 0 °C: Ocean tile placed, 1 of 9 (+1 TR)',
    ])
  })

  it('chains: oxygen to 8% can reach -24 °C and add heat production', () => {
    const next = raiseByHand(solo({ oxygen: 7, temperature: -26 }), 'oxygen')
    expect(next.globals.temperature).toBe(-24)
    expect(next.board.production.heat).toBe(1)
    expect(next.board.terraformRating).toBe(16)
  })

  it('walking the whole temperature track gives both heat bonuses and one ocean', () => {
    const next = raiseTimes(solo(), 'temperature', 19)
    expect(next.globals.temperature).toBe(8)
    expect(next.board.production.heat).toBe(2)
    expect(next.globals.oceans).toBe(1)
  })
})

describe('converting heat', () => {
  it('spends 8 heat, raises temperature and gives 1 TR', () => {
    const next = convertHeat(solo({}, { heat: 10 }))
    expect(next.board.stock.heat).toBe(2)
    expect(next.globals.temperature).toBe(-28)
    expect(next.board.terraformRating).toBe(15)
    expect(next.events.map(describeEvent)).toEqual([
      'Spent 8 heat',
      'Temperature −30 °C → −28 °C (+1 TR)',
    ])
  })

  it('sets off bonus steps like any other raise', () => {
    const next = convertHeat(solo({ temperature: -26 }, { heat: 8 }))
    expect(next.board.production.heat).toBe(1)
  })

  it('needs 8 heat', () => {
    const game = solo({}, { heat: 7 })
    expect(canConvertHeat(game)).toBe(false)
    expect(convertHeat(game)).toBe(game)
  })

  it('is not offered once temperature is maxed', () => {
    const game = solo({ temperature: 8 }, { heat: 20 })
    expect(canConvertHeat(game)).toBe(false)
    expect(convertHeat(game)).toBe(game)
  })

  it('is not offered once the game has ended', () => {
    const game = solo({}, { heat: 20 }, { ended: true })
    expect(canConvertHeat(game)).toBe(false)
  })

  it('does nothing in multiplayer', () => {
    const base = createGame(
      'multiplayer',
      board({ stock: { ...emptyAmounts(0), heat: 20 } }),
    )
    expect(convertHeat(base)).toBe(base)
  })
})

describe('converting plants', () => {
  it('spends 8 plants, raises oxygen and gives 1 TR', () => {
    const next = convertPlants(solo({}, { plants: 10 }))
    expect(next.board.stock.plants).toBe(2)
    expect(next.globals.oxygen).toBe(1)
    expect(next.board.terraformRating).toBe(15)
    expect(next.events.map(describeEvent)).toEqual([
      'Spent 8 plants on a greenery tile',
      'Oxygen 0% → 1% (+1 TR)',
    ])
  })

  it('can set off the 8% oxygen bonus', () => {
    const next = convertPlants(solo({ oxygen: 7 }, { plants: 8 }))
    expect(next.globals.oxygen).toBe(8)
    expect(next.globals.temperature).toBe(-28)
    expect(next.board.terraformRating).toBe(16)
  })

  it('needs 8 plants', () => {
    const game = solo({}, { plants: 7 })
    expect(canConvertPlants(game)).toBe(false)
    expect(convertPlants(game)).toBe(game)
  })

  it('still places the tile when oxygen is maxed, just with no TR', () => {
    const next = convertPlants(solo({ oxygen: 14 }, { plants: 8 }))
    expect(next.board.stock.plants).toBe(0)
    expect(next.board.terraformRating).toBe(14)
    expect(next.globals.oxygen).toBe(14)
    expect(next.events.map((e) => e.kind)).toEqual(['convert'])
  })

  it('after the game ends, places the tile without raising oxygen or TR', () => {
    const game = solo({ oxygen: 5 }, { plants: 16 }, { ended: true })
    const next = convertPlants(game)
    expect(next.board.stock.plants).toBe(8)
    expect(next.globals.oxygen).toBe(5)
    expect(next.board.terraformRating).toBe(14)
    // And again, since there are plants left for another tile.
    expect(convertPlants(next).board.stock.plants).toBe(0)
  })
})

describe('the end of the game', () => {
  it('a solo game ends after the generation in which all three are maxed', () => {
    const game = solo(MAXED, {}, { generation: 5 })
    expect(isFinalGeneration(game)).toBe(true)

    const done = runProductionPhase(game)
    expect(done.ended).toBe(true)
    expect(done.generation).toBe(5)
    expect(soloOutcome(done)).toBe('won')
  })

  it('is not final while any parameter is short', () => {
    const game = solo({ ...MAXED, oceans: 8 }, {}, { generation: 5 })
    expect(isFinalGeneration(game)).toBe(false)
    expect(runProductionPhase(game).generation).toBe(6)
  })

  it('a solo game is lost if generation 14 ends without terraforming', () => {
    let game = solo()
    for (let i = 0; i < 14; i++) game = runProductionPhase(game)
    expect(game.ended).toBe(true)
    expect(soloOutcome(game)).toBe('lost')
  })

  it('finishing terraforming during generation 14 still wins', () => {
    const done = runProductionPhase(solo(MAXED, {}, { generation: 14 }))
    expect(done.ended).toBe(true)
    expect(soloOutcome(done)).toBe('won')
  })

  it('has no outcome while the game is running, or in multiplayer', () => {
    expect(soloOutcome(solo(MAXED))).toBe(null)
    const multi = createGame('multiplayer', board())
    expect(soloOutcome(multi)).toBe(null)
    expect(isFinalGeneration({ ...multi, globals: MAXED })).toBe(false)
  })
})

describe('events and history', () => {
  it('moves the generation events and parameters into the history entry', () => {
    const played = raiseByHand(solo(), 'oxygen')
    const next = runProductionPhase(played)
    expect(next.events).toEqual([])
    expect(next.history[0].events).toHaveLength(1)
    expect(next.history[0].globals?.oxygen).toBe(1)
  })

  it('knows which events put a tile on the map', () => {
    const plants = convertPlants(solo({}, { plants: 8 }))
    expect(plants.events.some(placesTile)).toBe(true)
    expect(raiseByHand(solo(), 'oceans').events.some(placesTile)).toBe(true)
    expect(raiseByHand(solo(), 'oxygen').events.some(placesTile)).toBe(false)
    expect(
      convertHeat(solo({}, { heat: 8 })).events.some(placesTile),
    ).toBe(false)
  })
})

describe('undo, redo and saved games', () => {
  const start = (game: Game) =>
    reducer({ game: null, past: [], future: [] }, { type: 'start', game })

  it('undoes a whole chain in one step, and redoes it', () => {
    const before = solo({ oxygen: 7, temperature: -2 })
    let state = start(before)
    state = reducer(state, { type: 'raiseParameter', parameter: 'oxygen' })
    expect(state.game?.globals).toEqual({ oxygen: 8, temperature: 0, oceans: 1 })
    expect(state.past).toHaveLength(1)

    state = reducer(state, { type: 'undo' })
    expect(state.game).toEqual(before)

    state = reducer(state, { type: 'redo' })
    expect(state.game?.globals).toEqual({ oxygen: 8, temperature: 0, oceans: 1 })
    expect(state.game?.board.terraformRating).toBe(17)
  })

  it('does not add an undo step when nothing happened', () => {
    let state = start(solo(MAXED))
    state = reducer(state, { type: 'raiseParameter', parameter: 'oxygen' })
    state = reducer(state, { type: 'convertHeat' })
    expect(state.past).toHaveLength(0)
  })

  it('converts through the reducer', () => {
    let state = start(solo({}, { heat: 8, plants: 8 }))
    state = reducer(state, { type: 'convertHeat' })
    state = reducer(state, { type: 'convertPlants' })
    expect(state.game?.globals).toMatchObject({ oxygen: 1, temperature: -28 })
    expect(state.game?.board.terraformRating).toBe(16)
    expect(state.past).toHaveLength(2)
  })

  it('fills in parameters for games saved before Phase 2', () => {
    const oldSave = {
      ...createGame('solo', board()),
      globals: undefined,
      events: undefined,
    } as unknown as Game
    const loaded = normalizeGame(oldSave)
    expect(loaded.globals).toEqual(START_GLOBALS)
    expect(loaded.events).toEqual([])
  })

  it('keeps valid saved parameters as they are', () => {
    const game = solo({ oxygen: 3, temperature: -10, oceans: 4 })
    expect(normalizeGame(game)).toBe(game)
  })

  it('replaces saved parameters that cannot be real', () => {
    const odd = solo({ temperature: -29 })
    expect(normalizeGame(odd).globals).toEqual(START_GLOBALS)
    const tooHigh = solo({ oxygen: 20 })
    expect(normalizeGame(tooHigh).globals).toEqual(START_GLOBALS)
  })
})
