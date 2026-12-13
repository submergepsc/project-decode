const paths = {
  t1: [['n2:out', 'n3:in'], ['n3:out', 'n4:in']],
  t2: [['n2:out', 'n4:in'], ['n3:out', 'n5:a']],
  t3: [['n1:out', 'n3:in'], ['n1:out', 'n4:in'], ['n3:out', 'n5:in']],
}

// Expects a fresh trial's initial graph. The shell owns Execute/Verify.
async function solve(page, id) {
  if (!Object.hasOwn(paths, id)) throw new Error('Unknown workbench trial: ' + id)
  for (const [source, target] of paths[id]) {
    await page.locator('[data-out="' + source + '"]:visible').click()
    await page.locator('[data-in="' + target + '"]:visible').click()
  }
}

module.exports = { solve }
