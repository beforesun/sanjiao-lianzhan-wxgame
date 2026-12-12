const { incenter } = require('../core/geometry')
const { remaining } = require('../core/engine')

const skins = require('./skins')
const modeNames = { easy: '休闲人机', smart: '聪明人机', local: '同屏双人', online: '好友约战' }

// A mid-game position with captured territory on both sides of an open move.
const lobbyGame = {
  points: [
    [0.06, 0.39], [0.20, 0.15], [0.43, 0.17], [0.65, 0.12], [0.89, 0.23],
    [0.93, 0.58], [0.79, 0.85], [0.53, 0.85], [0.32, 0.88], [0.10, 0.75],
    [0.30, 0.47], [0.55, 0.44], [0.75, 0.43]
  ].map(([x, y]) => ({ x, y })),
  edges: [
    [[0, 1], [1, 10], [0, 10]],
    [[2, 3], [3, 11], [2, 11]],
    [[0, 9], [9, 10], [8, 9], [8, 10]],
    [[3, 4], [4, 12], [3, 12], [11, 12]],
    [[1, 2], [2, 10], [10, 11], [7, 8], [7, 11]],
    [[6, 12], [5, 6], [6, 7]]
  ].flatMap((turn, index) => turn.map(([u, v]) => ({ u, v, owner: index % 2 + 1 }))),
  triangles: [
    [0, 1, 10, 1], [2, 3, 11, 2], [0, 9, 10, 1], [8, 9, 10, 1],
    [3, 4, 12, 2], [3, 11, 12, 2], [1, 2, 10, 1], [2, 10, 11, 1]
  ].map(([a, b, c, owner]) => ({ a, b, c, owner })),
  currentPlayer: 1
}
const lobbyMove = { selected: 12, hover: 5, targets: [5] }

function rect(ctx, x, y, w, h, color, radius = 0) {
  ctx.fillStyle = color
  if (!radius) return ctx.fillRect(x, y, w, h)
  const r = Math.min(radius, w / 2, h / 2)
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.fill()
}

function label(ctx, value, x, y, size, color, align = 'left', heavy = false) {
  ctx.font = (heavy ? 'bold ' : '') + size + 'px sans-serif'
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ctx.fillText(String(value), x, y)
}

function dot(ctx, x, y, r, color) {
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fillStyle = color
  ctx.fill()
}

function grid(ctx, x, y, w, h, step, radius, skin) {
  ctx.beginPath()
  for (let dx = step / 2; dx < w; dx += step) {
    for (let dy = step / 2; dy < h; dy += step) {
      const px = x + dx
      const py = y + dy
      if (skin.motif === 'mesh' || skin.motif === 'cut') {
        const length = skin.motif === 'mesh' ? step * 0.42 : radius * 1.55
        const stroke = radius * 0.35
        ctx.rect(px - length, py - stroke, length * 2, stroke * 2)
        ctx.rect(px - stroke, py - length, stroke * 2, length * 2)
      } else if (skin.motif === 'dash' || skin.motif === 'perforated') {
        const length = radius * (skin.motif === 'perforated' ? 3.1 : 1.8)
        ctx.rect(px - length, py - radius * 0.46, length * 2, radius * 0.92)
      } else if (skin.motif === 'slash') {
        const span = radius * 2.3
        ctx.moveTo(px - span, py + span)
        ctx.lineTo(px + span, py - span)
        ctx.lineTo(px + span + radius, py - span)
        ctx.lineTo(px - span + radius, py + span)
        ctx.closePath()
      } else {
        const r = skin.motif === 'pin' ? radius * 0.7 : skin.motif === 'punch' ? radius * 1.55 : radius
        ctx.moveTo(px + r, py)
        ctx.arc(px, py, r, 0, Math.PI * 2)
      }
    }
  }
  ctx.fillStyle = skin.grid
  ctx.fill()
}

const gridRows = new WeakMap()
const gridStep = 13

