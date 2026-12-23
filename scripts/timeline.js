// Generate the README timeline from the same fixture as the web app.
import { writeFileSync } from 'node:fs'
import { run, diagnose, prompts } from '../docs/engine.js'

const colors = { plan: '#7081a5', tool: '#4bc6aa', wait: '#ffc771', answer: '#86a7ee', check: '#b6e0d3' }
const rows = ['clean', 'retry'].map(mode => run(prompts[0], mode, 1))
const totals = rows.map(row => diagnose(row).ms)
const scale = 514 / Math.max(...totals)
const lines = [
  '<svg xmlns="http://www.w3.org/2000/svg" width="820" height="172" viewBox="0 0 820 172">',
  '<title>Simulated tool traces, 572 ms direct and 1492 ms with one retry</title>',
  '<rect width="820" height="172" fill="#103b34" rx="16"/>',
  '<g font-family="Arial, sans-serif" fill="#ffffff" font-size="18">',
  '<text x="25" y="35" font-weight="bold" letter-spacing="1.5">TRACELENS</text>',
  '<text x="795" y="35" text-anchor="end" fill="#ade5d6">Simulated latency</text>'
]
rows.forEach((trace, index) => {
  const y = 52 + 43 * index
  lines.push(`<text x="25" y="${y+17}">${index ? 'One retry' : 'Direct hit'}</text>`)
  lines.push(`<rect x="146" y="${y}" width="514" height="24" rx="4" fill="#214b44"/>`)
  let x = 146
  for (const step of trace.steps) {
    const fill = step.status === 'error' ? '#ff917a' : colors[step.kind]
    const width = scale * step.ms
    lines.push(`<rect x="${x.toFixed(1)}" y="${y}" width="${(width-2).toFixed(1)}" height="24" rx="4" fill="${fill}"/>`)
    x += width
  }
  lines.push(`<text x="795" y="${y+18}" text-anchor="end" font-weight="bold">${totals[index]} ms</text>`)
})
const [timeout, wait] = rows[1].steps.slice(1, 3)
lines.push(`<text x="146" y="150" fill="#e4f4f0">+${totals[1]-totals[0]} ms   =   ${timeout.ms} ms timeout   +   ${wait.ms} ms backoff</text>`)
lines.push('</g></svg>')
writeFileSync(new URL('../examples/latency.svg', import.meta.url), lines.join('\n') + '\n')
