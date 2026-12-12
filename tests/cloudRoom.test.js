const { test } = require('node:test')
const assert = require('node:assert/strict')
const net = require('../src/net/cloudRoom')

test('联机监听随前后台暂停，旧回调失效，失败按倍数延迟重试', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  const watches = []
  const reads = []
  const get = () => new Promise(resolve => reads.push(resolve))
  const watch = handlers => {
    const entry = { ...handlers, closed: false }
    watches.push(entry)
    return { close() { entry.closed = true } }
  }
  const ref = { get, watch }
  global.wx = { cloud: { init() {}, database: () => ({ collection: () => ({ doc: () => ref }) }) } }
  const received = []
  const connection = []
  let subscription
  try {
    assert.equal(net.init('test'), true)
    subscription = net.subscribe('room', room => received.push(room.version), status => connection.push(status))
    subscription.resume()
    subscription.resume()
    assert.equal(watches.length, 1)
    watches[0].onError()
    watches[0].onError()
    assert.deepEqual(connection, [false])
    t.mock.timers.tick(999)
    assert.equal(watches.length, 1)
    t.mock.timers.tick(1)
    assert.equal(watches.length, 2)
    assert.equal(watches[0].closed, true)
    watches[1].onError()
    t.mock.timers.tick(1999)
    assert.equal(watches.length, 2)
    subscription.pause()
    assert.equal(watches[1].closed, true)
    reads[1]({ data: { version: 2 } })
    watches[1].onChange({ docs: [{ version: 3 }] })
    t.mock.timers.tick(16000)
    await Promise.resolve()
    assert.equal(watches.length, 2)
    assert.deepEqual(received, [])
    subscription.resume()
    reads[2]({ data: { version: 4 } })
    await Promise.resolve()
    watches[2].onChange({ docs: [{ version: 5 }] })
    assert.deepEqual(received, [4, 5])
    assert.deepEqual(connection, [false, true])
  } finally {
    subscription?.pause()
    delete global.wx
  }
})
