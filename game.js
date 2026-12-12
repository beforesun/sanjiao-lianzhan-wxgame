const engine = require('./src/core/engine')
const { generatePoints } = require('./src/core/generator')
const { chooseEdge } = require('./src/core/ai')
const ui = require('./src/ui/renderer')
const { feedback, rewarded } = require('./src/ui/feedback')
const net = require('./src/net/cloudRoom')
const config = require('./src/net/config')

const canvas = wx.createCanvas()
const ctx = canvas.getContext('2d')
const cloudReady = net.init(config.cloudEnv)
let viewport
let layout
let game
let mode
let side
let subscription
let busy = false
let joining
let visible = true
let pendingFrame
let frameVersion = 0
let session = 0
let diceAnimation
let overshoot
let timer
let effect
let targets = []
let selected
let gesture
let history = []
let count = 20
let settings = false
let skinPicker = false
let difficulty = 'easy'
let exitPrompt = false
let learned = wx.getStorageSync('firstLineComplete') === true
let muted = wx.getStorageSync('muted') === true
let skin = wx.getStorageSync('skin')
if (!Object.prototype.hasOwnProperty.call(ui.skins, skin)) skin = 'paper'
let note = ''
let noteTimer
let skinBusy = false

function invalidate() {
  if (!visible || pendingFrame !== undefined) return
  const version = frameVersion
  pendingFrame = requestAnimationFrame(() => {
    if (version !== frameVersion) return
    pendingFrame = undefined
    if (visible) frame()
  })
}

function after(callback, delay) {
  return setTimeout(() => {
    callback()
    invalidate()
  }, delay)
}

function resize() {
  const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
  const capsule = wx.getMenuButtonBoundingClientRect?.()
  const width = info.windowWidth
  const height = info.windowHeight
  const dpr = info.pixelRatio || 1
  viewport = { width, height, dpr, top: Math.max(info.safeArea?.top || 0, capsule?.bottom || 0) + 10,
    bottom: Math.min(height, info.safeArea?.bottom || height) - 8 }
  canvas.width = Math.round(width * dpr)
  canvas.height = Math.round(height * dpr)
  ctx.scale(dpr, dpr)
  invalidate()
}

const isAI = () => (mode === 'easy' || mode === 'smart') && game?.currentPlayer === 2
const canPlay = phase => game?.phase === phase && game.status !== 'WAITING' &&
  !diceAnimation && !overshoot && !busy && !exitPrompt && !isAI() && (mode !== 'online' || side === game.currentPlayer)

function notify(message) {
  note = message
  clearTimeout(noteTimer)
  noteTimer = after(() => { note = '' }, 2000)
  invalidate()
}

function clearSelection() {
  selected = undefined
  targets = []
  gesture = undefined
  invalidate()
}

function reset() {
  session++
  clearTimeout(timer)
  clearTimeout(noteTimer)
  subscription?.pause()
  subscription = undefined
  game = undefined
  mode = undefined
  exitPrompt = false
  busy = false
  joining = undefined
  diceAnimation = undefined
  overshoot = undefined
  effect = undefined
  note = ''
  history = []
  clearSelection()
}

function start(localMode) {
  reset()
  mode = localMode
  settings = false
  skinPicker = false
  game = engine.createGame(generatePoints(count))
}

function update(next) {
  const prev = game
  game = next
  clearSelection()
  if (!prev || prev.edges.length + 1 !== next.edges.length) return
  const triangles = next.triangles.slice(prev.triangles.length)
  const edge = next.edges[next.edges.length - 1]
  const a = next.points[edge.u]
  const b = next.points[edge.v]
  if (triangles.length) effect = { triangles, edge, point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, at: Date.now() }
  if (!learned && (mode === 'online' ? edge.owner === side : prev.currentPlayer === 1 || mode === 'local')) {
    learned = true
    wx.setStorageSync?.('firstLineComplete', true)
  }
  if (visible) feedback(triangles.length > 1 ? 'double' : triangles.length ? 'capture' : 'line', muted,
    triangles.length ? 'medium' : 'light')
}

