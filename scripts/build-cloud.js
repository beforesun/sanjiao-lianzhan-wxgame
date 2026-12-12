const fs = require('node:fs')
const path = require('node:path')
const root = path.join(__dirname, '..')

for (const name of ['createRoom', 'joinRoom', 'rollDice', 'submitEdge']) {
  const folder = path.join(root, 'cloudfunctions', name)
  fs.mkdirSync(path.join(folder, 'core'), { recursive: true })
  for (const file of ['engine.js', 'board.js', 'geometry.js', 'generator.js']) {
    fs.copyFileSync(path.join(root, 'src', 'core', file), path.join(folder, 'core', file))
  }
  fs.copyFileSync(path.join(__dirname, 'cloud-handler.js'), path.join(folder, 'handler.js'))
  fs.writeFileSync(path.join(folder, 'index.js'), "exports.main = require('./handler')('" + name + "')\n")
  fs.writeFileSync(path.join(folder, 'package.json'), JSON.stringify({
    name: name.replace(/[A-Z]/g, c => '-' + c.toLowerCase()), version: '1.0.0',
    main: 'index.js', dependencies: { 'wx-server-sdk': '~3.0.1' }
  }, null, 2) + '\n')
}
