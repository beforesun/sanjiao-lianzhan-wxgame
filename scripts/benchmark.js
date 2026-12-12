const path = require('node:path')
const { performance } = require('node:perf_hooks')
const candidates = process.argv.slice(2).map(folder => path.resolve(folder))
if (candidates.length < 2) {
  throw new Error('用法：node scripts/benchmark.js <基线目录> <当前目录>')
}
function rng(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
}
const gen = root => require(path.join(root, 'src/core/generator')).generatePoints
const boards = Array.from({ length: 24 }, (_, i) => gen(candidates[0])(20, rng(i + 1)))
for (const root of candidates) {
  const e = require(path.join(root, 'src/core/engine'))
  const ai = require(path.join(root, 'src/core/ai'))
  const generate = gen(root)
  function time(label, work) {
    work()
    const times = Array.from({ length: 5 }, () => {
      const start = performance.now()
      work()
      return performance.now() - start
    }).sort((a, b) => a - b)
    console.log(root, label, times[2].toFixed(2), 'ms')
  }
  time('generate 150 boards (20 dots)', () => {
    for (let i = 0; i < 150; i++) generate(20, rng(501 + i))
  })
  time('24 complete smart-v-smart games (same boards/dice)', () => {
    for (const points of boards) {
      let game = e.createGame(points.map(p => ({ ...p })))
      while (game.phase !== 'GAMEOVER') {
        if (game.phase === 'ROLL') game = e.roll(game, Math.min(4, e.remaining(game)))
        game = e.draw(game, ...ai.chooseEdge(game, 'smart', () => 0))
      }
    }
  })
}
