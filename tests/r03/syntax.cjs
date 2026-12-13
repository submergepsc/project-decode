async function solve(page, id) {
  const click = selector => page.locator(selector).click()
  const data = (key, value) => click('[data-syntax-' + key + '="' + value + '"]')
  if (id === 'P28') {
    const marks = [[2,'LET'],[6,'ID'],[8,'ASSIGN'],[9,'ID'],[10,'PLUS'],[13,'INT'],
      [14,'SEMI'],[18,'ID'],[20,'ASSIGN'],[21,'INT']]
    for (const [end, kind] of marks) {
      await data('lex-end', end)
      await data('lex-tag', kind)
    }
  } else if (id === 'P29') {
    for (const room of 'ACGJME') await data('room', room)
  } else if (id === 'P34') {
    for (const [end, glyph, count] of [[4,'B',3],[8,'D',1],[12,'A',4],[17,'E',2],[21,'C',1],[25,'D',3]]) {
      await data('archive-end', end)
      await data('archive-symbol', glyph)
      await data('archive-count', count)
      await click('[data-syntax-archive-store]')
    }
  } else {
    throw new RangeError('No syntax solution for ' + id)
  }
  await click('[data-verify]')
}

module.exports = { solve }