function drawGridRow(ctx, board, skin, dpr) {
  const rowHeight = gridStep * dpr
  if (!Number.isInteger(rowHeight) || rowHeight <= 0 || typeof wx === 'undefined' ||
      typeof wx.createCanvas !== 'function' || typeof ctx.drawImage !== 'function') return false

  // Align the cached row to device pixels. Non-integral row heights use the vector path.
  const left = Math.floor(board.x * dpr)
  const top = Math.floor(board.y * dpr)
  const offsetX = board.x * dpr - left
  const offsetY = board.y * dpr - top
  let row = gridRows.get(ctx)
  if (row === false) return false
  try {
    if (!row || row.width !== board.w || row.skin !== skin || row.dpr !== dpr ||
        row.offsetX !== offsetX || row.offsetY !== offsetY) {
      const canvas = row?.canvas || wx.createCanvas()
      canvas.width = Math.ceil(offsetX + (board.w + 1) * dpr)
      canvas.height = rowHeight
      const rowContext = canvas.getContext('2d')
      rowContext.clearRect(0, 0, canvas.width, canvas.height)
      // Generate this row directly in physical coordinates to avoid resampling its edges.
      grid(rowContext, offsetX, offsetY, board.w * dpr, rowHeight, rowHeight, 0.8 * dpr, skin)
      row = { canvas, width: board.w, skin, dpr, offsetX, offsetY }
      gridRows.set(ctx, row)
    }
    for (let dy = gridStep / 2; dy < board.h; dy += gridStep) {
      ctx.drawImage(row.canvas, left / dpr, top / dpr + dy - gridStep / 2, row.canvas.width / dpr, gridStep)
    }
    return true
  } catch (_) {
    gridRows.set(ctx, false)
    return false
  }
}

function line(ctx, a, b, color, width, dash) {
  ctx.beginPath()
  if (dash) ctx.setLineDash(dash)
  ctx.moveTo(a.x, a.y)
  ctx.lineTo(b.x, b.y)
  ctx.strokeStyle = color
  ctx.lineWidth = width
  ctx.stroke()
  if (dash) ctx.setLineDash([])
}

function position(board, p) {
  return { x: board.x + p.x * board.w, y: board.y + p.y * board.h }
}

function diamond(ctx, x, y, radius, color) {
  ctx.beginPath()
  ctx.moveTo(x, y - radius)
  ctx.lineTo(x + radius, y)
  ctx.lineTo(x, y + radius)
  ctx.lineTo(x - radius, y)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
}

function marker(ctx, x, y, skin, radius = 5) {
  if (skin.motif === 'cut') {
    diamond(ctx, x, y, radius * 1.1, skin.point)
    dot(ctx, x, y, 1.25, skin.glint)
  } else {
    dot(ctx, x, y, radius, skin.point)
    if (skin.motif === 'pin') dot(ctx, x, y, radius * 0.43, skin.glint)
    if (skin.motif === 'dash') dot(ctx, x, y, radius * 0.45, skin.glint)
  }
}

const boardLayouts = new WeakMap()

function layoutBoard(points, board) {
  let layout = boardLayouts.get(points)
  if (!layout || ['x', 'y', 'w', 'h'].some(key => layout.board[key] !== board[key])) {
    layout = { board, points: points.map(point => position(board, point)), centers: new WeakMap() }
    boardLayouts.set(points, layout)
  }
  return layout
}

