async function solve(page, id) {
  const click = selector => page.locator(selector).click()
  const at = (kind, value) => click('[data-logic-' + kind + '="' + value + '"]')
  if (id === 'P38') {
    for (const op of ['AU','BU','BV','V','U','AU','AV','U','BU','U','U','V']) {
      if (op.length === 2) {
        await at('input', op[0])
        await at('feed', op[1])
      } else await at('flush', op)
    }
  } else if (id === 'P39') {
    for (const room of 'QNWLVHFE') await at('door', room)
  } else throw new RangeError('No logic solution for ' + id)
  await click('[data-verify]')
  await page.locator('[data-result="solved"]').waitFor({state:'visible'})
}

module.exports = { solve }
