import {parallelFixture} from './sample.js'
import { prompts, faults, run, parseTrace, diagnose } from './engine.js'

const el = id => document.getElementById(id)
const set = (id, text) => { el(id).textContent = text }
const node = (name, text, cls) => {
  const item = document.createElement(name)
  item.textContent = text
  item.className = cls
  return item
}
for (const q of prompts) el('examples').append(new Option(q, q))
for (const [key, val] of Object.entries(faults)) el('fault').add(new Option(val, key))
const states = { unset: '未设置', ok: '正常', warn: '降级', error: '错误' }
let trace, report
const indexLabel = i => String(i + 1).padStart(2, '0')

function select(i) {
  const step = trace.steps[i]
  Array.from(el('rows').children).forEach((row, j) => row.setAttribute('aria-pressed', i === j))
  set('detail', indexLabel(i) + ' · ' + step.name)
  set('badge', states[step.status])
  el('badge').className = step.status
  set('input', JSON.stringify(step.input, null, 2))
  set('output', JSON.stringify(step.output, null, 2))
}

function render(t, imported = false) {
  trace = t
  report = diagnose(trace)
  el('notice').hidden = true
  const { state, ms, errors, calls, title, tip, reply, missing } = report
  el('signal').className = state
  set('origin', t.version === 'otlp' ? 'OpenTelemetry · 单条轨迹' : imported ? '导入的轨迹' : '模拟运行 · ' + faults[t.fault])
  set('state', title)
  set('duration', ms.toLocaleString('en-US'))
  set('calls', calls)
  set('errors', errors)
  set('tip', tip)
  set('steps', t.steps.length + ' 个步骤')
  set('answerTitle', t.version === 'otlp' ? '导入范围' : state === 'error' ? '待核查回复' : '最终回复')
  set('reply', reply?.answer ?? '尚无回复')
  el('refs').replaceChildren(...(reply?.citations ?? []).map(id =>
    node('span', id + (missing.includes(id) ? ' · 未找到' : ' · 已匹配'), missing.includes(id) ? 'error' : 'ok')))
  el('ticks').replaceChildren(...[0, 0.25, 0.5, 0.75, 1].map(x => node('span', Math.round(ms * x), 'tick')))
  let start = 0
  el('rows').replaceChildren(...trace.steps.map((s, i) => {
    if (trace.version === 'otlp') start = s.start
    const row = node('button', '', 'step ' + s.status)
    const track = node('span', '', 'track')
    const bar = node('span', '', 'bar')
    bar.style.left = 100 * start / (ms || 1) + '%'
    bar.style.width = 100 * s.ms / (ms || 1) + '%'
    track.append(bar)
    row.append(node('span', indexLabel(i), 'num'), node('span', s.name, 'name'), track, node('span', Number(s.ms.toFixed(3)) + ' ms', 'ms'))
    row.setAttribute('aria-label', s.name + '，' + states[s.status] + '，' + s.ms + ' 毫秒')
    row.title = s.name + ' · ' + states[s.status] + ' · ' + start + '–' + (start + s.ms) + ' ms'
    row.onclick = () => select(i)
    start += s.ms
    return row
  }))
  select(report.focus)
}

function error(message) {
  set('notice', message)
  el('notice').hidden = false
}
function simulate() {
  try { render(run(el('query').value, el('fault').value, Number(el('retries').value))) }
  catch (e) { error(e.message) }
}
el('control').onsubmit = event => { event.preventDefault(); simulate() }
el('slow').onclick = () => {
  select(report.longest)
  el('rows').children[report.longest].focus()
}
el('upload').onclick = () => el('file').click()
el('file').onchange = async event => {
  const file = event.target.files[0]
  if (!file) return
  event.target.value = ''
  try {
    if (file.size > 200000) throw new Error('文件超过 200 KB。请导入更短的轨迹。')
    const t = parseTrace(await file.text())
    render(t, true)
    if (t.version !== 'otlp') el('query').value = t.query
  } catch (e) { error(e.message) }
}
el('download').onclick = () => {
  const blob = new Blob([JSON.stringify(trace.sanitized ?? trace, null, 2)], { type: 'application/json' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = 'tracelens.json'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 2000)
}
function parallel() { render(parseTrace(JSON.stringify(parallelFixture)), true) }
el('parallel').onclick = parallel
if (location.hash === '#parallel') parallel()
else simulate()
