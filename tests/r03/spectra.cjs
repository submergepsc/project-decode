// R03 通关流程。调用方先接入机关；此处只做真实的玩家交互，不导航、不试听。
async function solve(page,id) {
  const click = (key,value) => page.locator('[data-spectra-' + key + '="' + value + '"]').click()
  if (id === 'P27') {
    // 先后序为 K4、Q2、S7，分别译作 R、Y、L。
    for (const [slot,capture,glyph] of [[0,'K4','R'],[1,'Q2','Y'],[2,'S7','L']]) {
      await click('socket',slot)
      await click('capture',capture)
      await click('glyph',glyph)
    }
  } else if (id === 'P32') {
    // 两个距离 1 的 V 样本与一个距离 2 的 C 样本，V 以二比一胜出。
    for (const sample of ['R4','N8','K9']) await click('sample',sample)
    await click('class','V')
  } else if (id === 'P33') {
    // 48–71 窗口的第 57 刻度是解除隔离后的最早三路对齐。
    await click('page',2)
    await click('tick',57)
  } else {
    throw new Error('spectra.cjs 不包含设备 ' + id)
  }
  await page.locator('[data-verify]').click()
  await page.locator('[data-result="solved"]').waitFor({ state: 'visible' })
}
module.exports = {solve}
