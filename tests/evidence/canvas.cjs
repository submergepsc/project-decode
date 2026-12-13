const assert = require('node:assert/strict')

const attr = (name, value) => '[' + name + '=' + JSON.stringify(value) + ']:visible'
const viewport = page => page.locator('[data-ev-viewport]:visible')
const node = (page, id) => page.locator(attr('data-ev-node', id))
const title = (page, id) => page.locator(attr('data-ev-title', id))
const link = (page, id) => page.locator(attr('data-ev-link', id))
const edge = (page, id) => page.locator(attr('data-ev-edge', id))
const fit = page => page.locator('[data-ev-fit]:visible').click()
const activate = async (locator, keyboard) => {
  if (keyboard) { await locator.focus(); await locator.press('Enter') }
  else await locator.click()
}
const select = (page, id, { keyboard = false } = {}) => activate(title(page, id), keyboard)

async function connect(page, from, to, { keyboard = false, targetTitle = false } = {}) {
  const origin = link(page, from)
  await activate(origin, keyboard)
  assert.equal(await origin.getAttribute('aria-pressed'), 'true')
  await activate(targetTitle ? title(page, to) : link(page, to), keyboard)
}

async function removeEdge(page, id, { keyboard = true } = {}) {
  const item = edge(page, id)
  await activate(keyboard ? item : item.locator('.ev-canvas__wire-label rect'), keyboard)
  assert.equal(await item.getAttribute('aria-pressed'), 'true')
  await page.locator('[data-ev-remove-edge]:visible').click()
}

async function dragNode(page, id, dx, dy) {
  const handle = title(page, id)
  await handle.scrollIntoViewIfNeeded()
  const box = await handle.boundingBox()
  assert.ok(box, 'Cannot reach archive handle: ' + id)
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  try { await page.mouse.move(x + dx, y + dy, { steps: 8 }) }
  finally { await page.mouse.up() }
}

module.exports = { viewport, node, title, link, edge, fit, select, connect, removeEdge, dragNode }
