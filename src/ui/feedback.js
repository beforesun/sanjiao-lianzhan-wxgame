const sounds = new Map()

function feedback(name, muted, vibration) {
  if (vibration) wx.vibrateShort?.({ type: vibration, fail() {} })
  if (muted || !wx.createInnerAudioContext) return
  if (!sounds.has(name)) {
    const audio = wx.createInnerAudioContext()
    audio.src = 'assets/' + name + '.wav'
    sounds.set(name, audio)
  }
  const audio = sounds.get(name)
  audio.stop()
  audio.play()
}

function rewarded(adUnitId) {
  if (!adUnitId || !wx.createRewardedVideoAd) return Promise.resolve(true)
  const ad = wx.createRewardedVideoAd({ adUnitId })
  return new Promise(resolve => {
    function finish(granted) {
      ad.offClose(close)
      ad.offError?.(failed)
      resolve(granted)
    }
    function close(result) {
      finish(result?.isEnded === true)
    }
    const failed = () => finish(false)
    ad.onClose(close)
    ad.onError?.(failed)
    ad.show().catch(() => ad.load().then(() => ad.show())).catch(() => finish(false))
  })
}
module.exports = { feedback, rewarded }
