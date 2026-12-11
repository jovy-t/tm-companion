import {
  PARAMETER_KEYS,
  PARAMETER_LABELS,
  RESOURCE_KEYS,
  RESOURCE_LABELS,
  diffBoards,
  formatParameter,
  startOfGeneration,
} from '../gameLogic'
import type { Game, HistoryEntry, Snapshot } from '../types'
import { EventList } from './EventList'

interface Props {
  game: Game
}

const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`)

function WhatChanged({ start, end }: { start: Snapshot | null; end: Snapshot }) {
  if (!start) {
    return (
      <p className="changes-empty">
        Changes weren't tracked for this generation.
      </p>
    )
  }

  const changes = diffBoards(start, end)
  if (changes.length === 0) {
    return <p className="changes-empty">No changes this generation.</p>
  }

  const stock = changes.filter((change) => change.kind === 'stock')
  const production = changes.filter((change) => change.kind === 'production')

  return (
    <div className="change-groups">
      {stock.length > 0 && (
        <div className="change-group">
          <h4>Stockpile</h4>
          <ul className="changes">
            {stock.map((change) => (
              <li key={change.resource} className="change">
                {RESOURCE_LABELS[change.resource]}{' '}
                <strong>{signed(change.delta)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
      {production.length > 0 && (
        <div className="change-group">
          <h4>Production</h4>
          <ul className="changes">
            {production.map((change) => (
              <li
                key={change.resource}
                className={change.delta > 0 ? 'change gain' : 'change loss'}
              >
                {RESOURCE_LABELS[change.resource]}{' '}
                <strong>{signed(change.delta)}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

/** A small arrow when production went up or down during the generation. */
function ProductionTrend({ change }: { change: number }) {
  if (change === 0) return <span className="trend" />
  return (
    <span className={change > 0 ? 'trend up' : 'trend down'}>
      <span aria-hidden="true">{change > 0 ? '▲' : '▼'}</span>
      <span className="sr-only">
        {change > 0 ? ' production went up' : ' production went down'}
      </span>
    </span>
  )
}

function GenerationDetails({
  entry,
  start,
  showParameters,
}: {
  entry: HistoryEntry
  start: Snapshot | null
  showParameters: boolean
}) {
  const { before, after, globals, events } = entry
  return (
    <details className="history-entry">
      <summary>
        <span className="history-gen">Generation {entry.generation}</span>
        <span className="history-gist">
          M€ {before.stock.megacredits} to {after.stock.megacredits}
        </span>
      </summary>

      <div className="changed">
        <h3>What changed</h3>
        <WhatChanged start={start} end={before} />
      </div>

      {showParameters && events && events.length > 0 && (
        <div className="changed">
          <h3>Parameter events</h3>
          <EventList events={events} />
        </div>
      )}

      {showParameters && globals && (
        <div className="changed">
          <h3>Parameters at the end of the generation</h3>
          <ul className="changes">
            {PARAMETER_KEYS.map((key) => (
              <li key={key} className="change">
                {PARAMETER_LABELS[key]}{' '}
                <strong>{formatParameter(key, globals[key])}</strong>
              </li>
            ))}
          </ul>
        </div>
      )}

      <table className="history-table">
        <thead>
          <tr>
            <th scope="col">Resource</th>
            <th scope="col">End of generation</th>
            <th scope="col">Production</th>
            <th scope="col">After production</th>
          </tr>
        </thead>
        <tbody>
          {RESOURCE_KEYS.map((key) => (
            <tr key={key} style={{ ['--tone' as string]: `var(--${key})` }}>
              <th scope="row">
                <span className="dot" aria-hidden="true" />
                {RESOURCE_LABELS[key]}
              </th>
              <td>{before.stock[key]}</td>
              <td>
                {before.production[key]}
                <ProductionTrend
                  change={
                    start ? before.production[key] - start.production[key] : 0
                  }
                />
              </td>
              <td>{after.stock[key]}</td>
            </tr>
          ))}
          <tr className="history-tr">
            <th scope="row">Terraform rating</th>
            <td colSpan={3}>{before.terraformRating}</td>
          </tr>
        </tbody>
      </table>
    </details>
  )
}

export function History({ game }: Props) {
  if (game.history.length === 0) {
    return (
      <div className="empty">
        <h2>No generations saved yet</h2>
        <p>
          When you run the production phase, the numbers from that generation
          are saved here so you can check them later.
        </p>
      </div>
    )
  }

  return (
    <div className="history">
      {game.history
        .map((entry, index) => (
          <GenerationDetails
            key={entry.generation}
            entry={entry}
            start={startOfGeneration(game, index)}
            showParameters={game.mode === 'solo'}
          />
        ))
        .reverse()}
    </div>
  )
}
