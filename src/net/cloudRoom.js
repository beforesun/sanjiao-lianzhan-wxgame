let cloud

function init(env) {
  if (!env || !wx.cloud) return false
  try {
    wx.cloud.init({ env })
    cloud = wx.cloud
    return true
  } catch (error) {
    console.error('Cloud initialization failed', error)
    return false
  }
}

async function call(name, data) {
  if (!cloud) throw new Error('好友约战需要先配置微信云环境')
  let response
  try {
    response = await cloud.callFunction({ name, data })
  } catch (error) {
    console.error(name, error)
    throw new Error('连接失败，请检查网络或云环境配置')
  }
  if (!response.result?.room) throw new Error(response.result?.error || '房间操作失败')
  return response.result
}

function subscribe(roomId, receive, onConnection) {
  const ref = cloud.database().collection('rooms').doc(roomId)
  let watcher
  let retry
  let generation = 0
  let active = false
  let delay = 1000
  let disconnected = false

  function pause() {
    active = false
    generation++
    clearTimeout(retry)
    retry = undefined
    try { Promise.resolve(watcher?.close()).catch(() => {}) } catch (_) {}
    watcher = undefined
  }

  function reconnect() {
    pause()
    active = true
    const current = generation
    const isCurrent = () => active && generation === current
    function failed() {
      if (!isCurrent() || retry !== undefined) return
      if (!disconnected) onConnection(false)
      disconnected = true
      retry = setTimeout(reconnect, delay)
      delay = Math.min(delay * 2, 16000)
    }

    try {
      ref.get().then(({ data }) => {
        if (isCurrent()) receive(data)
      }).catch(() => {})
      watcher = ref.watch({
        onChange(snapshot) {
          if (!isCurrent()) return
          clearTimeout(retry)
          retry = undefined
          delay = 1000
          if (disconnected) onConnection(true)
          disconnected = false
          if (snapshot?.docs?.[0]) receive(snapshot.docs[0])
        },
        onError: failed
      })
    } catch (_) {
      failed()
    }
  }

  return {
    reconnect,
    resume() { if (!active) reconnect() },
    pause
  }
}

function invitation(roomId) {
  wx.shareAppMessage({ title: '三角连战 · 来跟我掷骰抢地盘', query: 'roomId=' + encodeURIComponent(roomId) })
}

module.exports = { init, call, subscribe, invitation }
