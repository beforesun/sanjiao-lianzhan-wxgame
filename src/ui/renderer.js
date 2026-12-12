const { incenter } = require('../core/geometry')
const { remaining } = require('../core/engine')

const teams = { 1: '#E11D48', 2: '#2563EB' }
const skins = {
  paper: { name: '纸笔', paper: '#FCFBF9', grid: '#E9E2D6', ink: '#343127' },
  chalk: { name: '黑板', paper: '#162B28', grid: '#345250', ink: '#F2F6E9' },
  neon: { name: '霓虹', paper: '#13142B', grid: '#313458', ink: '#DDFDFF' },
  wash: { name: '水墨', paper: '#EBEDE6', grid: '#D3D9CE', ink: '#293635' }
}
const cream = '#F5EFE4'
const ink = '#252C24'
const muted = '#635F52'
const accent = '#314738'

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

function label(ctx, value, x, y, size, color = ink, align = 'left', heavy = false) {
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

function grid(ctx, x, y, w, h, step, radius, color) {
  ctx.beginPath()
  for (let dx = step / 2; dx < w; dx += step) {
    for (let dy = step / 2; dy < h; dy += step) {
      ctx.moveTo(x + dx + radius, y + dy)
      ctx.arc(x + dx, y + dy, radius, 0, Math.PI * 2)
    }
  }
  ctx.fillStyle = color
  ctx.fill()
}

const gridRows = new WeakMap()
const gridStep = 13

function drawGridRow(ctx, board, color, dpr) {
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
    if (!row || row.width !== board.w || row.color !== color || row.dpr !== dpr ||
        row.offsetX !== offsetX || row.offsetY !== offsetY) {
      const canvas = row?.canvas || wx.createCanvas()
      canvas.width = Math.ceil(offsetX + (board.w + 1) * dpr)
      canvas.height = rowHeight
      const rowContext = canvas.getContext('2d')
      rowContext.clearRect(0, 0, canvas.width, canvas.height)
      // Generate this row directly in physical coordinates to avoid resampling its edges.
      grid(rowContext, offsetX, offsetY, board.w * dpr, rowHeight, rowHeight, 0.8 * dpr, color)
      row = { canvas, width: board.w, color, dpr, offsetX, offsetY }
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
  rect(ctx, x - 9, y - 9, w + 18, h + 18, skin.paper, 12)
  if (!drawGridRow(ctx, board, skin.grid, dpr)) grid(ctx, x, y, w, h, gridStep, 0.8, skin.grid)
  const { points, centers } = layoutBoard(game.points, board)
  const now = Date.now()
  for (const triangle of game.triangles) {
    const { a, b, c, owner } = triangle
    ctx.beginPath()
    ctx.moveTo(points[a].x, points[a].y)
    ctx.lineTo(points[b].x, points[b].y)
    ctx.lineTo(points[c].x, points[c].y)
    ctx.closePath()
    ctx.fillStyle = teams[owner]
    const animated = interaction.effect?.triangles.includes(triangle)
    const progress = animated ? Math.min(1, (now - interaction.effect.at) / 450) : 1
    ctx.globalAlpha = 0.24 + (animated ? 0.30 * (1 - progress) : 0)
    ctx.fill()
    ctx.globalAlpha = 1
    let center = centers.get(triangle)
    if (!center) {
      center = incenter(points[a], points[b], points[c])
      centers.set(triangle, center)
    }
    const size = Math.min(19, center.r * 1.45) * (0.5 + progress * 0.5)
    if (size >= 4) label(ctx, owner === 1 ? '★' : '◆', center.x, center.y, size, teams[owner], 'center', true)
  }
  for (const { u, v, owner } of game.edges) line(ctx, points[u], points[v], teams[owner], 2.3)
  if (Number.isInteger(interaction.selected)) {
    const start = points[interaction.selected]
    if (interaction.pointer) line(ctx, start, interaction.pointer, interaction.valid ? teams[game.currentPlayer] : '#88867E', 2, [6, 5])
    for (const target of interaction.targets) dot(ctx, points[target].x, points[target].y, 9, teams[game.currentPlayer] + '42')
    dot(ctx, start.x, start.y, 10, teams[game.currentPlayer])
  }
  for (const point of points) dot(ctx, point.x, point.y, 5.5, skin.ink)
  const effect = interaction.effect
  if (effect && effect.triangles.length && now - effect.at < 850) {
    const progress = (now - effect.at) / 850
    const at = position(board, effect.point)
    ctx.globalAlpha = 1 - progress
    label(ctx, effect.triangles.length === 2 ? '+2 一箭双雕！' : '+1', at.x, at.y - 15 - 32 * progress,
      19, teams[effect.triangles[0].owner], 'center', true)
    ctx.globalAlpha = 1
  }
}

function die(ctx, x, y, size, value, enabled) {
  rect(ctx, x, y + 4, size, size, enabled ? '#223628' : '#BFB8A8', 14)
  rect(ctx, x, y, size, size, enabled ? accent : '#DDD6C7', 14)
  if (!value) {
    label(ctx, '掷骰', x + size / 2, y + size / 2, 19, enabled ? '#FFFDF7' : muted, 'center', true)
    return
  }
  const spots = [[4], [0, 8], [0, 4, 8], [0, 2, 6, 8], [0, 2, 4, 6, 8], [0, 2, 3, 5, 6, 8]][value - 1]
  for (const spot of spots) dot(ctx, x + size * (0.25 + spot % 3 * 0.25),
    y + size * (0.25 + Math.floor(spot / 3) * 0.25), size * 0.067, enabled ? '#FFFDF7' : accent)
}

function poster(game, skin) {
  function share(path) {
    if (wx.showShareImageMenu) wx.showShareImageMenu({ path,
      fail: () => wx.shareAppMessage({ title: '三角连战 · 战报', imageUrl: path }) })
    else wx.shareAppMessage({ title: '三角连战 · 战报', imageUrl: path })
  }
  const canvas = wx.createCanvas()
  canvas.width = 600
  canvas.height = 780
  const ctx = canvas.getContext('2d')
  rect(ctx, 0, 0, 600, 780, cream)
  label(ctx, '三角连战', 300, 69, 47, ink, 'center', true)
  label(ctx, '★ ' + game.scores[1], 227, 139, 32, teams[1], 'center', true)
  label(ctx, '◆ ' + game.scores[2], 373, 139, 32, teams[2], 'center', true)
  drawBoard(ctx, game, { x: 48, y: 200, w: 504, h: 504 }, skin)
  label(ctx, '掷骰抢地盘', 300, 748, 21, muted, 'center')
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
  const center = width / 2
  const margin = 20
  const full = width - margin * 2
  const hit = []
  function button(id, title, x, y, w, h, active = true, primary = false) {
    rect(ctx, x, y, w, h, primary ? accent : '#E7DFD1', 9)
    label(ctx, title, x + w / 2, y + h / 2, 14, primary ? '#FFFDF7' : active ? ink : '#766F62', 'center', true)
    if (active) hit.push({ id, x, y, w, h })
  }
  rect(ctx, 0, 0, width, height, cream)
  if (!view.game) {
    const titleY = top + 42
    label(ctx, '三角连战', margin, titleY, 42, ink, 'left', true)
    label(ctx, '掷骰抢地盘', margin + 2, titleY + 37, 17, muted)
    const start = titleY + 62
    const room = bottom - start - 14
    const art = Math.max(56, Math.min(235, room - 292, full))
    const p = (x, y) => ({ x: center + (x - 0.5) * full, y: start + y * art })
    rect(ctx, margin, start, full, art, skins[view.skin].paper, 12)
    grid(ctx, margin, start, full, art, 14, 0.9, skins[view.skin].grid)
    const vertices = [p(.16,.73), p(.36,.15), p(.51,.78), p(.74,.27), p(.87,.76)]
    for (const [a, b, c, owner] of [[0,1,2,1],[1,2,3,2],[2,3,4,1]]) {
      const triangle = [vertices[a], vertices[b], vertices[c]]
      ctx.beginPath()
      ctx.moveTo(triangle[0].x, triangle[0].y)
      for (const vertex of triangle.slice(1)) ctx.lineTo(vertex.x, vertex.y)
      ctx.closePath()
      ctx.fillStyle = teams[owner] + '36'
      ctx.fill()
      triangle.forEach((vertex, i) => line(ctx, vertex, triangle[(i + 1) % 3], teams[owner], 1.6))
    }
    for (const vertex of vertices) dot(ctx, vertex.x, vertex.y, 4.5, skins[view.skin].ink)
    const optionsY = start + art + 12
    button('fewer', '−', margin, optionsY, 48, 34, view.count > 6)
    label(ctx, '棋盘点数  ' + view.count, center, optionsY + 17, 15, ink, 'center', true)
    button('more', '+', width - margin - 48, optionsY, 48, 34, view.count < 20)
    const half = (full - 8) / 2
    button('easy', '休闲人机', margin, optionsY + 46, half, 42, true, true)
    button('smart', '聪明人机', margin + half + 8, optionsY + 46, half, 42, true, true)
    button('local', '同屏双人', margin, optionsY + 96, half, 42)
    button('online', view.busy ? '连接中…' : '好友约战', margin + half + 8, optionsY + 96, half, 42, !view.busy)
    button('skin', '棋盘 · ' + skins[view.skin].name, margin, optionsY + 148, half, 36)
    button('rules', '玩法规则', margin + half + 8, optionsY + 148, half, 36)
    if (view.note) label(ctx, view.note, center, optionsY + 209, 13, muted, 'center')
    return { hit }
  }

  const game = view.game
  const rem = remaining(game)
  const waiting = game.status === 'WAITING'
  const over = game.phase === 'GAMEOVER'
  button('back', '‹ 返回', margin, top, 66, 32)
  button('sound', view.muted ? '静音' : '声音', margin + 73, top, 52, 32)
  button('rules', '规则', margin + 132, top, 52, 32)
  const scoreY = top + 49
  const tile = Math.min(91, full * 0.29)
  for (const side of [1, 2]) {
    const x = side === 1 ? margin : width - margin - tile
    rect(ctx, x, scoreY, tile, 62, teams[side] + (side === game.currentPlayer && !over && !waiting ? '26' : '12'), 11)
    label(ctx, side === 1 ? '★ 红方' : '◆ 蓝方', x + tile / 2, scoreY + 17, 13, teams[side], 'center', true)
    label(ctx, game.scores[side], x + tile / 2, scoreY + 43, 24, teams[side], 'center', true)
  }
  label(ctx, rem + ' 条', center, scoreY + 22, 19, ink, 'center', true)
  label(ctx, rem > 0 && rem <= 6 ? '精准收官' : '剩余连线', center, scoreY + 45, 12,
    rem > 0 && rem <= 6 ? '#8B490B' : muted, 'center', true)
  const barY = scoreY + 72
  rect(ctx, margin, barY, full, 4, '#DDD4C4', 2)
  if (game.edges.length) rect(ctx, margin, barY, full * game.edges.length / game.maxEdges, 4, accent, 2)
  const controls = bottom - 125
  const boardTop = barY + 22
  const boardWidth = width - 56
  const boardHeight = Math.max(60, Math.min(1.24 * boardWidth, controls - boardTop - 36))
  const board = { x: 28, y: boardTop + Math.max(0, (controls - boardTop - 36 - boardHeight) / 2),
    w: boardWidth, h: boardHeight }
  drawBoard(ctx, game, board, skins[view.skin], view, viewport.dpr)
  const side = game.currentPlayer === 1 ? '红方' : '蓝方'
  const status = waiting ? '等好友加入 · 房间 ' + game.roomCode : over ? '对局结束'
    : view.rolling ? side + '正在掷骰' : view.overshoot ? '点数过大，轮空'
    : view.ai ? '蓝方正在思考' : game.phase === 'ROLL' ? side + (view.canRoll ? '请掷骰' : '等待掷骰')
    : (game.exact ? '精准收官 · ' : side + '连线 · ') + '还可画 ' + game.linesLeft + ' 条'
  label(ctx, view.note || status, center, controls - 6, 13, view.note ? '#9B341F' : muted, 'center', true)
  if (waiting) {
    button('invite', '邀请微信好友', margin, controls + 21, full, 50, true, true)
  } else if (over) {
    const red = game.scores[1]
    const blue = game.scores[2]
    label(ctx, red === blue ? '平局' : red > blue ? '红方获胜' : '蓝方获胜', center, controls + 21, 24, ink, 'center', true)
    const half = (full - 8) / 2
    button('poster', '分享战报', margin, controls + 44, half, 42)
    button(view.online ? 'back' : 'replay', view.online ? '回大厅' : '再来一局', margin + half + 8, controls + 44, half, 42, true, true)
  } else {
    button('undo', '撤回本步', margin, controls + 31, 81, 39, view.undo)
    die(ctx, center - 33, controls + 13, 66, view.rolling || view.overshoot || game.diceValue || game.lastRoll?.value || 0, view.canRoll)
    if (view.canRoll) hit.push({ id: 'roll', x: center - 37, y: controls + 10, w: 74, h: 76 })
    if (view.online) button('invite', '分享房间', width - margin - 81, controls + 31, 81, 39)
    else label(ctx, '余 ' + game.linesLeft + ' 线', width - margin - 35, controls + 50, 13, muted, 'center', true)
    label(ctx, view.canRoll ? '点骰子开始回合' : '点两点或拖动连线', center, controls + 101, 12, muted, 'center')
  }
  return { hit, board }
}

module.exports = { render, position, poster, skins }
