import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseTrace, diagnose } from '../docs/engine.js'
import { parallelFixture } from '../docs/sample.js'
import { summarize } from '../scripts/airline.js'

const fixture = readFileSync(new URL('../examples/parallel.json', import.meta.url), 'utf8')
function mutate(fn) {
  const data = JSON.parse(fixture)
  fn(data.resourceSpans[0].scopeSpans[0].spans)
  return parseTrace(JSON.stringify(data))
}

test('wall duration counts parallel and nested spans once', () => {
  assert.deepEqual(parallelFixture,JSON.parse(fixture))
  const t = mutate(s => s.reverse())
  const r = diagnose(t)
  assert.deepEqual([r.ms,r.calls,r.errors,r.focus,r.longest], [700,2,1,2,0])
  assert.equal(t.steps.reduce((n,s)=>n+s.ms,0),1500)
  assert.equal(t.steps[1].start,100)
  assert.equal(t.steps[2].name,'lookup_fare')
})

test('timestamps are subtracted before converting to milliseconds', () => {
  const t = mutate(s => { s[0].startTimeUnixNano = '1699999999999999999' })
  assert.equal(t.steps[0].ms,700.000001)
})

test('rejects reversed intervals, duplicate IDs, cycles and mixed traces', () => {
  for (const fn of [
    s => { s[1].endTimeUnixNano='0' },
    s => { s[1].startTimeUnixNano=42 },
    s => { s[1].spanId=s[0].spanId },
    s => { s[0].parentSpanId=s[1].spanId },
    s => { s[1].traceId='f'.repeat(32) },
    s => { s[1].status.code=9 }
  ]) assert.throws(() => mutate(fn))
})

test('sanitized round trip discards arbitrary content', () => {
  const t = mutate(s => {
    s[0].attributes.push({key:'gen_ai.input.messages',value:{stringValue:'private-test'}})
    s[1].events=[{name:'private-test'}]
    delete s[0].status
  })
  const text = JSON.stringify(t.sanitized)
  assert.equal(text.includes('private-test'), false)
  assert.equal(t.steps[0].status,'unset')
  assert.deepEqual(diagnose(parseTrace(text)),diagnose(t))
})

test('tool errors are counted independently from task failures', () => {
  const traj=[{role:'tool',content:'Error: example'}]
  const rows=[{task_id:0,trial:0,reward:1,traj},{task_id:0,trial:1,reward:0,traj:[]}]
  const result=summarize(rows)
  assert.equal(result.passedWithError,1)
  assert.equal(result.unclassified,1)
  assert.throws(()=>summarize([...rows,rows[0]]))
})
