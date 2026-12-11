import { describeEvent } from '../gameLogic'
import type { GameEvent } from '../types'

/** A plain list of what happened to the parameters, oldest first. */
export function EventList({ events }: { events: GameEvent[] }) {
  return (
    <ol className="event-list">
      {events.map((event, index) => (
        <li key={index}>{describeEvent(event)}</li>
      ))}
    </ol>
  )
}
