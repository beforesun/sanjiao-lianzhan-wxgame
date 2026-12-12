const { test } = require('node:test')
const assert = require('node:assert/strict')
const e = require('../src/core/engine')
const g = require('../src/core/geometry')
const { generatePoints } = require('../src/core/generator')
const { chooseEdge } = require('../src/core/ai')

function seeded(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  }
}

const points = pairs => pairs.map(([x, y], id) => ({ id, x, y }))
const square = () => e.createGame(points([[.1,.1],[.9,.1],[.9,.9],[.1,.9]]))
const withEdges = (game, edges) => ({ ...game, edges: edges.map(([u, v]) => ({ u, v, owner: 1 })) })

test('每个规格点数生成 100 盘并保有禁止穿点距离', () => {
  const random = seeded(47)
  for (let n = 6; n <= 20; n++) {
    for (let repeat = 0; repeat < 100; repeat++) {
      const board = generatePoints(n, random)
      assert.equal(board.length, n)
      for (const { id, x, y } of board) {
        assert.ok(x >= .03 && x <= .97 && y >= .03 && y <= .97)
        for (let j = 0; j < id; j++) {
          for (let k = 0; k < j; k++) {
            const a = board[id]
            const b = board[j]
            const c = board[k]
            assert.ok(Math.abs(g.cross(a, b, c)) / Math.max(g.length(a, b), g.length(b, c), g.length(c, a)) >= .0025)
          }
        }
      }
    }
  }
  assert.equal(generatePoints(20, () => 0.5).length, 20)
})

test('随机整局满足欧拉边数、空心三角数和总分', () => {
  const random = seeded(7301)
  for (let n = 6; n <= 20; n++) {
    for (let repeat = 0; repeat < 8; repeat++) {
      let game = e.createGame(generatePoints(n, random))
      const hull = g.hullCount(game.points)
      for (let i = 0; game.phase !== 'GAMEOVER' && i < 2000; i++) {
        if (game.phase === 'ROLL') game = e.roll(game, 1 + Math.floor(random() * 6))
        else if (game.phase === 'OVERSHOOT') game = e.nextTurn(game)
        else {
          const choices = e.legalEdges(game)
          assert.ok(choices.length)
          game = e.draw(game, ...choices[Math.floor(random() * choices.length)])
        }
      }
      assert.equal(game.phase, 'GAMEOVER')
      assert.equal(game.edges.length, 3 * n - 3 - hull)
      assert.equal(game.triangles.length, 2 * n - 2 - hull)
      assert.equal(game.scores[1] + game.scores[2], game.triangles.length)
    }
  }
})

test('拒绝交叉、穿点、重复、同点和越界连线', () => {
  const crossing = withEdges(square(), [[0,2]])
  for (const [u, v] of [[1,3],[2,0],[1,1],[-1,2],[0,1.2]]) assert.equal(e.isLegalEdge(crossing, u, v), false)
  assert.equal(e.isLegalEdge(crossing, 0, 1), true)
  const through = e.createGame(points([[0,0],[1,1],[.5,.5001],[0,1]]))
  assert.equal(e.isLegalEdge(through, 0, 1), false)
})

test('凸四边形补对角线一次得两分', () => {
  const game = withEdges(square(), [[0,1],[1,2],[2,3],[3,0]])
  const result = e.draw(e.roll(game, 1), 0, 2)
  assert.equal(result.phase, 'GAMEOVER')
  assert.equal(result.scores[1], 2)
  assert.equal(result.triangles.length, 2)
})

test('残局骰点大于、等于、小于剩余边数', () => {
  const game = withEdges(square(), [[0,1],[1,2]])
  const overshoot = e.roll(game, 4)
  assert.equal(overshoot.phase, 'OVERSHOOT')
  assert.equal(overshoot.linesLeft, 0)
  assert.equal(e.nextTurn(overshoot).currentPlayer, 2)
  const exact = e.roll(game, 3)
  assert.equal(exact.exact, true)
  const end = e.draw(e.draw(e.draw(exact, 2, 3), 0, 3), 0, 2)
  assert.equal(end.phase, 'GAMEOVER')
  const partial = e.draw(e.draw(e.roll(game, 2), 2, 3), 0, 3)
  assert.equal(partial.currentPlayer, 2)
  assert.equal(e.remaining(partial), 1)
  assert.equal(partial.phase, 'ROLL')
})

test('内部有点的三角形不计分，撤回回滚分数与步数', () => {
  const game = withEdges(e.createGame(points([[0,0],[1,0],[.2,1],[.25,.2]])), [[0,1],[1,2],[0,3],[1,3]])
  const turn = e.roll(game, 2)
  const drawn = e.draw(turn, 0, 2)
  assert.equal(drawn.scores[1], 0)
  assert.equal(e.undo(drawn, turn), turn)
  const scoring = e.roll(withEdges(square(), [[0,1],[1,2]]), 2)
  const captured = e.draw(scoring, 0, 2)
  assert.equal(captured.scores[1], 1)
  assert.equal(e.undo(captured, scoring).scores[1], 0)
  assert.equal(e.undo(e.draw(captured, 0, 3), captured).currentPlayer, 2)
})

test('两档 AI 整局只选择合法边，聪明档优先选择双得分', () => {
  for (const difficulty of ['easy', 'smart']) {
    const random = seeded(15)
    let game = e.createGame(generatePoints(20, random))
    while (game.phase !== 'GAMEOVER') {
      if (game.phase === 'ROLL') game = e.roll(game, Math.min(4, e.remaining(game)))
      const edge = chooseEdge(game, difficulty, random)
      assert.ok(e.isLegalEdge(game, ...edge))
      game = e.draw(game, ...edge)
    }
  }
  const game = e.roll(withEdges(square(), [[0,1],[1,2],[2,3],[3,0]]), 1)
  const edge = chooseEdge(game, 'smart', () => 0)
  assert.equal(e.draw(game, ...edge).scores[1], 2)
})