function drawBoard(ctx, game, board, skin, interaction = {}, dpr) {
  const { x, y, w, h } = board
  const { lines, teamText } = skin
  const radius = skin.radius ?? 13
  rect(ctx, x - 9, y - 9, w + 18, h + 18, skin.rim, radius)
  rect(ctx, x - 6, y - 6, w + 12, h + 12, skin.paper, Math.max(0, radius - 3))
  if (!drawGridRow(ctx, board, skin, dpr)) grid(ctx, x, y, w, h, gridStep, 0.8, skin)
  const { points, centers } = layoutBoard(game.points, board)
  const effect = interaction.effect
  const elapsed = effect ? Math.max(0, Date.now() - effect.at) : Infinity
  for (const triangle of game.triangles) {
    const { a, b, c, owner } = triangle
    ctx.beginPath()
    ctx.moveTo(points[a].x, points[a].y)
    ctx.lineTo(points[b].x, points[b].y)
    ctx.lineTo(points[c].x, points[c].y)
    ctx.closePath()
    ctx.fillStyle = lines[owner]
    const animated = elapsed < 520 && effect.triangles.includes(triangle)
    const progress = animated ? Math.min(1, Math.max(0, elapsed - 90) / 420) : 1
    const emphasis = animated ? Math.min(1, elapsed / 90) * (1 - progress) : 0
    ctx.globalAlpha = skin.land + 0.32 * emphasis
    ctx.fill()
    ctx.globalAlpha = 1
    let center = centers.get(triangle)
    if (!center) {
      center = incenter(points[a], points[b], points[c])
      centers.set(triangle, center)
    }
    const size = Math.min(19, center.r * 1.45) * (0.5 + progress * 0.5)
    if (size >= 4) label(ctx, owner === 1 ? '★' : '◆', center.x, center.y, size, teamText[owner], 'center', true)
  }
  for (const { u, v, owner } of game.edges) line(ctx, points[u], points[v], lines[owner], 2.3)
  if (effect?.edge && elapsed < 430) {
    const { u, v, owner } = effect.edge
    ctx.globalAlpha = 0.55 * (1 - elapsed / 430)
    line(ctx, points[u], points[v], lines[owner], 6)
    ctx.globalAlpha = 1
  }
  if (Number.isInteger(interaction.selected)) {
    const start = points[interaction.selected]
    const end = points[interaction.hover]
    const color = lines[game.currentPlayer]
    if (end || interaction.pointer) line(ctx, start, end || interaction.pointer, end || interaction.valid ? color : skin.muted, 2, [6, 5])
    const halo = skin.motif === 'cut' ? diamond : dot
    for (const target of interaction.targets) halo(ctx, points[target].x, points[target].y, 9, color + '48')
    if (end) dot(ctx, end.x, end.y, 11, color)
    dot(ctx, start.x, start.y, 10, color)
  }
  for (const point of points) marker(ctx, point.x, point.y, skin)
  if (elapsed >= 100 && elapsed < 850 && effect.triangles.length) {
    const progress = elapsed / 850
    const at = position(board, effect.point)
    const double = effect.triangles.length === 2
    const half = double ? 68 : 23
    const cx = Math.max(x + half, Math.min(x + w - half, at.x))
    const cy = Math.max(y + 15, at.y - 21 - 20 * progress)
    const color = teamText[effect.triangles[0].owner]
    ctx.globalAlpha = Math.min(1, (1 - progress) * 3)
    if (skin.motif === 'pin') rect(ctx, cx - half, cy - 13, half * 2, 26, skin.rim, 8)
    const border = skin.motif === 'pin' ? 2 : 0
    rect(ctx, cx - half + border, cy - 13 + border, (half - border) * 2, 26 - border * 2,
      skin.chip, skin.motif === 'cut' ? 13 : 8)
    label(ctx, double ? '+2  一箭双雕' : '+1', cx, cy, 15, color, 'center', true)
    ctx.globalAlpha = 1
  }
}

function die(ctx, x, y, size, value, enabled, skin) {
  rect(ctx, x, y + 4, size, size, enabled ? skin.accentDown : skin.disabled, 14)
  rect(ctx, x, y, size, size, enabled ? skin.accent : skin.panel, 14)
  if (!value) {
    label(ctx, '掷骰', x + size / 2, y + size / 2, 19, enabled ? skin.onAccent : skin.muted, 'center', true)
    return
  }
  const spots = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]][value - 1]
  for (const spot of spots) dot(ctx, x + size * (0.25 + spot % 3 * 0.25),
    y + size * (0.25 + Math.floor(spot / 3) * 0.25), size * 0.067, enabled ? skin.onAccent : skin.ink)
}

