const assert = require('node:assert/strict')

async function solve(page, seed) {
  const { engine } = await import('../../apps/web/src/challenge/order/engine.ts')
  const spec = engine.generate(seed)
  const { status, witnesses } = engine.solve(spec, () => false)
  assert.ok(status === 'UNIQUE' || status === 'MULTIPLE')
  assert.equal(engine.check(spec, witnesses[0]), true)
  const queued = page.locator('[data-order-remove]:visible')
  const count = await queued.count()
  for (let i = 0; i < count; i++) await queued.first().click()
  for (const id of witnesses[0]) await page.locator('[data-order-job="' + id + '"]:visible').click()
  assert.deepEqual(await queued.evaluateAll(nodes => nodes.map(node => node.dataset.orderRemove)), [...witnesses[0]])
}

module.exports = { solve }
