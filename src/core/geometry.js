const EPS = 1e-6
const cross = (a, b, c) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
const length = (a, b) => Math.hypot(a.x - b.x, a.y - b.y)
const key = (u, v) => u < v ? u + '-' + v : v + '-' + u

function pointSegmentDistance(p, a, b) {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const projection = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy)
  const t = Math.max(0, Math.min(1, projection || 0))
  return Math.hypot(p.x - a.x - t * dx, p.y - a.y - t * dy)
}

function intersects(a, b, c, d) {
  if (Math.max(a.x, b.x) < Math.min(c.x, d.x) - EPS ||
      Math.max(c.x, d.x) < Math.min(a.x, b.x) - EPS ||
      Math.max(a.y, b.y) < Math.min(c.y, d.y) - EPS ||
      Math.max(c.y, d.y) < Math.min(a.y, b.y) - EPS) return false
  const sign = x => Math.abs(x) <= EPS ? 0 : Math.sign(x)
  return sign(cross(a, b, c)) * sign(cross(a, b, d)) <= 0 &&
    sign(cross(c, d, a)) * sign(cross(c, d, b)) <= 0
}

function hullCount(points) {
  const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y)
  function half(sequence) {
    const chain = []
    for (const p of sequence) {
      while (chain.length >= 2 && cross(chain[chain.length - 2], chain[chain.length - 1], p) <= 0) chain.pop()
      chain.push(p)
    }
    return chain.length
  }
  return half(sorted) + half(sorted.reverse()) - 2
}

function inside(p, a, b, c) {
  const x = cross(a, b, p)
  const y = cross(b, c, p)
  if ((x > EPS && y < -EPS) || (x < -EPS && y > EPS)) return false
  const z = cross(c, a, p)
  return (x >= -EPS && y >= -EPS && z >= -EPS) || (x <= EPS && y <= EPS && z <= EPS)
}

function incenter(a, b, c) {
  const x = length(b, c)
  const y = length(a, c)
  const z = length(a, b)
  const sum = x + y + z
  return {
    x: (x * a.x + y * b.x + z * c.x) / sum,
    y: (x * a.y + y * b.y + z * c.y) / sum,
    r: Math.abs(cross(a, b, c)) / sum
  }
}
module.exports = { EPS, cross, length, key, pointSegmentDistance, intersects, hullCount, inside, incenter }
