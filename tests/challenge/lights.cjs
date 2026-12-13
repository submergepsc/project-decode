// The challenge shell selects the seeded board and performs the final verification.
async function solve(page,seed) {
  const {engine}=await import('../../apps/web/src/challenge/lights/engine.ts')
  const spec=engine.generate(Number(seed))
  const expected=engine.solve(spec,()=>false).witnesses[0]
  if(!expected)throw new Error('Lights puzzle has no witness for seed '+seed)
  for(const [index,cell] of [...expected].entries()) {
    if(cell==='1')await page.locator('[data-lights-press="'+index+'"]').click()
  }
  await page.locator('[data-lights-dark="true"]').waitFor({state:'visible'})
}
module.exports={solve}