function synchronize(next) {
  if (!game || next?._id !== game._id || !Number.isSafeInteger(next?.version) || next.version <= game.version) return
  const wasRoll = next.lastRoll?.turnNumber !== game.lastRoll?.turnNumber &&
    next.version === game.version + 1 && game.phase === 'ROLL' && next.edges.length === game.edges.length
  // The board is immutable throughout a room; reuse its geometry after JSON snapshots.
  update({ ...next, points: game.points })
  if (wasRoll && next.lastRoll?.overshoot) {
    overshoot = next.lastRoll
    clearTimeout(timer)
    timer = after(() => { overshoot = undefined }, 900)
  }
}

async function roomRequest(name, args, apply) {
  const current = session
  busy = true
  invalidate()
  try {
    const response = await net.call(name, args)
    if (current === session) apply(response)
  } catch (error) {
    if (current === session) {
      notify(error.message)
      if (visible) subscription?.reconnect()
    }
  } finally {
    if (current === session) {
      busy = false
      joining = undefined
      if (name === 'rollDice') diceAnimation = undefined
      invalidate()
    }
  }
}

function enterOnline(roomId) {
  if (!cloudReady) return notify('好友约战暂未配置云环境')
  if (roomId && roomId === joining) return
  reset()
  joining = roomId
  mode = 'online'
  const [name, args] = roomId ? ['joinRoom', { roomId }] : ['createRoom', { dotCount: count }]
  return roomRequest(name, args, ({ room, side: playerSide }) => {
    subscription = net.subscribe(room._id, synchronize, connected => {
      if (!connected) notify('连接中断，正在重连')
    })
    game = room
    side = playerSide
    if (visible) subscription.resume()
  })
}

function submit(name, args) {
  return roomRequest(name, { ...args, roomId: game._id, expectedVersion: game.version },
    response => synchronize(response.room))
}

function scheduleAI() {
  if (!isAI() || game.phase === 'GAMEOVER') return
  timer = after(() => {
    if (game.phase === 'ROLL') return animateRoll()
    const edge = chooseEdge(game, mode)
    if (edge) {
      update(engine.draw(game, ...edge))
      scheduleAI()
    }
  }, 450)
}

function animateRoll() {
  if (visible) feedback('roll', muted)
  diceAnimation = 1 + Math.floor(Math.random() * 6)
  const started = Date.now()
  const version = game.version
  timer = after(function tick() {
    if (Date.now() - started < 385) {
      diceAnimation = 1 + Math.floor(Math.random() * 6)
      timer = after(tick, 70)
      return
    }
    if (mode === 'online') {
      if (game.version !== version) {
        diceAnimation = undefined
        return
      }
      submit('rollDice')
      return
    }
    diceAnimation = undefined
    game = engine.roll(game, 1 + Math.floor(Math.random() * 6))
    if (game.phase === 'OVERSHOOT') {
      overshoot = { side: game.currentPlayer, value: game.diceValue }
      timer = after(() => {
        game = engine.nextTurn(game)
        overshoot = undefined
        scheduleAI()
      }, 900)
    } else {
      scheduleAI()
    }
  }, 70)
}

function commit(u, v) {
  clearSelection()
  if (!canPlay('DRAW')) return
  if (!engine.isLegalEdge(game, u, v)) {
    feedback('invalid', muted)
    if (game.edges.some(edge => (edge.u === u && edge.v === v) || (edge.u === v && edge.v === u))) {
      return notify('这条边已经连过')
    }
    return notify('连线不能交叉或穿过其他点')
  }
  if (mode === 'online') return submit('submitEdge', { u, v })
  const previous = game
  update(engine.draw(game, u, v))
  if (game.turnNumber === previous.turnNumber && game.phase === 'DRAW') history.push(previous)
  else history = []
  scheduleAI()
}

