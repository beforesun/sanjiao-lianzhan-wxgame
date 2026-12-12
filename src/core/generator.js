const { cross } = require('./geometry')
const squareDistance = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2

function generatePoints(count = 20, random = Math.random) {
  if (!Number.isInteger(count) || count < 6 || count > 20) throw new RangeError('点数须为 6–20')
  let spacing = count >= 16 ? 0.135 : count >= 12 ? 0.165 : 0.21
  let clearance = 0.011
  const points = []
  const pairs = []
  const distances = new Float64Array(count)
  for (let round = 0; round < 12; round++) {
    let misses = 0
    while (misses < 240) {
      const p = { id: points.length, x: 0.03 + 0.94 * random(), y: 0.03 + 0.94 * random() }
      misses++
      if (points.some((q, i) => (distances[i] = squareDistance(p, q)) < spacing * spacing)) continue
      const safe = pairs.every(({ a, b, d }) => {
        const area = cross(a, b, p)
        return area * area >= clearance * clearance * Math.max(d, distances[a.id], distances[b.id])
      })
      if (!safe) continue
      for (const a of points) pairs.push({ a, b: p, d: distances[a.id] })
      points.push(p)
      if (points.length === count) return points
      misses = 0
    }
    spacing *= 0.86
    clearance = Math.max(0.0026, clearance * 0.72)
  }
  // Even a degenerate random source can finish with a well-spaced board.
  const rotation = random() * Math.PI * 2
  return Array.from({ length: count }, (_, id) => {
    const angle = rotation + 2 * Math.PI * id / count
    return { id, x: 0.5 + 0.46 * Math.cos(angle), y: 0.5 + 0.46 * Math.sin(angle) }
  })
}
module.exports = { generatePoints }