function resultTitle(game) {
  const { 1: red, 2: blue } = game.scores
  const winner = red === blue ? '平局' : red > blue ? '红方胜' : '蓝方胜'
  return winner + '   ' + red + ' : ' + blue
}

function poster(game, skin, mode) {
  function share(path) {
    if (wx.showShareImageMenu) wx.showShareImageMenu({ path,
      fail: () => wx.shareAppMessage({ title: '三角连战 · 战报', imageUrl: path }) })
    else wx.shareAppMessage({ title: '三角连战 · 战报', imageUrl: path })
  }
  const canvas = wx.createCanvas()
  canvas.width = 600
  canvas.height = 780
  const ctx = canvas.getContext('2d')
  rect(ctx, 0, 0, 600, 780, skin.background)
  label(ctx, '三角连战', 300, 69, 47, skin.ink, 'center', true)
  label(ctx, resultTitle(game), 300, 139, 32, skin.ink, 'center', true)
  drawBoard(ctx, game, { x: 48, y: 200, w: 504, h: 504 }, skin)
  label(ctx, (modeNames[mode] || '掷骰抢地盘') + ' · ' + game.points.length + ' 点棋盘', 300, 748, 21, skin.muted, 'center')
  if (canvas.toTempFilePathSync) {
    const path = canvas.toTempFilePathSync({ width: 600, height: 780, fileType: 'png' })
    share(path)
    return
  }
  if (!canvas.toDataURL) throw new Error('当前微信版本无法导出战报')
  const path = wx.env.USER_DATA_PATH + '/sanjiao-result.png'
  wx.getFileSystemManager().writeFileSync(path, canvas.toDataURL('image/png').split(',')[1], 'base64')
  share(path)
}

