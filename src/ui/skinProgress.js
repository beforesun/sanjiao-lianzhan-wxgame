const skins = require('./skins')

const gamesPerSkin = 5
const ids = Object.keys(skins)
const initialSkins = 4
const unlockOrder = ids.slice(initialSkins)
const knownSkin = id => typeof id === 'string' && Object.prototype.hasOwnProperty.call(skins, id)

function restore(saved, previousSkin) {
  const completed = Number.isSafeInteger(saved?.completed) && saved.completed >= 0 ? saved.completed : 0
  const skin = knownSkin(saved?.skin) ? saved.skin : knownSkin(previousSkin) ? previousSkin : 'paper'
  const index = unlockOrder.indexOf(saved?.pending)
  const pending = index >= 0 && completed >= (index + 1) * gamesPerSkin ? saved.pending : null
  return { completed, skin, pending }
}

function finish(progress) {
  const completed = progress.completed + 1
  const unlocked = completed % gamesPerSkin === 0 ? unlockOrder[completed / gamesPerSkin - 1] : undefined
  return { ...progress, completed, pending: unlocked || progress.pending }
}

function answer(progress, use) {
  return { ...progress, skin: use ? progress.pending : progress.skin, pending: null }
}

function available(progress) {
  const reached = ids.slice(0, initialSkins + Math.floor(progress.completed / gamesPerSkin))
  // Keep a skin carried over from the previous version usable.
  if (!reached.includes(progress.skin)) reached.push(progress.skin)
  return reached
}

module.exports = { restore, finish, answer, available }
