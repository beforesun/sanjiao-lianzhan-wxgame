const g = require('./geometry')
const e = require('./engine')

function chooseEdge(game, difficulty, random = Math.random) {
  const legal = e.legalEdges(game)
  if (!legal.length) return null
  const keys = e.edgeKeys(game)
  const available = new Set(legal.map(([u, v]) => g.key(u, v)))
  const pick = edges => edges[Math.floor(random() * edges.length)]
  const choices = legal.map(edge => {
    const [u, v] = edge
    let capture = 0
    let setups = 0
    for (const w of e.emptyTriangles(game, u, v)) {
      const a = g.key(u, w)
      const b = g.key(v, w)
      if (keys.has(a) && keys.has(b)) capture++
      else if (keys.has(a) !== keys.has(b)) {
        const missing = keys.has(a) ? b : a
        if (available.has(missing)) setups++
      }
    }
    return { edge, capture, score: 120 * capture + setups * (game.linesLeft === 1 ? -45 : 16) -
      4 * g.length(game.points[u], game.points[v]) }
  })
  if (difficulty === 'smart') {
    const best = Math.max(...choices.map(choice => choice.score))
    return pick(choices.filter(choice => choice.score === best)).edge
  }
  const captures = choices.filter(choice => choice.capture).map(choice => choice.edge)
  return pick(captures.length && random() < 0.55 ? captures : legal)
}
module.exports = { chooseEdge }
