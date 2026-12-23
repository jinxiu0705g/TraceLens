import {fromOTLP, timingReport} from './otel.js'
// A deterministic RAG fixture. Times are simulated so that two runs can be compared.
const docs = [
  { id: 'T14', keys: ['退票', '退款', '取消', '退订', 'refund'], text: '在活动开始前 48 小时以上取消，可全额退票。' },
  { id: 'T22', keys: ['改签', '换场', '改期', '改时间', 'reschedule'], text: '每张票可在开场前改签一次，仅限同一场馆。' },
  { id: 'T37', keys: ['入场', '进场', '签到', '检票', 'entry'], text: '开场前 30 分钟开始检票，请出示电子票。' },
  { id: 'T45', keys: ['发票', '开票', 'invoice'], text: '活动结束后，可在订单页申请电子发票。' }
]

export const prompts = ['开场前 3 天可以退票吗？', '电子票怎么入场？', '能改签几次？', '可以寄存行李吗？']
export const faults = { retry: '首次超时', citation: '引用错位', down: '检索离线', clean: '无故障' }

function search(query) {
  const hits = docs.map(doc => ({
    id: doc.id, text: doc.text,
    score: doc.keys.filter(k => query.toLowerCase().includes(k)).length
  }))
  return hits.filter(h => h.score).sort((a, b) => b.score - a.score).slice(0, 2)
}

export function run(query, fault = 'retry', retries = 1) {
  query = query.trim()
  if (!query || query.length > 160 || !Object.hasOwn(faults, fault) || ![0, 1, 2].includes(retries)) {
    throw new Error('请填写 1–160 个字符的问题并检查运行参数。')
  }
  const steps = []
  function add(kind, name, ms, input, output, status = 'ok') {
    steps.push({ kind, name, ms, input, output, status })
  }
  add('plan', '意图解析', 84, { query }, { tool: 'search_tickets', retryLimit: retries })
  let hits
  for (let i = 0; i <= retries; i++) {
    if (i) add('wait', '退避等待', 120 * 2 ** (i - 1), { attempt: i }, { next: i + 1 })
    const input = { query, attempt: i + 1 }
    if (fault === 'down' || (fault === 'retry' && !i)) {
      add('tool', '检索票务规则', 800, input, { error: 'TIMEOUT', deadlineMs: 800 }, 'error')
      continue
    }
    hits = search(query)
    add('tool', '检索票务规则', 178, input, { hits })
    break
  }
  if (!hits?.length) {
    add('fallback', '转交人工', 35, { reason: hits ? 'EMPTY' : 'TIMEOUT' },
      { answer: '暂时无法核实该问题，请联系票务服务台。', citations: [] }, 'warn')
  } else {
    const doc = hits[0]
    const citations = [fault === 'citation' ? 'T99' : doc.id]
    add('answer', '组装回复', 264, { source: doc.id }, { answer: doc.text, citations })
    const missing = citations.filter(id => !hits.some(hit => hit.id === id))
    add('check', '引用校验', 46, { citations, retrieved: hits.map(h => h.id) },
      { missing }, missing.length ? 'error' : 'ok')
  }
  return { version: 1, query, fault, retries, steps }
}

const kinds = ['plan', 'tool', 'wait', 'answer', 'check', 'fallback']
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x)
const validText = (s, max) => typeof s === 'string' && s.trim().length > 0 && s.length <= max
const ids = xs => Array.isArray(xs) && xs.every(x => validText(x, 64))

// Import a compact trace from another runner. Never execute instructions in a trace.
export function parseTrace(text) {
  const invalid = () => { throw new Error('请导入有效的 TraceLens v1 JSON，含 1–80 个步骤。') }
  if (typeof text !== 'string' || text.length > 200000) invalid()
  let t
  try { t = JSON.parse(text) } catch { invalid() }
  if (t?.resourceSpans !== undefined) return fromOTLP(t)
  if (t?.version !== 1 || !validText(t.query, 160) || !Array.isArray(t.steps)
    || t.steps.length < 1 || t.steps.length > 80) invalid()
  let depth = 0
  function inspect(value) {
    if (!value || typeof value !== 'object') return
    if (++depth > 10) invalid()
    Object.values(value).forEach(inspect)
    depth--
  }
  inspect(t)
  for (const s of t.steps) {
    if (!record(s) || !kinds.includes(s.kind) || !validText(s.name, 48)
      || !['ok', 'warn', 'error'].includes(s.status) || !Number.isSafeInteger(s.ms)
      || s.ms < 0 || s.ms > 3600000 || !record(s.input) || !record(s.output)) invalid()
    if (s.kind === 'tool' && s.status === 'ok' &&
      (!Array.isArray(s.output.hits) || !s.output.hits.every(h => validText(h?.id, 64)))) invalid()
    if (['answer','fallback'].includes(s.kind) &&
      (!validText(s.output.answer, 4096) || !ids(s.output.citations))) invalid()
  }
  return t
}

export function diagnose(trace) {
  if (trace.version === 'otlp') return timingReport(trace.steps)
  const a = trace.steps
  const tools = a.filter(s => s.kind === 'tool')
  const replyIndex = a.findLastIndex(s => ['answer', 'fallback'].includes(s.kind))
  const reply = a[replyIndex]
  // Only evidence available before the answer can support that answer.
  const evidence = new Set(a.slice(0, Math.max(0, replyIndex))
    .filter(s => s.kind === 'tool' && s.status === 'ok').flatMap(s => s.output.hits.map(h => h.id)))
  const missing = reply?.output.citations.filter(id => !evidence.has(id)) ?? []
  const ms = a.reduce((sum, s) => sum + s.ms, 0)
  const errors = a.filter(s => s.status === 'error').length
  const first = a.findIndex(s => s.status === 'error')
  const longest = a.reduce((best, s, i) => s.ms > a[best].ms ? i : best, 0)
  let state = 'ok', title = '引用已匹配', tip = '回复里的引用 ID 都出现在此前检索结果中。仍需人工核对语义。'
  let focus = first < 0 ? longest : first
  if (!reply || reply.status === 'error') {
    state = 'error'; title = '回复未完成'; tip = '检查最后一个成功步骤及其输出。'
  } else if (reply.kind === 'fallback') {
    state = 'warn'; title = '已转交人工'
    tip = evidence.size ? '流程选择降级，请检查触发条件。' : errors ? '检索失败后没有可用依据，流程已停止自动作答。' : '没有匹配的资料，流程已停止自动作答。'
    if (first < 0) focus = replyIndex
  } else if (missing.length || !reply.output.citations.length) {
    state = 'error'; title = '引用校验失败'
    tip = missing.length ? '检索结果中找不到 ' + missing.slice(0, 3).join('、') + '。应拦截这条回复并重新检索。' : '回复未附引用，请核查依据。'
    focus = first < 0 ? replyIndex : first
  } else if (errors || a.some(s => s.status === 'warn')) {
    const recovered = a[first]?.kind === 'tool' && a.slice(first + 1, replyIndex).some(s => s.kind === 'tool' && s.status === 'ok')
      && errors === 1 && !a.some(s => s.status === 'warn')
    state = 'warn'; title = recovered ? '重试后恢复' : '存在异常步骤'
    tip = recovered ? '首个失败的检索耗时 ' + a[first].ms + ' ms。后续检索成功，回复引用可追溯。' : '回复引用可追溯，但请检查异常步骤。'
  }
  return { state, title, tip, ms, calls: tools.length, errors, focus, longest, missing, reply: reply?.output }
}
