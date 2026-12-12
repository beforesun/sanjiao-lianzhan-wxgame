const cloud = require('wx-server-sdk')
const { randomInt, randomBytes } = require('crypto')
const engine = require('./core/engine')
const { generatePoints } = require('./core/generator')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()
const player = (openId, nickName) => ({ openId, nickName, avatarUrl: '' })

module.exports = action => async (event = {}) => {
  const { OPENID } = cloud.getWXContext()
  if (!OPENID) return { error: '无法验证微信身份' }
  try {
    if (action === 'createRoom') {
      const roomId = randomBytes(16).toString('hex')
      const room = {
        ...engine.createGame(generatePoints(event.dotCount)),
        roomCode: String(randomInt(100000, 1000000)), config: { dotCount: event.dotCount || 20 },
        status: 'WAITING', players: { red: player(OPENID, '红方玩家') }, version: 0, updatedAt: Date.now()
      }
      await db.collection('rooms').doc(roomId).set({ data: room })
      return { room: { ...room, _id: roomId }, side: 1 }
    }
    const { roomId, expectedVersion, u, v } = event
    if (typeof roomId !== 'string' || !/^[a-f0-9]{32}$/.test(roomId)) return { error: '房间链接无效' }
    return await db.runTransaction(async transaction => {
      const ref = transaction.collection('rooms').doc(roomId)
      const { data: room } = await ref.get()
      if (!room) return { error: '房间不存在' }
      const side = room.players.red.openId === OPENID ? 1 : room.players.blue?.openId === OPENID ? 2 : 0
      let changes
      let overshoot = 0
      if (action === 'joinRoom') {
        if (side) return { room, side }
        if (room.status !== 'WAITING') return { error: '房间已有两位玩家' }
        changes = { players: { ...room.players, blue: player(OPENID, '蓝方玩家') }, status: 'PLAYING' }
      } else {
        if (!side || room.status !== 'PLAYING' || room.currentPlayer !== side) return { error: '当前无法操作' }
        if (expectedVersion !== room.version) return { error: '棋盘已更新，请重试' }
        if (action === 'rollDice') {
          const rolled = engine.roll(room, randomInt(1, 7))
          if (rolled.phase === 'OVERSHOOT') overshoot = rolled.diceValue
          changes = overshoot ? engine.nextTurn(rolled) : rolled
          changes.lastRoll = { side, value: rolled.diceValue, overshoot: !!overshoot, turnNumber: room.turnNumber }
        } else {
          changes = engine.draw(room, u, v)
          if (changes.phase === 'GAMEOVER') changes.status = 'GAMEOVER'
        }
      }
      const updated = { ...room, ...changes, version: room.version + 1, updatedAt: Date.now() }
      const { _id, ...data } = updated
      await ref.set({ data })
      return { room: updated, side: side || 2, overshoot }
    })
  } catch (error) {
    console.error(action, error)
    return { error: /^当前不能掷骰|^不能交叉|^点数须为/.test(error.message)
      ? error.message : '房间操作失败，请稍后重试' }
  }
}