function render(ctx, viewport, view) {
  const { width, height, top, bottom } = viewport
  const skin = skins[view.skin]
  const { background, ink, muted, accent, lines, teamText } = skin
  const radius = skin.radius ?? 10
  const center = width / 2
  const margin = 20
  const full = width - margin * 2
  const hit = []
  function button(id, title, x, y, w, h, active = true, primary = false) {
    const pressed = view.pressed === id
    const hardEdges = skin.edges === 'hard'
    const shift = hardEdges && pressed ? 2 : 0
    const fill = primary ? (pressed ? skin.accentDown : accent) : (pressed && !hardEdges ? skin.pressed : skin.panel)
    if (hardEdges) rect(ctx, x + 3, y + 3, w, h, skin.rim, radius)
    rect(ctx, x + shift, y + shift, w, h, hardEdges ? skin.rim : fill, radius)
    if (hardEdges) rect(ctx, x + shift + 1.5, y + shift + 1.5, w - 3, h - 3, fill, Math.max(0, radius - 1.5))
    label(ctx, title, x + w / 2 + shift, y + h / 2 + shift, h >= 50 ? 17 : 14, primary ? skin.onAccent : active ? ink : muted, 'center', true)
    if (active) {
      const touchHeight = Math.max(44, h)
      hit.push({ id, x, y: y - (touchHeight - h) / 2, w, h: touchHeight })
    }
  }
  rect(ctx, 0, 0, width, height, background)
  if (view.unlockedSkins) {
    label(ctx, '已解锁皮肤', margin, top + 18, 24, ink, 'left', true)
    label(ctx, view.note || '当前使用「' + skin.name + '」', margin, top + 50, 14, view.note ? skin.error : muted)
    const cell = (full - 16) / 3
    const rows = Math.ceil(view.unlockedSkins.length / 3)
    const spacing = Math.max(44, Math.min(60, Math.floor((bottom - top - 132) / rows)))
    for (const [index, id] of view.unlockedSkins.entries()) {
      const sample = skins[id]
      const x = margin + (index % 3) * (cell + 8)
      const y = top + 70 + Math.floor(index / 3) * spacing
      button('skin:' + id, sample.name, x, y, cell, 44, true, id === view.skin)
      rect(ctx, x + cell / 2 - 14, y + 32, 12, 3, sample.lines[1], 1)
      rect(ctx, x + cell / 2 + 2, y + 32, 12, 3, sample.lines[2], 1)
    }
    button('skinCollection', '返回设置', margin, top + 76 + rows * spacing, full, 44)
    return { hit }
  }
  if (!view.game) {
    const compact = height <= 640
    const titleY = top + (compact ? 28 : 44)
    label(ctx, '三角连战', margin, titleY, compact ? 34 : 42, ink, 'left', true)
    label(ctx, '掷骰抢地盘', margin, titleY + 33, 17, muted)
    const start = titleY + 58
    // Reserve room for the taller settings panel even when the lobby is shown.
    const art = Math.max(30, Math.min(248, bottom - start - 244, full))
    const board = { x: margin + 9, y: start + 9, w: full - 18, h: art - 18 }
    drawBoard(ctx, lobbyGame, board, skin, lobbyMove, viewport.dpr)
    const actionsY = start + art + 16
    const half = (full - 10) / 2
    if (view.settings) {
      button('easy', '休闲人机', margin, actionsY, half, 44, true, view.difficulty !== 'smart')
      button('smart', '聪明人机', margin + half + 10, actionsY, half, 44, true, view.difficulty === 'smart')
      button('fewer', '−', margin, actionsY + 52, 50, 44, view.count > 6)
      label(ctx, '棋盘点数  ' + view.count, center, actionsY + 74, 15, ink, 'center', true)
      button('more', '+', width - margin - 50, actionsY + 52, 50, 44, view.count < 20)
      button('skinCollection', '换皮肤 · ' + skin.name, margin, actionsY + 104, full, 44)
      button('settings', '完成设置', margin, actionsY + 156, full, 46, true, true)
    } else {
      button('start', '开始一局', margin, actionsY, full, 52, true, true)
      label(ctx, modeNames[view.difficulty || 'easy'] + ' · ' + view.count + ' 点棋盘', center, actionsY + 66, 13, muted, 'center')
      button('local', '同屏双人', margin, actionsY + 83, half, 44)
      const online = view.busy ? '连接中…' : view.cloudReady ? '好友约战' : '好友约战未启用'
      button('online', online, margin + half + 10, actionsY + 83, half, 44, view.cloudReady && !view.busy)
      button('settings', '设置', margin, actionsY + 135, half, 44)
      button('rules', '玩法规则', margin + half + 10, actionsY + 135, half, 44)
    }
    if (view.note) label(ctx, view.note, center, actionsY + (view.settings ? 222 : 200), 13, muted, 'center')
    return { hit, board }
  }

  const game = view.game
  const rem = remaining(game)
  const compact = height <= 640
  const waiting = game.status === 'WAITING'
  const over = game.phase === 'GAMEOVER'
  button('back', '‹ 返回', margin, top, 66, 32)
  button('sound', view.muted ? '静音' : '声音', margin + 73, top, 52, 32)
  button('rules', '规则', margin + 132, top, 52, 32)
  const scoreY = top + (compact ? 42 : 49)
  const scoreHeight = compact ? 44 : 62
  const tile = Math.min(91, full * 0.29)
  for (const side of [1, 2]) {
    const x = side === 1 ? margin : width - margin - tile
    const active = side === game.currentPlayer && !over && !waiting
    rect(ctx, x, scoreY, tile, scoreHeight, lines[side] + (active ? '26' : '12'), 11)
    if (active) rect(ctx, x + (tile - 18) / 2, scoreY + scoreHeight - 3, 18, 3, teamText[side], 1)
    label(ctx, side === 1 ? '★ 红方' : '◆ 蓝方', x + tile / 2, scoreY + (compact ? 12 : 17), 13, teamText[side], 'center', true)
    label(ctx, game.scores[side], x + tile / 2, scoreY + (compact ? 30 : 43), compact ? 21 : 24, teamText[side], 'center', true)
  }
  label(ctx, rem + ' 条', center, scoreY + (compact ? 14 : 22), 18, ink, 'center', true)
  const finalStretch = rem > 0 && rem <= 6
  const summary = game.exact && !over ? '精准收官' : finalStretch ? '收官阶段' : '棋盘剩余'
  label(ctx, summary, center, scoreY + (compact ? 32 : 45), 12, finalStretch ? skin.notice : muted, 'center', true)
  const barY = scoreY + scoreHeight + (compact ? 6 : 10)
  rect(ctx, margin, barY, full, 4, skin.disabled, 2)
  if (game.edges.length) rect(ctx, margin, barY, full * game.edges.length / game.maxEdges, 4, accent, 2)
  const controls = bottom - (compact ? 110 : 125)
  const boardTop = barY + (compact ? 14 : 22)
  const boardMargin = compact ? 20 : 28
  const boardWidth = width - boardMargin * 2
  const available = controls - boardTop - (compact ? 24 : 36)
  const boardHeight = Math.max(60, Math.min(1.24 * boardWidth, available))
  const board = { x: boardMargin, y: boardTop + Math.max(0, (available - boardHeight) / 2), w: boardWidth, h: boardHeight }
  drawBoard(ctx, game, board, skin, view, viewport.dpr)
  const side = game.currentPlayer === 1 ? '红方' : '蓝方'
  const symbol = game.currentPlayer === 1 ? '★' : '◆'
  const who = symbol + ' ' + side
  const status = waiting ? '等待好友加入 · ' + game.roomCode
    : view.overshoot ? '掷出 ' + view.overshoot.value + ' 点，只剩 ' + rem + ' 条边 · 轮空'
    : view.rolling ? who + '正在掷骰'
    : view.ai ? '◆ 蓝方正在思考'
    : game.phase === 'ROLL' ? who + (view.canRoll ? ' · 请掷骰' : ' · 等待掷骰')
    : who + ' · 还可连 ' + game.linesLeft + ' 笔'
  if (view.note || !over) label(ctx, view.note || status, center, controls - 6, 14,
    view.note ? skin.error : ink, 'center', true)
  if (waiting) {
    button('invite', '邀请微信好友', margin, controls + 19, full, 50, true, true)
  } else if (over) {
    label(ctx, resultTitle(game), center, controls + 16, compact ? 22 : 25, ink, 'center', true)
    const half = (full - 10) / 2
    const offer = skins[view.skinOffer]
    if (offer) {
      label(ctx, '解锁「' + offer.name + '」，下一局使用？', center, controls + 42, 14, ink, 'center')
      button('useSkin', '下局使用', margin, controls + 56, half, 44, true, true)
      button('keepSkin', '继续用当前', margin + half + 10, controls + 56, half, 44)
    } else {
      button(view.online ? 'back' : 'replay', view.online ? '回大厅' : '再来一局', margin, controls + 40, half, 46, true, true)
      button('poster', '分享战报', margin + half + 10, controls + 40, half, 46)
    }
  } else {
    if (!view.online) button('undo', '撤回本步', margin, controls + 27, 81, 40, view.undo)
    const size = compact ? 56 : 64
    const dieY = controls + 12
    const value = view.canRoll ? 0 : view.rolling || view.overshoot?.value || game.diceValue || game.lastRoll?.value || 0
    die(ctx, center - size / 2, dieY, size, value, view.canRoll, skin)
    if (view.canRoll) hit.push({ id: 'roll', x: center - size / 2 - 4, y: dieY - 3, w: size + 8, h: size + 9 })
    if (view.online) button('invite', '分享房间', width - margin - 81, controls + 27, 81, 40)
    if (view.guiding && !view.ai && !view.rolling && !view.overshoot) {
      const hint = view.canRoll ? '点骰子决定本回合能连几笔'
        : Number.isInteger(view.selected) ? '轻点高亮点，或拖到它再松手' : '先点一个棋盘上的点'
      label(ctx, hint, center, controls + (compact ? 88 : 98), 13, muted, 'center')
    }
  }
  return { hit, board }
}

module.exports = { render, position, poster, skins }
