const { test } = require('node:test')
const assert = require('node:assert/strict')
const engine = require('../src/core/engine')
const ui = require('../src/ui/renderer')

test('静止及后台不重绘，前台恢复后同屏与两档人机可以走完整局', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] })
  const handlers = {}
  const queue = []
  const storage = new Map()
  let view
  let layout
  let draws = 0
  let shared
  let modal
  const standard = { windowWidth: 375, windowHeight: 812, pixelRatio: 2, safeArea: { top: 44, bottom: 778 } }
  const compact = { windowWidth: 320, windowHeight: 568, pixelRatio: 2, safeArea: { top: 20, bottom: 558 } }
  let windowInfo = standard
  const render = ui.render
  t.mock.method(ui, 'render', (...args) => {
    view = args[2]
    draws++
    return (layout = render(...args))
  })
  const ctx = new Proxy({}, { get: (object, key) => object[key] ?? (() => {}) })
  global.wx = {
    createCanvas: () => ({ getContext: () => ctx, toTempFilePathSync: () => 'result.png' }),
    getStorageSync: key => storage.get(key),
    setStorageSync: (key, value) => storage.set(key, value),
    getWindowInfo: () => windowInfo,
    getMenuButtonBoundingClientRect: () => ({ bottom: windowInfo === compact ? 56 : 75 }),
    shareAppMessage: options => { shared = options },
    showModal: options => { modal = options }
  }
  for (const name of ['TouchStart', 'TouchMove', 'TouchEnd', 'TouchCancel', 'Show', 'Hide', 'WindowResize']) {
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
      windowInfo = mode === 'local' ? compact : standard
      handlers.WindowResize()
      flush()
      assert.ok(!layout.hit.some(hit => hit.id === 'online'))
      assert.ok(layout.hit.every(hit => hit.h >= 44 && hit.y + hit.h <= windowInfo.safeArea.bottom))
      if (mode === 'local') {
        press('settings')
        assert.equal(Object.keys(ui.skins).length, 18)
        for (const id of [...Object.keys(ui.skins).slice(1), 'paper']) {
          press('skin')
          assert.equal(view.skin, id)
        }
        press('previousSkin')
        assert.equal(view.skin, 'linear-graphite-dark')
        press('skinPicker')
        const tiles = layout.hit.filter(hit => hit.id.startsWith('skin:'))
        assert.equal(tiles.length, 18)
        assert.ok(tiles.every(hit => hit.w >= 44 && hit.h >= 44 && hit.y + hit.h <= windowInfo.safeArea.bottom))
        press('skin:dunhuang-mineral')
        assert.equal(storage.get('skin'), 'dunhuang-mineral')
        press('skinPicker')
        press('settings')
        press('local')
        assert.equal(view.skin, 'dunhuang-mineral')
      } else {
        press('settings')
        press(mode)
        press('settings')
        press('start')
      }
      assert.equal(view.mode, mode)
      if (mode === 'local') assert.ok(layout.board.h > 230)
      let testedUndo = false
      let testedExit = false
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
            flush()
            assert.equal(view.hover, v)
            handlers.TouchEnd(event(b))
            flush()
          }
          assert.equal(view.game.edges.length, before + 1)
          assert.equal(view.guiding, false)
          if (!testedExit) {
            const current = view.game
            press('back')
            assert.equal(modal.cancelText, '继续对局')
            modal.success({ confirm: false })
            modal.complete()
            flush()
            assert.equal(view.game, current)
            testedExit = true
          }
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

test('网格离屏复用，换皮肤重绘，分数 DPR 和绘制失败时走原路径', () => {
  let creates = 0
  let cachedArcs = 0
  let screenArcs = 0
  let copies = 0
  let fail = false
  const empty = () => {}
  const context = (methods = {}) => new Proxy(methods, {
    get: (object, key) => object[key] ?? empty
  })
  global.wx = {
    createCanvas() {
      creates++
      return { getContext: () => context({ arc() { cachedArcs++ } }) }
    }
  }
  const screen = context({
    drawImage() {
      if (fail) throw new Error('离屏画布不受支持')
      copies++
    },
    arc() { screenArcs++ }
  })
  const game = engine.createGame(Array.from({ length: 20 }, (_, i) => {
    const angle = i * 2 * Math.PI / 20
    return { x: .5 + .4 * Math.cos(angle), y: .5 + .4 * Math.sin(angle) }
  }))
  function render(skin, dpr) {
    screenArcs = 0
    ui.render(screen, { width: 375, height: 812, top: 85, bottom: 770, dpr }, { game, skin })
    return screenArcs
  }
  try {
    const normalDots = render('paper', 3)
    assert.equal(cachedArcs, 25)
    assert.equal(copies, 29)
    assert.equal(render('paper', 3), normalDots)
    assert.equal(cachedArcs, 25)
    const enamelDots = render('wash', 3)
    assert.equal(enamelDots, normalDots + game.points.length)
    assert.equal(cachedArcs, 50)
    assert.equal(creates, 1)
    assert.equal(render('wash', 2.625), enamelDots + 725)
    fail = true
    assert.equal(render('wash', 3), enamelDots + 725)
    assert.equal(render('wash', 3), enamelDots + 725)
    assert.equal(creates, 1)
  } finally {
    delete global.wx
  }
})
