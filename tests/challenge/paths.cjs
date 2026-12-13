async function solve(page, seed) {
  const { engine } = await import('../../apps/web/src/challenge/paths/engine.ts')
  const spec = engine.generate(Number(seed))
  const result = engine.solve(spec, () => false)
  const answer = result.witnesses[0]
  if (!answer || engine.check(spec, answer) !== true) throw new Error('Seed did not produce a verified paths witness')
  for (const tile of answer.split(',')) await page.locator('[data-path-cell="' + tile + '"]').click()
}

module.exports = { solve };
