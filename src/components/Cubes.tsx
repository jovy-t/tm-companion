/** The game's cubes: gold is 10, silver is 5, bronze is 1. */
export function cubeCounts(value: number) {
  const v = Math.max(0, Math.floor(value))
  return {
    gold: Math.floor(v / 10),
    silver: Math.floor((v % 10) / 5),
    bronze: v % 5,
  }
}

export function Cubes({ value }: { value: number }) {
  const { gold, silver, bronze } = cubeCounts(value)

  return (
    <div
      className="cubes"
      aria-hidden="true"
      title={`${gold} gold, ${silver} silver, ${bronze} bronze`}
    >
      {Array.from({ length: gold }, (_, i) => (
        <span key={`g${i}`} className="cube gold" />
      ))}
      {Array.from({ length: silver }, (_, i) => (
        <span key={`s${i}`} className="cube silver" />
      ))}
      {Array.from({ length: bronze }, (_, i) => (
        <span key={`b${i}`} className="cube bronze" />
      ))}
    </div>
  )
}
