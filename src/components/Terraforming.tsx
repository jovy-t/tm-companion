import { useState, type ReactNode } from 'react'
import {
  BONUSES,
  CONVERSION_COST,
  PARAMETER_LABELS,
  SOLO_LAST_GENERATION,
  bonusesAt,
  canConvertHeat,
  canConvertPlants,
  describeBonus,
  formatParameter,
  isMaxed,
  isTerraformed,
  parameterLevels,
  placesTile,
  soloOutcome,
} from '../gameLogic'
import type { Action } from '../store'
import type { Game, ParameterKey } from '../types'
import '../world.css'

interface Props {
  game: Game
  dispatch: (action: Action) => void
}

const TONES: Record<ParameterKey, string> = {
  oxygen: 'var(--plants)',
  temperature: 'var(--heat)',
  oceans: 'var(--haze)',
}

/** A flat row of squares, one per step. Bonus steps have an orange base. */
function Track({ parameter, value }: { parameter: ParameterKey; value: number }) {
  return (
    <div
      className="track"
      role="img"
      aria-label={`${PARAMETER_LABELS[parameter]}: ${formatParameter(parameter, value)}`}
    >
      {parameterLevels(parameter).map((level) => {
        const className = [
          'seg',
          level <= value && 'on',
          bonusesAt(parameter, level).length > 0 && 'bonus',
        ]
          .filter(Boolean)
          .join(' ')
        return <span key={level} className={className} />
      })}
    </div>
  )
}

interface RowProps {
  parameter: ParameterKey
  value: number
  children: ReactNode
}

function ParameterRow({ parameter, value, children }: RowProps) {
  return (
    <div className="param" style={{ ['--tone' as string]: TONES[parameter] }}>
      <div className="param-head">
        <h3>{PARAMETER_LABELS[parameter]}</h3>
        <strong className="param-value">{formatParameter(parameter, value)}</strong>
      </div>
      <Track parameter={parameter} value={value} />
      <div className="param-actions">{children}</div>
    </div>
  )
}

export function Terraforming({ game, dispatch }: Props) {
  const { globals, board, ended, events } = game
  const outcome = soloOutcome(game)
  const terraformed = isTerraformed(globals)

  // The placement-bonus reminder stays until you dismiss it or the generation ends.
  const [dismissed, setDismissed] = useState({
    generation: game.generation,
    count: 0,
  })
  const alreadySeen =
    dismissed.generation === game.generation
      ? Math.min(dismissed.count, events.length)
      : 0
  const showTileNote = events.slice(alreadySeen).some(placesTile)

  const raise = (parameter: ParameterKey) => (
    <button
      className="act raise"
      aria-label={`Raise ${PARAMETER_LABELS[parameter].toLowerCase()} one step`}
      onClick={() => dispatch({ type: 'raiseParameter', parameter })}
    >
      + 1 step
    </button>
  )

  const maxed = (parameter: ParameterKey) => (
    <span className="maxed">{PARAMETER_LABELS[parameter]} maxed</span>
  )

  // Before the game ends: the + button, or "maxed". After it ends: nothing.
  const raiseOrMaxed = (parameter: ParameterKey) =>
    ended ? null : isMaxed(globals, parameter) ? maxed(parameter) : raise(parameter)

  return (
    <section className="world" aria-label="Global parameters">
      <h2>Global parameters</h2>

      {outcome === 'won' && (
        <p className="world-banner won">
          <strong>Mars is terraformed.</strong> You finished in generation{' '}
          {game.generation}. You can still convert plants into greenery tiles
          (they no longer give oxygen or TR), then count your VPs.
        </p>
      )}
      {outcome === 'lost' && (
        <p className="world-banner lost">
          <strong>Not terraformed.</strong> Generation {SOLO_LAST_GENERATION} is
          over and Mars isn't finished, so this solo game is lost. You can still
          convert plants into greenery tiles (no oxygen or TR), then count your
          VPs.
        </p>
      )}
      {!ended && terraformed && (
        <p className="world-banner">
          <strong>All three parameters are maxed.</strong> Finish this
          generation and run production. Then you get one last chance to
          convert plants.
        </p>
      )}

      <ParameterRow parameter="oxygen" value={globals.oxygen}>
        {raiseOrMaxed('oxygen')}
        <button
          className="act convert"
          aria-label={`Spend ${CONVERSION_COST} plants to place a greenery tile`}
          disabled={!canConvertPlants(game)}
          onClick={() => dispatch({ type: 'convertPlants' })}
        >
          <span>Spend {CONVERSION_COST} plants</span>
          <small>have {board.stock.plants}</small>
        </button>
      </ParameterRow>
      {!ended && isMaxed(globals, 'oxygen') && (
        <p className="param-hint">
          Oxygen is maxed, so a greenery tile still counts as a tile but gives
          no TR.
        </p>
      )}

      <ParameterRow parameter="temperature" value={globals.temperature}>
        {raiseOrMaxed('temperature')}
        {!ended && !isMaxed(globals, 'temperature') && (
          <button
            className="act convert"
            aria-label={`Spend ${CONVERSION_COST} heat to raise temperature one step`}
            disabled={!canConvertHeat(game)}
            onClick={() => dispatch({ type: 'convertHeat' })}
          >
            <span>Spend {CONVERSION_COST} heat</span>
            <small>have {board.stock.heat}</small>
          </button>
        )}
      </ParameterRow>

      <ParameterRow parameter="oceans" value={globals.oceans}>
        {ended ? null : isMaxed(globals, 'oceans') ? (
          maxed('oceans')
        ) : (
          <button
            className="act raise"
            aria-label="Place an ocean tile"
            onClick={() => dispatch({ type: 'raiseParameter', parameter: 'oceans' })}
          >
            + Ocean tile
          </button>
        )}
      </ParameterRow>

      {showTileNote && (
        <div className="world-note">
          <p>
            Placed a tile? If its spot has a placement bonus, adjust your
            resources above.
          </p>
          <button
            className="quiet"
            onClick={() =>
              setDismissed({ generation: game.generation, count: events.length })
            }
          >
            Got it
          </button>
        </div>
      )}

      <details className="bonus-key">
        <summary>Bonus steps</summary>
        <p>
          Marked in orange on the tracks. Reaching one gives its bonus
          automatically.
        </p>
        <ul>
          {BONUSES.map((bonus) => (
            <li key={`${bonus.parameter}-${bonus.level}`}>{describeBonus(bonus)}</li>
          ))}
        </ul>
      </details>
    </section>
  )
}
