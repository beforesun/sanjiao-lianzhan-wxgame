const { test } = require('node:test')
const assert = require('node:assert/strict')
const engine = require('../src/core/engine')
const ui = require('../src/ui/renderer')

test('静止及后台不重绘，前台恢复后同屏与两档人机可以走完整局', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] })
  const handlers = {}
  const queue = []
  let view
  let layout
  let draws = 0
  let shared
  const render = ui.render
  t.mock.method(ui, 'render', (...args) => {
    view = args[2]
    draws++
    return (layout = render(...args))
  })
  const ctx = new Proxy({}, { get: (object, key) => object[key] ?? (() => {}) })
  global.wx = {
    createCanvas: () => ({ getContext: () => ctx, toTempFilePathSync: () => 'result.png' }),
    getStorageSync() {},
    getWindowInfo: () => ({ windowWidth: 375, windowHeight: 812, pixelRatio: 2, safeArea: { top: 44, bottom: 778 } }),
    getMenuButtonBoundingClientRect: () => ({ bottom: 75 }),
    shareAppMessage: options => { shared = options }
  }
  for (const name of ['TouchStart', 'TouchMove', 'TouchEnd', 'TouchCancel', 'Show', 'Hide']) {
    wx['on' + name] = handler => { handlers[name] = handler }
  }
  global.requestAnimationFrame = f => queue.push(f)
  require('../game')
  function flush() {
    for (const f of queue.splice(0)) f()
  }
  function advance(milliseconds) {
    for (let tick = 0; tick < milliseconds; tick += 10) {
      t.mock.timers.tick(10)
      flush()
    }
  }
  const event = p => ({
    changedTouches: [{ clientX: p.x, clientY: p.y, identifier: 1 }],
    touches: [p]
  })
  function tap(p) {
    handlers.TouchStart(event(p))
    handlers.TouchMove(event({ x: p.x + 1, y: p.y }))
    handlers.TouchEnd(event(p))
    flush()
  }
  function press(id) {
    const { x, y, w, h } = layout.hit.find(h => h.id === id)
    tap({ x: x + w / 2, y: y + h / 2 })
  }
  flush()
  advance(2000)
  assert.equal(draws, 1)
  handlers.Hide()
  advance(1000)
  assert.equal(draws, 1)
  handlers.Show()
  flush()
  assert.equal(draws, 2)
  const random = Math.random
  try {
    for (const mode of ['local', 'easy', 'smart']) {
      Math.random = random
      press(mode)
      let testedUndo = false
      let rollCount = 0
      for (let i = 0; i < 350 && view.game.phase !== 'GAMEOVER'; i++) {
        if (view.canRoll) {
          Math.random = rollCount++ === 0 ? () => .5 : () => 0
          press('roll')
          advance(520)
        } else if (view.ai || view.overshoot) advance(550)
        else {
          const [u, v] = engine.legalEdges(view.game)[0]
          const a = ui.position(layout.board, view.game.points[u])
          const b = ui.position(layout.board, view.game.points[v])
          const before = view.game.edges.length
          if (i % 2) {
            tap(a)
            tap(b)
          } else {
            handlers.TouchStart(event(a))
            handlers.TouchMove(event(b))
            handlers.TouchEnd(event(b))
            flush()
          }
          assert.equal(view.game.edges.length, before + 1)
          if (!testedUndo && view.undo) {
            press('undo')
            assert.equal(view.game.edges.length, before)
            testedUndo = true
          }
        }
      }
      assert.ok(testedUndo)
      assert.equal(view.game.phase, 'GAMEOVER')
      assert.equal(view.game.triangles.length, view.game.maxTriangles)
      press('poster')
      assert.equal(shared.imageUrl, 'result.png')
      press('back')
    }
  } finally {
    Math.random = random
    delete global.wx
    delete global.requestAnimationFrame
  }
})
