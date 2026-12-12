const assert = require('node:assert/strict')
const path = require('node:path')
const { performance } = require('node:perf_hooks')
const { createCanvas } = require('@napi-rs/canvas')
const e = require('../src/core/engine')
const { generatePoints } = require('../src/core/generator')
const { position } = require('../src/ui/renderer')

const viewport = { width: 375, height: 812, top: 85, bottom: 770, dpr: 3 }
const board = { x: 28, y: 228, w: 319, h: 381 }
const epoch = Date.now()
const realDateNow = Date.now
let seed = 473
const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)

function fixture() {
  for (let round = 0; round < 20; round++) {
    let game = e.createGame(generatePoints(20, random))
    while (game.phase !== 'GAMEOVER') {
      if (game.phase === 'ROLL') game = e.roll(game, Math.min(4, e.remaining(game)))
      const legal = e.legalEdges(game)
      if (game.edges.length >= 25) {
        for (const edge of legal) {
          const next = e.draw(game, ...edge)
          if (next.triangles.length === game.triangles.length + 2) return [game, edge, next]
        }
      }
      game = e.draw(game, ...legal[Math.floor(random() * legal.length)])
    }
  }
  throw new Error('没有生成双得分场景')
}

const [game, [u, v], scored] = fixture()
const from = position(board, game.points[u])
const to = position(board, game.points[v])
const drag = { game, skin: 'paper', selected: u, targets: e.legalEdges(game)
  .filter(edge => edge.includes(u)).map(edge => edge.find(i => i !== u)), undo: true }
const effect = { triangles: scored.triangles.slice(-2), at: epoch,
  point: { x: (game.points[u].x + game.points[v].x) / 2, y: (game.points[u].y + game.points[v].y) / 2 } }
const frames = Array.from({ length: 60 }, (_, i) => {
  const t = i / 59
  return { time: epoch, view: { ...drag, pointer: { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t }, valid: true } }
})
for (let i = 0; i <= 51; i++) frames.push({ time: epoch + i * 850 / 51, view: { game: scored, skin: 'paper', effect } })

function percentile(numbers, p) {
  const sorted = [...numbers].sort((a, b) => a - b)
  return sorted[Math.ceil(sorted.length * p) - 1]
}

global.wx = { createCanvas: () => createCanvas(1, 1) }
function measure(folder, instrument) {
  const renderer = require(path.resolve(folder, 'src/ui/renderer'))
  const { dpr, width, height } = viewport
  const ctx = createCanvas(width * dpr, height * dpr).getContext('2d')
  ctx.scale(dpr, dpr)
  const onscreen = {}
  const offscreen = {}
  function track(target, ops) {
    for (const method of ['beginPath', 'moveTo', 'arc', 'fill', 'stroke', 'drawImage', 'setLineDash']) {
      const original = target[method].bind(target)
      target[method] = (...args) => {
        ops[method] = (ops[method] || 0) + 1
        original(...args)
      }
    }
    return target
  }
  global.wx.createCanvas = () => {
    const canvas = createCanvas(1, 1)
    if (instrument) track(canvas.getContext('2d'), offscreen)
    return canvas
  }
  if (instrument) track(ctx, onscreen)
  const output = frames.map(({ time, view }, i) => {
    Date.now = () => time
    const start = performance.now()
    const result = renderer.render(ctx, viewport, view)
    const elapsed = performance.now() - start
    assert.deepEqual(result.board, board)
    const snapshot = instrument && (i === 39 || i === 71 || i === 111) ? ctx.getImageData(0, 0, width * dpr, height * dpr).data : null
    return { elapsed, snapshot }
  })
  return { output, onscreen, offscreen }
}

const folders = process.argv.slice(2)
assert.equal(folders.length, 2, '用法：node scripts/benchmark-render.js <基线目录> <当前目录>')
console.log(JSON.stringify({ viewport, edges: game.edges.length, triangles: game.triangles.length, drag: [u, v], frames: frames.length }))
try {
  const samples = [[], []]
  for (let round = 0; round < (Number(process.env.RENDER_RUNS) || 6); round++) {
    for (const index of round % 2 ? [1, 0] : [0, 1]) {
      const { output } = measure(folders[index], false)
      if (round) samples[index].push(output)
    }
  }
  const checks = folders.map(folder => measure(folder, true))
  for (const [index, folder] of folders.entries()) {
    for (const [label, lo, hi] of [['drag', 0, 60], ['score', 60, frames.length]]) {
      const entries = samples[index].flatMap(batch => batch.slice(lo, hi).map(frame => frame.elapsed))
      console.log(folder, label, JSON.stringify({ p50: percentile(entries, .5), p95: percentile(entries, .95), p99: percentile(entries, .99) }))
    }
    console.log(folder, 'Canvas calls', JSON.stringify({ onscreen: checks[index].onscreen, offscreen: checks[index].offscreen }))
  }
  for (const i of [39, 71, 111]) {
    const a = checks[0].output[i].snapshot
    const b = checks[1].output[i].snapshot
    let changed = 0
    let maxDifference = 0
    for (let j = 0; j < a.length; j += 4) {
      const difference = Math.max(Math.abs(a[j] - b[j]), Math.abs(a[j + 1] - b[j + 1]),
        Math.abs(a[j + 2] - b[j + 2]), Math.abs(a[j + 3] - b[j + 3]))
      if (difference) changed++
      maxDifference = Math.max(maxDifference, difference)
    }
    console.log('pixel comparison', { frame: i, changed, maxDifference })
  }
} finally {
  Date.now = realDateNow
}
