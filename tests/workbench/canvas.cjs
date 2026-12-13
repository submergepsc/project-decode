const assert = require('node:assert/strict')

const av = (attr, value) => '[' + attr + '=' + JSON.stringify(value) + ']:visible'
const viewport = page => page.locator('[data-wb-viewport]:visible')
const node = (page, id) => page.locator(av('data-node', id))
const title = (page, id) => page.locator(av('data-node-title', id))
const output = (page, id, port) => page.locator(av('data-out', id + ':' + port))
const input = (page, id, port) => page.locator(av('data-in', id + ':' + port))
const wire = (page, edge) => page.locator(av('data-wb-edge',
  edge.fromNode + ':' + edge.fromPort + '>' + edge.toNode + ':' + edge.toPort))
const fit = page => page.locator('[data-wb-fit]:visible').click()

async function connect(page, edge, { keyboard = false } = {}) {
  const out = output(page, edge.fromNode, edge.fromPort)
  const into = input(page, edge.toNode, edge.toPort)
  const activate = async item => {
    if (keyboard) { await item.focus(); await item.press('Enter') }
    else await item.click()
  }
  await activate(out)
  assert.equal(await out.getAttribute('aria-pressed'), 'true')
  await activate(into)
}

async function removeEdge(page, edge, { keyboard = true } = {}) {
  const line = wire(page, edge)
  if (keyboard) { await line.focus(); await line.press('Enter') }
  else {
    const mid = await line.evaluate(path => {
      const length = path.getTotalLength()
      const point = path.getPointAtLength(length * .5)
      const screen = point.matrixTransform(path.getScreenCTM())
      return { x: screen.x, y: screen.y }
    })
    await page.mouse.click(mid.x, mid.y)
  }
  assert.equal(await line.getAttribute('aria-pressed'), 'true')
  await page.locator('[data-wb-remove-edge]:visible').click()
}

async function dragNode(page, id, dx, dy) {
  const handle = title(page, id)
  await handle.scrollIntoViewIfNeeded()
  const box = await handle.boundingBox()
  assert.ok(box, 'Node handle is not reachable: ' + id)
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  try { await page.mouse.move(x + dx, y + dy, { steps: 8 }) }
  finally { await page.mouse.up() }
}

module.exports = { viewport, node, title, output, input, wire, fit, connect, removeEdge, dragNode }
