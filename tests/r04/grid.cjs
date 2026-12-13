// P37 独立手解路径，使用不同于 H6 的合法终图。
async function solve(page,id) {
  if (id !== 'P37') throw new Error('grid.cjs 不包含设备 ' + id)
  const panel = page.locator('.dc-panel')
  for (const cell of [0,1,3,4,5,8,13,21]) await panel.locator('[data-loom-press="' + cell + '"]').click()
  await page.locator('[data-verify]').click()
  await page.locator('[data-result="solved"]').waitFor({state:'visible'})
}
module.exports = {solve}
