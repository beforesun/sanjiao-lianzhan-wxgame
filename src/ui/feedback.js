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

module.exports = { feedback }
