const { cross, EPS, inside, intersects, pointSegmentDistance } = require('./geometry')

// The engine replaces arrays on writes. Identity keeps caches valid for undo and replay.
const boards = new WeakMap()
const positions = new WeakMap()

function board(points) {
  if (boards.has(points)) return boards.get(points)
  const size = points.length
  const candidates = []
  const clear = new Uint8Array(size * size)
  const triangles = new Int8Array(size ** 3)
  for (let u = 0; u < size; u++) {
    for (let v = u + 1; v < size; v++) {
      if (points.every((p, i) => i === u || i === v || pointSegmentDistance(p, points[u], points[v]) >= 0.0025)) {
        candidates.push([u, v])
        clear[u * size + v] = clear[v * size + u] = 1
      }
    }
  }

  function blocked(u, v, edge) {
    const { u: a, v: b } = edge
    if (u === a || u === b || v === a || v === b) return (u === a && v === b) || (u === b && v === a)
    return intersects(points[u], points[v], points[a], points[b])
  }

  function empty(u, v, w) {
    if (u === v || u === w || v === w) return false
    const a = Math.min(u, v, w)
    const c = Math.max(u, v, w)
    const b = u + v + w - a - c
    const slot = (a * size + b) * size + c
    if (!triangles[slot]) {
      const empty = Math.abs(cross(points[a], points[b], points[c])) > EPS &&
        points.every((p, i) => i === a || i === b || i === c || !inside(p, points[a], points[b], points[c]))
      triangles[slot] = empty ? 1 : -1
    }
    return triangles[slot] === 1
  }

  const result = { candidates, clear, size, blocked, empty }
  boards.set(points, result)
  return result
}

function legalEdges(game) {
  let position = positions.get(game.edges)
  if (position?.points !== game.points) {
    const geometry = board(game.points)
    position = { points: game.points, legal: geometry.candidates.filter(([u, v]) =>
      !game.edges.some(edge => geometry.blocked(u, v, edge))) }
    positions.set(game.edges, position)
  }
  return position.legal
}

function applyEdge(previous, updated, edge) {
  const geometry = board(previous.points)
  const legal = legalEdges(previous).filter(([u, v]) => !geometry.blocked(u, v, edge))
  positions.set(updated.edges, { points: updated.points, legal })
  return legal.length
}

function isLegalEdge(game, u, v) {
  if (!Number.isInteger(u) || !Number.isInteger(v)) return false
  const geometry = board(game.points)
  return Boolean(game.points[u] && game.points[v] && geometry.clear[u * geometry.size + v] &&
    !game.edges.some(edge => geometry.blocked(u, v, edge)))
}

module.exports = { board, legalEdges, applyEdge, isLegalEdge }
