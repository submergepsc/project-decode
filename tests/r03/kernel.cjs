// Manual R03 kernel clears using only the live player controls; caller opens the device.
async function solve(page, id) {
  const click = (kind, value) => page.locator('.dc-panel [data-kernel-' + kind + '="' + value + '"]').click()
  if (id === 'P26') {
    for (const [packet, port] of [['A', 'N'], ['B', 'V'], ['C', 'S']]) {
      await click('packet', packet)
      await click('port', port)
    }
  } else if (id === 'P30') {
    for (const [stage, card] of [['lex', 'L'], ['ast', 'A'], ['types', 'T'], ['ir', 'I'], ['out', 'O']]) {
      await click('stage', stage)
      await click('card', card)
    }
  } else {
    throw new Error('kernel.cjs does not cover ' + id)
  }
  await page.locator('[data-verify]').click()
  await page.locator('[data-result="solved"]').waitFor({ state: 'visible' })
}
module.exports = { solve }
