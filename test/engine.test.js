import { test } from 'node:test'
import assert from 'node:assert/strict'
import { run, prompts, parseTrace, diagnose } from '../docs/engine.js'

const q = prompts[0]
test('timeout consumes 800 ms and a retry waits 120 ms', () => {
  const a = diagnose(run(q)), b = diagnose(run(q, 'clean'))
  assert.deepEqual([a.calls, a.errors, a.ms - b.ms, a.focus], [2, 1, 920, 1])
  assert.equal(a.title, '重试后恢复')
  assert.equal(b.state, 'ok')
})
test('retry budget is enforced and backoff doubles', () => {
  const a = run(q, 'down', 2)
  assert.equal(diagnose(a).calls, 3)
  assert.deepEqual(a.steps.filter(s => s.kind === 'wait').map(s => s.ms), [120, 240])
  assert.equal(diagnose(run(q, 'retry', 0)).title, '已转交人工')
})
test('no hits cannot produce a sourced answer', () => {
  assert.deepEqual(diagnose(run(prompts[3], 'clean')).reply.citations, [])
})
test('unknown references are caught independently of check status', () => {
  const t = run(q, 'citation')
  t.steps.pop()
  assert.deepEqual(diagnose(t).missing, ['T99'])
})
test('documents fetched later do not support an earlier claim', () => {
  const t = run(q, 'clean')
  t.steps.push(...t.steps.splice(1, 1))
  assert.equal(diagnose(t).state, 'error')
})
test('trace JSON round trips exactly', () => {
  const t = run(q)
  assert.deepEqual(parseTrace(JSON.stringify(t)), t)
})
test('refuse malformed or oversized inputs', () => {
  for (const v of [null, '{', 'a'.repeat(200001), JSON.stringify({ version: 1, query: q, steps: [] })]) {
    assert.throws(() => parseTrace(v))
  }
  for (const ms of [-1, '20', 1e12, 0.1]) {
    const t = run(q)
    t.steps[0].ms = ms
    assert.throws(() => parseTrace(JSON.stringify(t)))
  }
  assert.throws(() => run('', 'down', 1))
})
test('imported traces require proper hit IDs and reply fields', () => {
  const t = run(q, 'clean')
  t.steps[1].output.hits = [null]
  assert.throws(() => parseTrace(JSON.stringify(t)))
  t.steps[1].output.hits = []
  t.steps[2].output.citations = 1
  assert.throws(() => parseTrace(JSON.stringify(t)))
})
