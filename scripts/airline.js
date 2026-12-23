/** Summarize published tau-bench trials without emitting user or agent content. */
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function summarize(trials) {
  const keys = new Set(), tasks = new Set()
  const a = { trials:0, tasks:0, passes:0, failures:0, actions:0, outputs:0, unclassified:0,
    toolMessages:0, errorMessages:0, failedWithError:0, passedWithError:0 }
  for (const t of trials) {
    const id = t.task_id + '/' + t.trial
    if (keys.has(id) || !Number.isInteger(t.task_id) || !Number.isInteger(t.trial) ||
        ![0,1].includes(t.reward) || !Array.isArray(t.traj)) throw new Error('Invalid or duplicated trial')
    keys.add(id)
    tasks.add(t.task_id)
    a.trials++
    const tools = t.traj.filter(m => m.role === 'tool')
    const count = tools.filter(m => typeof m.content === 'string' && m.content.startsWith('Error:')).length
    a.toolMessages += tools.length
    a.errorMessages += count
    if (count) a[t.reward ? 'passedWithError' : 'failedWithError']++
    if (t.reward) { a.passes++; continue }
    a.failures++
    const info = t.info?.reward_info?.info
    if (info?.r_actions === 0) a.actions++
    else if (info?.r_outputs === 0) a.outputs++
    else a.unclassified++
  }
  a.tasks = tasks.size
  return a
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bytes = readFileSync(process.argv[2])
  const hex = createHash('sha256').update(bytes).digest('hex')
  if (hex !== 'e9e6c0297660c537f83d4fd9c476ce7a9a86ecd2784874b7bfc13be598e37bfa') throw new Error('Unexpected benchmark revision')
  console.log(JSON.stringify(summarize(JSON.parse(bytes)), null, 2))
}
