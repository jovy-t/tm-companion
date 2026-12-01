import { RESOURCE_ICONS } from '../icons'
import { RESOURCE_LABELS, minProduction } from '../gameLogic'
import type { Action } from '../store'
import type { ResourceKey } from '../types'
import { Cubes } from './Cubes'
import { NumberField } from './NumberField'

interface Props {
  resource: ResourceKey
  stock: number
  production: number
  afterProduction: number
  /** Net change to the stockpile so far this generation. */
  stockChange: number
  /** Net change to production so far this generation. */
  productionChange: number
  flash: boolean
  /** The bottom row of the physical board puts production above the resource. */
  mirrored: boolean
  dispatch: (action: Action) => void
}

const SMALL_STEPS = [-1, 1, -5, 5]
const MONEY_STEPS = [-1, 1, -5, 5, -10, 10]

const signed = (n: number) => (n > 0 ? `+${n}` : `−${Math.abs(n)}`)

export function ResourceTile({
  resource,
  stock,
  production,
  afterProduction,
  stockChange,
  productionChange,
  flash,
  mirrored,
  dispatch,
}: Props) {
  const name = RESOURCE_LABELS[resource]
  const steps = resource === 'megacredits' ? MONEY_STEPS : SMALL_STEPS
  const icon = RESOURCE_ICONS[resource]
  const className = ['tile', flash && 'flash', mirrored && 'mirrored']
    .filter(Boolean)
    .join(' ')

  return (
    <section className={className} aria-label={name}>
      <div className="resource-box">
        <header className="tile-head">
          {icon ? (
            <img className="tile-icon" src={icon} alt="" />
          ) : (
            <span className="tile-badge" aria-hidden="true">
              M€
            </span>
          )}
          <h3>{name}</h3>
        </header>

        <div className="stock-block">
          <div className="label-row">
            <span className="field-label">Stockpile</span>
            {stockChange !== 0 && (
              <span className="delta">
                {signed(stockChange)}
                <span className="sr-only"> this generation</span>
              </span>
            )}
          </div>
          <NumberField
            className="stock"
            label={`${name} stockpile`}
            value={stock}
            onCommit={(value) =>
              dispatch({ type: 'setStock', key: resource, value })
            }
          />
        </div>

        <Cubes value={stock} />

        <div className="steps">
          {steps.map((delta) => (
            <button
              key={delta}
              className={delta < 0 ? 'step minus' : 'step plus'}
              aria-label={`${delta > 0 ? 'Add' : 'Remove'} ${Math.abs(delta)} ${name}`}
              onClick={() =>
                dispatch({ type: 'adjustStock', key: resource, delta })
              }
            >
              {signed(delta)}
            </button>
          ))}
        </div>

        <p className="after">
          <span>After production</span>
          <strong>{afterProduction}</strong>
        </p>
      </div>

      <div className="production-box">
        <div className="label-row">
          <span className="field-label">Production</span>
          {productionChange !== 0 && (
            <span
              className={
                productionChange > 0 ? 'delta gain' : 'delta loss'
              }
            >
              {signed(productionChange)}
              <span className="sr-only"> this generation</span>
            </span>
          )}
        </div>
        <div className="production-controls">
          <button
            className="prod-btn minus"
            aria-label={`Lower ${name} production`}
            disabled={production <= minProduction(resource)}
            onClick={() =>
              dispatch({ type: 'adjustProduction', key: resource, delta: -1 })
            }
          >
            −
          </button>
          <strong
            className="production-value"
            aria-label={`${name} production`}
          >
            {production}
          </strong>
          <button
            className="prod-btn plus"
            aria-label={`Raise ${name} production`}
            onClick={() =>
              dispatch({ type: 'adjustProduction', key: resource, delta: 1 })
            }
          >
            +
          </button>
        </div>
      </div>
    </section>
  )
}
