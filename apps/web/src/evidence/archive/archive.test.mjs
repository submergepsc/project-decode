import assert from 'node:assert/strict'
import { test } from 'node:test'
import { caseTitle, downloadText, sample, search, synopsis } from './index.ts'

test('standalone case issues five bilingual practice records without campaign outcomes', () => {
  assert.deepEqual(sample.map(item => item.id), ['D01', 'D02', 'D03', 'D04', 'D05'])
  assert.ok(caseTitle.every(Boolean) && synopsis.every(Boolean))
  for (const item of sample) {
    assert.equal(item.sector, 'demo')
    assert.ok(item.title.every(Boolean) && item.description.every(Boolean))
    assert.ok(item.tags.some(tag => /\p{Script=Han}/u.test(tag)) && item.tags.some(tag => /^[a-z]+$/i.test(tag)))
    for (const extra of ['edges', 'solution', 'reward', 'score']) assert.equal(Object.hasOwn(item, extra), false)
  }
})

test('search is bilingual and matches ID, title, description and tags with normalized terms', () => {
  const ids = (query, sector) => search(sample, query, sector).map(item => item.id)
  assert.deepEqual(ids('Ｄ０２', 'demo'), ['D02'])
  assert.deepEqual(ids('借还登记'), ['D04'])
  assert.deepEqual(ids('blue QUEUE'), ['D03'])
  assert.deepEqual(ids('三次轻响 E7'), ['D05'])
  assert.deepEqual(ids('\t E7　calibration\n'), ['D04', 'D05'])
  assert.deepEqual(ids('offset'), ['D02'])
  assert.deepEqual(ids('no such phrase'), [])
})

test('search filters chapters without creating results outside the issued list', () => {
  const archive = (id, sector) => ({ id, sector, title: ['灯色', 'Light record'], description: ['归档', 'Filed'], tags: ['灯'] })
  const acquired = [archive('P01', 'r01'), archive('P19', 'r02'), archive('P31', 'r03'), archive('P40', 'r04'), ...sample]
  assert.equal(search(acquired, 'light', 'r02')[0].id, 'P19')
  assert.deepEqual(search(acquired, '', 'r03').map(item => item.id), ['P31'])
  assert.deepEqual(search(acquired, 'light', 'r04').map(item => item.id), ['P40'])
  assert.deepEqual(search(acquired, 'R99'), [])
  assert.deepEqual(search(acquired, 'D03', 'r03'), [])
  assert.deepEqual(search(acquired.slice(0, 1), 'P19'), [])
  assert.deepEqual(search(acquired, ''), acquired)
  assert.notEqual(search(acquired, ''), acquired)
})

test('download is the selected record as readable plain text in the active language', () => {
  const item = sample[2]
  const en = downloadText(item, 'en')
  const zh = downloadText(item, 'zh')
  assert.ok(en.startsWith('Light Cue Receipt\nArchive ID: D03\nSource: Standalone practice\nTags: '))
  assert.ok(zh.startsWith('灯色指令回执\n档案编号：D03\n来源：独立演练\n标签：'))
  assert.ok(en.includes('\n\n' + item.description[1] + '\n'))
  assert.ok(zh.includes('\n\n' + item.description[0] + '\n'))
  assert.ok(!en.includes(sample[0].description[1]))
  assert.ok(!zh.includes(sample[0].description[0]))
  assert.ok(!downloadText({ ...item, tags: [] }, 'en').includes('Tags:'))
})
