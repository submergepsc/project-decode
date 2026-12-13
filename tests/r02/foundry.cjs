async function solve(page, id) {
  const click = selector => page.locator(selector).click()
  const data = (key, value) => click('[data-foundry-' + key + '="' + value + '"]')
  if (id === 'P17') {
    await data('heap-mode', 'paged')
    for (const [block, slot] of [['A', 0], ['C', 7]]) {
      await data('heap-block', block)
      await data('heap-slot', slot)
    }
    for (const [pageId, slot] of [[0, 2], [1, 9], [2, 1], [3, 6]]) {
      await data('heap-page', pageId)
      await data('heap-slot', slot)
    }
  } else if (id === 'P22') {
    for (const op of 'IIL IIRL IILRR'.replaceAll(' ', '')) await data('stack-action', op)
  } else if (id === 'P23') {
    for (const cycle of [[['A','F'],['B','M']], [['D','F'],['C','M']], [['E','F'],['F','M']], [['G','F']]]) {
      for (const [job, lane] of cycle) {
        await data('job', job)
        await data('lane', lane)
      }
      await click('[data-foundry-tick]')
    }
  } else {
    throw new RangeError('No foundry solution for ' + id)
  }
  await click('[data-verify]')
}

module.exports = { solve }