function rules() {
  wx.showModal({
    title: '玩法规则',
    content: '双方轮流掷骰，按点数连线。点两点或拖动即可，连线不能交叉或穿过其他点。围出一个内部和边上都没有其他点的三角形，得 1 分。一笔围成两个，得 2 分。\n剩余 6 条或更少时，掷得比剩余线数大就轮空。连完全部线后，得分高的一方获胜。',
    showCancel: false, confirmText: '知道了'
  })
}

function cycleSkin(step) {
  const names = Object.keys(ui.skins)
  chooseSkin(names[(names.indexOf(skin) + step + names.length) % names.length])
}

function chooseSkin(next) {
  if (skinBusy || next === skin || !Object.prototype.hasOwnProperty.call(ui.skins, next)) return
  function apply() {
    skin = next
    wx.setStorageSync('skin', skin)
    invalidate()
  }
  if (next === 'paper' || !config.rewardedAdUnitId || wx.getStorageSync('skin:' + next)) return apply()
  skinBusy = true
  wx.showModal({
    title: '解锁' + ui.skins[next].name + '棋盘',
    content: '完整观看一段激励视频即可解锁这款棋盘。',
    confirmText: '观看',
    async success({ confirm }) {
      if (!confirm) return
      try {
        if (await rewarded(config.rewardedAdUnitId)) {
          wx.setStorageSync('skin:' + next, true)
          apply()
        } else notify('未完成观看或广告暂不可用')
      } catch (_) {
        notify('广告暂不可用')
      } finally { skinBusy = false }
    },
    complete(result) {
      if (!result.confirm) skinBusy = false
    }
  })
}

function leave() {
  if (!game || game.phase === 'GAMEOVER' || (!game.edges.length && mode !== 'online')) return reset()
  if (exitPrompt) return
  exitPrompt = true
  const current = session
  wx.showModal({
    title: '返回大厅？',
    content: mode === 'online' ? '你可以通过房间邀请重新加入。' : '结束对局会清除本局进度。',
    confirmText: mode === 'online' ? '离开房间' : '结束对局',
    cancelText: '继续对局',
    success({ confirm }) {
      if (confirm && current === session) reset()
    },
    complete() {
      if (current !== session) return
      exitPrompt = false
      invalidate()
    }
  })
}

const actions = {
  fewer() { count = Math.max(6, count - 1) },
  more() { count = Math.min(20, count + 1) },
  start: () => start(difficulty),
  settings() { settings = !settings },
  skinPicker() { skinPicker = !skinPicker },
  easy() { difficulty = 'easy' },
  smart() { difficulty = 'smart' },
  local: () => start('local'),
  online: () => enterOnline(),
  replay: () => start(mode),
  back: leave,
  rules,
  previousSkin: () => cycleSkin(-1),
  skin: () => cycleSkin(1),
  sound() {
    muted = !muted
    wx.setStorageSync('muted', muted)
  },
  roll() { if (canPlay('ROLL')) animateRoll() },
  undo() {
    if (!canPlay('DRAW') || mode === 'online' || !history.length) return
    game = engine.undo(game, history.pop())
    effect = undefined
    clearSelection()
  },
  invite() { if (game?._id) net.invitation(game._id) },
  poster() {
    try { ui.poster(game, ui.skins[skin], mode) } catch (error) { notify(error.message) }
  }
}

function frame() {
  const last = gesture?.pointer
  const hover = last && nearest(last, true)
  layout = ui.render(ctx, viewport, {
    game, mode, count, muted, skin, note, effect, selected, targets, pointer: last,
    hover: targets.includes(hover) ? hover : undefined, guiding: !learned && mode !== 'online',
    settings, skinPicker, difficulty, cloudReady, pressed: gesture?.button?.id, rolling: diceAnimation, overshoot, ai: isAI(),
    canRoll: canPlay('ROLL'), undo: canPlay('DRAW') && mode !== 'online' && history.length > 0,
    online: mode === 'online', busy
  })
  if (effect && Date.now() - effect.at < 850) invalidate()
}

