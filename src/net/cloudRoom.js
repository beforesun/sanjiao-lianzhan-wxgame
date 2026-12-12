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
  let closed = false
  function reconnect() {
    const current = ++generation
    clearTimeout(retry)
    watcher?.close()
    watcher = undefined
    if (closed) return
    function failed() {
      if (closed || current !== generation) return
      onConnection(false)
      clearTimeout(retry)
      retry = setTimeout(reconnect, 2500)
    }
    try {
      ref.get().then(({ data }) => {
        if (!closed && current === generation) receive(data)
      }).catch(() => {})
      watcher = ref.watch({
        onChange(snapshot) {
          if (closed || current !== generation) return
          clearTimeout(retry)
          onConnection(true)
          if (snapshot.docs[0]) receive(snapshot.docs[0])
        },
        onError: failed
      })
    } catch (_) {
      failed()
    }
  }
  reconnect()
  return {
    reconnect,
    close() {
      closed = true
      reconnect()
    }
  }
}

function invitation(roomId) {
  wx.shareAppMessage({ title: '三角连战 · 来跟我掷骰抢地盘', query: 'roomId=' + encodeURIComponent(roomId) })
}

module.exports = { init, call, subscribe, invitation }
