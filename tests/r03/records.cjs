const solutions = {
  P31: ['ax', 'aw', 'ar', 'by', 'bx', 'br', 'bc'].map(op => '[data-ledger-op="' + op + '"]'),
  P35: ['[data-audit-clock="-14"]', '[data-audit-sample="0"]', '[data-audit-sample="3"]', '[data-audit-record="RL-61"]'],
}

async function solve(page, id) {
  if (!Object.hasOwn(solutions, id)) throw new Error('Unknown lab record puzzle: ' + id)
  for (const selector of solutions[id]) await page.locator(selector + ':visible').click()
  await page.locator('[data-verify]').click()
  await page.locator('[data-result="solved"]').waitFor()
}

module.exports = { solve }