function touch(t) {
  return { x: t.clientX ?? t.pageX, y: t.clientY ?? t.pageY }
}

function nearest(t, snap = false) {
  if (!game || !layout?.board) return undefined
  let closest
  let distance = 15 ** 2
  let legalTarget
  let legalDistance = 18 ** 2
  const { x, y, w, h } = layout.board
  game.points.forEach((p, i) => {
    const d = (x + p.x * w - t.x) ** 2 + (y + p.y * h - t.y) ** 2
    if (d < distance) {
      closest = i
      distance = d
    }
    if (snap && d < legalDistance && targets.includes(i)) {
      legalTarget = i
      legalDistance = d
    }
  })
  // Preserve a deliberate point hit. Prefer a legal point only in the gap between targets.
  if (legalTarget !== undefined && (closest === undefined ||
      (distance > 6 ** 2 && Math.sqrt(legalDistance) <= Math.sqrt(distance) + 4))) return legalTarget
  return closest
}

function select(index) {
  selected = index
  targets = []
  for (const [u, v] of engine.legalEdges(game)) {
    if (u === index) targets.push(v)
    if (v === index) targets.push(u)
  }
  invalidate()
}

wx.onTouchStart(event => {
  if (gesture || event.touches?.length > 1 || !event.changedTouches.length) return
  const t = event.changedTouches[0]
  const at = touch(t)
  const button = layout?.hit.find(h => at.x >= h.x && at.x <= h.x + h.w && at.y >= h.y && at.y <= h.y + h.h)
  if (button) {
    gesture = { id: t.identifier, button }
    invalidate()
    return
  }
  if (!canPlay('DRAW')) return
  const point = nearest(at)
  gesture = { id: t.identifier, point, previous: selected, origin: at }
  if (point !== undefined && selected === undefined) select(point)
})

wx.onTouchMove(event => {
  const t = event.changedTouches.find(t => t.identifier === gesture?.id)
  if (t && gesture?.point !== undefined && !gesture.button) {
    const at = touch(t)
    if (!gesture.pointer && Math.hypot(at.x - gesture.origin.x, at.y - gesture.origin.y) < 6) return
    if (selected !== gesture.point) select(gesture.point)
    gesture.pointer = at
    invalidate()
  }
})

wx.onTouchEnd(event => {
  if (!gesture) return
  const t = event.changedTouches.find(t => t.identifier === gesture.id)
  if (!t) return
  const { point, pointer, previous, button } = gesture
  gesture = undefined
  invalidate()
  const at = touch(t)
  if (button) {
    if (at.x >= button.x && at.x <= button.x + button.w && at.y >= button.y && at.y <= button.y + button.h) {
      if (button.id.startsWith('skin:')) chooseSkin(button.id.slice(5))
      else actions[button.id]()
    }
    return
  }
  if (!canPlay('DRAW')) return
  const end = nearest(at, Boolean(pointer))
  if (pointer && point !== undefined && end !== undefined && point !== end) return commit(point, end)
  if (pointer) return clearSelection()
  if (previous !== undefined && end !== undefined && previous !== end) return commit(previous, end)
  if (end === undefined || previous === end) return clearSelection()
  select(end)
})

wx.onTouchCancel(clearSelection)
wx.onWindowResize?.(resize)
wx.showShareMenu?.({ menus: ['shareAppMessage'] })
wx.onShareAppMessage?.(() => ({
  title: '三角连战 · 掷骰抢地盘', query: game?._id ? 'roomId=' + encodeURIComponent(game._id) : ''
}))
wx.onHide?.(() => {
  visible = false
  frameVersion++
  pendingFrame = undefined
  subscription?.pause()
  clearSelection()
})
wx.onShow(options => {
  visible = true
  invalidate()
  const roomId = options?.query?.roomId
  if (roomId && game?._id !== roomId) enterOnline(roomId)
  else subscription?.resume()
})

resize()
const launchRoom = wx.getLaunchOptionsSync?.().query?.roomId
if (launchRoom && !busy) enterOnline(launchRoom)
