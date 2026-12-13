const assert = require('node:assert/strict')

const selected = id => '.dc-panel [data-zero-evidence="' + id + '"]'
const queue = id => '.dc-panel [data-zero-node="' + id + '"]'
const dial = name => '.dc-panel [data-zero-seal="' + name + '"]'

async function draft(page) {
  await page.locator(selected('A')).click()
}

async function assertDraft(page) {
  const active = page.locator(selected('A'))
  await active.waitFor({ state: 'visible' })
  assert.equal(await active.getAttribute('aria-pressed'), 'true')
  assert.equal(await page.locator('.dc-panel [data-zero-evidence][aria-pressed="true"]').count(), 1)
  assert.deepEqual(await page.locator('.dc-panel [data-zero-plan-slot]').evaluateAll(nodes =>
    nodes.map(node => node.getAttribute('data-value'))), Array(7).fill('.'))
  for (const place of ['tens', 'ones']) assert.equal(await page.locator(dial(place)).getAttribute('data-value'), '0')
  assert.equal(await page.locator('[data-result]').count(), 0)
}

async function solve(page, id) {
  if (id !== 'P36') throw new Error('recovery.cjs does not cover ' + id)
  for (const letter of 'ABC') await page.locator(selected(letter)).click()
  const clearOrder = page.locator('.dc-panel [data-zero-clear-order]')
  if (await clearOrder.isEnabled()) await clearOrder.click()
  for (const letter of 'ISHTVRC') await page.locator(queue(letter)).click()
  for (const place of ['tens', 'ones']) {
    const control = page.locator(dial(place))
    const value = Number(await control.getAttribute('data-value'))
    const steps = (3 - value + 10) % 10
    const direction = steps > 5 ? 'minus' : 'plus'
    for (let n = 0; n < Math.min(steps, 10 - steps); n++) {
      await control.locator('[data-zero-turn="' + direction + '"]').click()
    }
    assert.equal(await control.getAttribute('data-value'), '3')
  }
  await page.locator('[data-verify]').click()
  const result = page.locator('[data-result="solved"]')
  await result.waitFor({ state: 'visible' })
  assert.match(await result.innerText(), /ZERO-OK\s*\/\s*Σ33/)
}
module.exports = { solve, draft, assertDraft }
