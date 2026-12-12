const { cross, length } = require('./geometry')

function generatePoints(count = 20, random = Math.random) {
  if (!Number.isInteger(count) || count < 6 || count > 20) throw new RangeError('点数须为 6–20')
  let spacing = count >= 16 ? 0.135 : count >= 12 ? 0.165 : 0.21
  let clearance = 0.011
  for (let round = 0; round < 12; round++) {
    const points = []
    for (let attempt = 0; attempt < 4000 && points.length < count; attempt++) {
      const p = { id: points.length, x: 0.03 + 0.94 * random(), y: 0.03 + 0.94 * random() }
      if (points.some(q => length(p, q) < spacing)) continue
      const valid = points.every((a, i) => points.slice(0, i).every(b =>
        Math.abs(cross(a, b, p)) >= clearance * Math.max(length(a, b), length(a, p), length(b, p))))
      if (valid) points.push(p)
    }
    if (points.length === count) return points
    spacing *= 0.86
    clearance = Math.max(0.0026, clearance * 0.72)
  }
  // A rotated regular polygon preserves the minimum altitude at all supported sizes.
  const rotation = random() * Math.PI * 2
  return Array.from({ length: count }, (_, id) => {
    const angle = rotation + 2 * Math.PI * id / count
    return { id, x: 0.5 + 0.46 * Math.cos(angle), y: 0.5 + 0.46 * Math.sin(angle) }
  })
}
module.exports = { generatePoints }
