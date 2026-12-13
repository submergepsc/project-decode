// R02 手动通关操作。调用方负责接入对应机关，所有动作通过真实的玩家控件完成。
async function solve(page,id) {
  const click = async (attribute,value) => page.locator('[data-grid-' + attribute + '="' + value + '"]').click()
  if (id === 'P18') {
    // A/B 的黑脉冲可互换；C 的白脉冲负责擦除下游 C/E/G。
    for (const [node,pulse] of [['A',1],['B',1],['C',0]]) {
      await click('node',node)
      await click('pulse',pulse)
    }
  } else if (id === 'P21') {
    // S → A → C → F → G，恰好 9 EU。
    for (const edge of ['SA','AC','CF','FG']) await click('route',edge)
  } else if (id === 'P24') {
    // 四个面片逆时针，编号 C／B／D／A 对应左下／右上／右下／左上。
    for (const rotation of 'CBDA') await click('rotate',rotation)
  } else {
    throw new Error('grid.cjs 不包含设备 ' + id)
  }
  await page.locator('[data-verify]').click()
  await page.locator('[data-result="solved"]').waitFor({ state: 'visible' })
}
module.exports = {solve}
