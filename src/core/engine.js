const g = require('./geometry')
const { board, applyEdge, isLegalEdge, legalEdges } = require('./board')

function createGame(points) {
  const hull = g.hullCount(points)
  return {
    points, maxEdges: 3 * points.length - 3 - hull, maxTriangles: 2 * points.length - 2 - hull,
    edges: [], triangles: [], scores: { 1: 0, 2: 0 }, currentPlayer: 1,
    turnNumber: 1, phase: 'ROLL', diceValue: 0, linesLeft: 0, exact: false
  }
}

const remaining = game => game.maxEdges - game.edges.length
const edgeKeys = game => new Set(game.edges.map(({ u, v }) => g.key(u, v)))

function nextTurn(game) {
  return { ...game, currentPlayer: 3 - game.currentPlayer, turnNumber: game.turnNumber + 1,
    phase: 'ROLL', diceValue: 0, linesLeft: 0, exact: false }
}

function roll(game, diceValue) {
  if (game.phase !== 'ROLL' || !Number.isInteger(diceValue) || diceValue < 1 || diceValue > 6) throw new Error('当前不能掷骰')
  const rem = remaining(game)
  const overshoot = diceValue > rem
  return { ...game, diceValue, phase: overshoot ? 'OVERSHOOT' : 'DRAW',
    linesLeft: overshoot ? 0 : diceValue, exact: diceValue === rem }
}

function draw(game, u, v) {
  const keys = edgeKeys(game)
  if (game.phase !== 'DRAW' || game.linesLeft <= 0 || !isLegalEdge(game, u, v)) throw new Error('不能交叉或穿过其他点')
  const owner = game.currentPlayer
  const geometry = board(game.points)
  const captured = game.points.map((_, index) => index)
    .filter(w => keys.has(g.key(u, w)) && keys.has(g.key(v, w)) && geometry.empty(u, v, w))
    .map(w => {
      const [a, b, c] = [u, v, w].sort((x, y) => x - y)
      return { a, b, c, owner }
    })
  const updated = { ...game, edges: [...game.edges, { u: Math.min(u, v), v: Math.max(u, v), owner }],
    triangles: [...game.triangles, ...captured], linesLeft: game.linesLeft - 1,
    scores: { ...game.scores, [owner]: game.scores[owner] + captured.length } }
  if (remaining(updated) === 0 || applyEdge(game, updated, updated.edges[game.edges.length]) === 0) return { ...updated, phase: 'GAMEOVER', linesLeft: 0 }
  return updated.linesLeft === 0 ? nextTurn(updated) : updated
}

function undo(game, previous) {
  return previous && game.phase === 'DRAW' && game.turnNumber === previous.turnNumber &&
    game.edges.length === previous.edges.length + 1 ? previous : game
}

module.exports = { createGame, remaining, edgeKeys, isLegalEdge, legalEdges, nextTurn, roll, draw, undo }
