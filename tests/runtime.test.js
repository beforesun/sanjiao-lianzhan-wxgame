const { test } = require('node:test')
const assert = require('node:assert/strict')
const engine = require('../src/core/engine')
const ui = require('../src/ui/renderer')
const skinProgress = require('../src/ui/skinProgress')

test('静止及后台不重绘，前台恢复后同屏与两档人机可以走完整局', t => {
  t.mock.timers.enable({ apis: ['Date', 'setTimeout'] })
  const handlers = {}
  const queue = []
  const storage = new Map([['skin', 'wash'], ['skinProgress', { completed: 4 }]])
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
  assert.equal(view.skin, 'wash')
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
    for (const [index, mode] of ['local', 'easy', 'smart'].entries()) {
      Math.random = random
      windowInfo = mode === 'local' ? compact : standard
      handlers.WindowResize()
      flush()
      assert.ok(!layout.hit.some(hit => hit.id === 'online'))
      assert.ok(layout.hit.every(hit => hit.h >= 44 && hit.y + hit.h <= windowInfo.safeArea.bottom))
      const lobbyBoard = layout.board
      press('settings')
      assert.deepEqual(layout.board, lobbyBoard)
      assert.ok(layout.hit.every(hit => hit.h >= 44 && hit.y + hit.h <= windowInfo.safeArea.bottom))
      if (mode === 'local') {
        assert.deepEqual(layout.hit.map(hit => hit.id), ['easy', 'smart', 'fewer', 'skinCollection', 'settings'])
        press('skinCollection')
        assert.deepEqual(view.unlockedSkins, ['paper', 'neon', 'chalk', 'wash'])
        press('skin:neon')
        assert.equal(view.skin, 'neon')
        assert.equal(storage.get('skinProgress').skin, 'neon')
        press('skin:wash')
        press('skinCollection')
        press('settings')
        press('local')
      } else {
        press(mode)
        press('settings')
        press('start')
      }
      assert.equal(view.mode, mode)
      assert.equal(view.skin, mode === 'local' ? 'wash' : 'adobe-brutalism')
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
      assert.equal(storage.get('skinProgress').completed, 5 + index)
      if (mode === 'local') {
        assert.equal(view.skinOffer, 'adobe-brutalism')
        assert.ok(layout.hit.every(hit => hit.y + hit.h <= windowInfo.safeArea.bottom))
        handlers.Hide()
        handlers.Show()
        flush()
        assert.equal(storage.get('skinProgress').completed, 5)
        press('useSkin')
        assert.equal(view.skin, 'wash')
        assert.deepEqual(storage.get('skinProgress'), { completed: 5, skin: 'adobe-brutalism', pending: null })
        assert.ok(!layout.hit.some(hit => hit.id === 'skinCollection'))
      }
      press('poster')
      assert.equal(shared.imageUrl, 'result.png')
      if (mode === 'local') {
        press('replay')
        assert.equal(view.skin, 'adobe-brutalism')
      }
      press('back')
      assert.equal(storage.get('skinProgress').completed, 5 + index)
      if (mode === 'local') {
        press('settings')
        press('skinCollection')
        assert.deepEqual(view.unlockedSkins, ['paper', 'neon', 'chalk', 'wash', 'adobe-brutalism'])
        press('skinCollection')
        press('settings')
      }
    }
    delete require.cache[require.resolve('../game')]
    require('../game')
    flush()
    assert.equal(view.skin, 'adobe-brutalism')
  } finally {
    Math.random = random
    delete global.wx
    delete global.requestAnimationFrame
  }
})

test('首页预览的连线、领地和归属标记跟随皮肤', () => {
  const viewport = { width: 375, height: 812, top: 85, bottom: 770, dpr: 2 }
  for (const [id, skin] of Object.entries(ui.skins)) {
    const strokes = []
    const territories = []
    const markers = []
    const ctx = new Proxy({
      stroke() { strokes.push(this.strokeStyle) },
      fill() { if (this.globalAlpha === skin.land) territories.push(this.fillStyle) },
      fillText(text) { if (text === '★' || text === '◆') markers.push(this.fillStyle) }
    }, { get: (object, key) => object[key] ?? (() => {}) })
    ui.render(ctx, viewport, { skin: id, count: 20 })
    assert.equal(strokes.length, 23, id)
    assert.deepEqual(new Set(strokes), new Set(Object.values(skin.lines)), id)
    assert.equal(territories.length, 8, id)
    assert.deepEqual(new Set(territories), new Set(Object.values(skin.lines)), id)
    assert.deepEqual(new Set(markers), new Set(Object.values(skin.teamText)), id)
  }
})

test('每完成五局解锁一套，保留当前皮肤时进度继续累计', () => {
  let progress = skinProgress.restore(undefined, 'toString')
  assert.deepEqual(progress, { completed: 0, skin: 'paper', pending: null })
  assert.deepEqual(skinProgress.available(progress), ['paper', 'neon', 'chalk', 'wash'])
  const order = Object.keys(ui.skins).slice(4)
  assert.equal(order.length, 14)
  for (let played = 1; played <= 71; played++) {
    progress = skinProgress.finish(progress)
    const unlocked = played % 5 === 0 ? order[played / 5 - 1] : undefined
    assert.equal(progress.completed, played)
    assert.equal(progress.pending, unlocked ?? null)
    if (!unlocked) continue
    assert.deepEqual(skinProgress.restore(JSON.parse(JSON.stringify(progress))), progress)
    progress = skinProgress.answer(progress, false)
    assert.deepEqual(progress, { completed: played, skin: 'paper', pending: null })
    assert.ok(skinProgress.available(progress).includes(unlocked))
  }
  assert.equal(skinProgress.available(progress).length, 18)
  const viewport = { width: 320, height: 568, top: 66, bottom: 550, dpr: 2 }
  const ctx = new Proxy({}, { get: (object, key) => object[key] ?? (() => {}) })
  const { hit } = ui.render(ctx, viewport, {
    skin: progress.skin, unlockedSkins: skinProgress.available(progress)
  })
  assert.equal(hit.length, 19)
  assert.ok(hit.every(button => button.h >= 44 && button.y + button.h <= viewport.bottom))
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
