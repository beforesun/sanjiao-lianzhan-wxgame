const { length } = require('./geometry')
const { board, legalEdges } = require('./board')

function chooseEdge(game, difficulty, random = Math.random) {
  const legal = legalEdges(game)
  if (!legal.length) return null
  const { points, edges, linesLeft } = game
  const { size, empty } = board(points)
  const status = new Uint8Array(size * size)
  function mark(u, v, value) {
    status[u * size + v] = status[v * size + u] = value
  }
  for (const [u, v] of legal) mark(u, v, 1)
  for (const { u, v } of edges) mark(u, v, 2)
  const smart = difficulty === 'smart'
  const pick = choices => choices[Math.floor(random() * choices.length)]
  const preferred = []
  let best = -Infinity
  for (const edge of legal) {
    const [u, v] = edge
    let captures = 0
    let setups = 0
    for (let w = 0; w < size; w++) {
      const total = status[u * size + w] + status[v * size + w]
      if (total === 4 && empty(u, v, w)) captures++
      if (smart && total === 3 && empty(u, v, w)) setups++
    }
    if (smart) {
      const score = 120 * captures + setups * (linesLeft === 1 ? -45 : 16) - 4 * length(points[u], points[v])
      if (score > best) preferred.length = 0
      if (score >= best) preferred.push(edge)
      best = Math.max(best, score)
    } else if (captures) preferred.push(edge)
  }
  return pick(smart || (preferred.length && random() < 0.55) ? preferred : legal)
}
module.exports = { chooseEdge }
