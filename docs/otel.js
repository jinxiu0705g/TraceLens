/** A single OTLP/JSON trace. Keep timing and structural attributes only. */
function requireValid(ok) {
  if (!ok) throw new Error('请导入一条 OTLP JSON 轨迹，检查 ID、时间戳和父子关系。')
}
const hex = (id, size) => typeof id === 'string' && id.length === size &&
  /^[0-9a-f]+$/i.test(id) && !/^0+$/.test(id)
const label = s => typeof s === 'string' && s.trim().length && s.length <= 160
const time = s => {
  requireValid(typeof s === 'string' && /^\d{1,20}$/.test(s) && BigInt(s) <= 18446744073709551615n)
  return BigInt(s)
}
export function fromOTLP(data) {
  const records = []
  requireValid(Array.isArray(data.resourceSpans))
  for (const resource of data.resourceSpans) {
    requireValid(Array.isArray(resource?.scopeSpans))
    for (const scope of resource.scopeSpans) {
      requireValid(Array.isArray(scope?.spans))
      records.push(...scope.spans)
    }
  }
  requireValid(records.length > 0 && records.length <= 80)
  const parents = new Map()
  let traceId
  const spans = records.map(s => {
    requireValid(hex(s?.traceId, 32) && hex(s.spanId, 16) && label(s.name))
    traceId ??= s.traceId.toLowerCase()
    const spanId = s.spanId.toLowerCase()
    requireValid(traceId === s.traceId.toLowerCase() && !parents.has(spanId))
    const parent = s.parentSpanId ?? ''
    requireValid(parent === '' || hex(parent, 16))
    const parentSpanId = parent.toLowerCase()
    parents.set(spanId, parentSpanId)
    const start = time(s.startTimeUnixNano)
    const end = time(s.endTimeUnixNano)
    requireValid(start <= end && Array.isArray(s.attributes ?? []))
    const get = key => (s.attributes ?? []).find(x => x?.key === key)?.value?.stringValue
    const op = get('gen_ai.operation.name')
    const code = s.status?.code ?? 0
    requireValid([0, 1, 2].includes(code))
    const attributes = label(op) ? [{key:'gen_ai.operation.name', value:{stringValue:op}}] : []
    return {traceId, spanId, parentSpanId, name:s.name, attributes, status:{code},
      startTimeUnixNano:s.startTimeUnixNano, endTimeUnixNano:s.endTimeUnixNano}
  })
  for (const key of parents.keys()) {
    const seen = new Set()
    for (let id = key; id && parents.has(id); id = parents.get(id)) {
      requireValid(!seen.has(id))
      seen.add(id)
    }
  }
  spans.sort((a, b) => Number(time(a.startTimeUnixNano) - time(b.startTimeUnixNano)))
  const zero = time(spans[0].startTimeUnixNano)
  const steps = spans.map(s => {
    const start = time(s.startTimeUnixNano) - zero
    const end = time(s.endTimeUnixNano) - zero
    requireValid(end <= 86400000000000n)
    const op = s.attributes[0]?.value.stringValue ?? ''
    return {name:s.name, kind:op === 'execute_tool' ? 'tool' : 'span',
      start:Number(start)/1e6, ms:Number(end-start)/1e6,
      status:s.status.code === 2 ? 'error' : s.status.code === 1 ? 'ok' : 'unset',
      input:{span:s.spanId, parent:s.parentSpanId || null, operation:op},
      output:{status:s.status.code, start:s.startTimeUnixNano, end:s.endTimeUnixNano}}
  })
  return {version:'otlp', query:'OpenTelemetry · ' + traceId, steps,
    sanitized:{resourceSpans:[{scopeSpans:[{spans}]}]}}
}

export function timingReport(steps) {
  const longest = steps.reduce((best, s, i) => s.ms > steps[best].ms ? i : best, 0)
  const errors = steps.filter(s => s.status === 'error').length
  const ms = Math.max(...steps.map(s => s.start+s.ms))
  const sum = steps.reduce((total,s) => total+s.ms, 0)
  const first = steps.findIndex(s => s.status === 'error')
  const calls = steps.filter(s => s.kind === 'tool').length
  const tip = '各 span 累计 ' + Number(sum.toFixed(3)) + ' ms。总耗时按最早开始到最晚结束计算，重叠区间只计一次。'
  const answer = '只保留名称、调用关系、时间、操作类型和状态。未读取模型正文或校验引用，导出前请检查名称和 ID。'
  return {ms:Number(ms.toFixed(6)), errors, calls, longest, focus:first < 0 ? longest : first,
    title:errors ? '发现错误 span' : '未标记错误', state:errors ? 'error' : 'ok', tip, missing:[],
    reply:{answer, citations:[]}}
}
