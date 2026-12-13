async function solve(page, id) {
  if (id !== 'P40') throw new Error('Unknown ZERO evidence device: ' + id)
  const click = (key, value) => page.locator('[data-evidence-' + key + '="' + value + '"]:visible').click()
  for (const [branch, record] of [['A', 'A9'], ['B', 'B8'], ['C', 'C2'], ['D', 'D7']]) {
    await click('tab', branch)
    await click('pick', record)
    await click('seal', branch)
    await page.locator('[data-evidence-branch="pass"]').waitFor()
  }
  await click('tab', 'F')
  for (const branch of ['C', 'A', 'B', 'D']) await click('node', branch)
  await click('sig', '3')
  await page.locator('[data-verify]').click()
  await page.locator('[data-result="solved"]').waitFor()
}

module.exports = { solve }
