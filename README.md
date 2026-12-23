# TraceLens

[![Tests](https://github.com/jinxiu0705g/TraceLens/actions/workflows/tests.yml/badge.svg)](https://github.com/jinxiu0705g/TraceLens/actions/workflows/tests.yml) · [简体中文](README.zh-CN.md) · [Try a parallel trace](https://jinxiu0705g.github.io/TraceLens/#parallel) · [Apache 2.0](LICENSE)

**Did a failed tool call actually break the task?** Replay an OpenTelemetry JSON trace locally, inspect overlapping spans, then compare error signals with outcomes on 200 published airline trials.

[![Illustration of a 700 ms trace with two overlapping tools and a failed fare lookup](examples/walkthrough.gif)](https://jinxiu0705g.github.io/TraceLens/#parallel)

1. [Open the timeline](https://jinxiu0705g.github.io/TraceLens/#parallel) or import [parallel.json](examples/parallel.json).
2. Select the red `lookup_fare` bar. Its 200 ms interval overlaps the seat check.
3. Compare **700 ms** elapsed time with **1,500 ms** summed duration, including the parent.

## Error signals on real trajectories

The [analysis](scripts/airline.js) reads a pinned [τ-bench GPT-4o history](https://github.com/sierra-research/tau-bench/blob/59a200c6d575d595120f1cb70fea53cef0632f6b/historical_trajectories/gpt-4o-airline.json). The 50 tasks have four trials each. These are archived outputs. No new inference is needed.

| Tool message beginning with `Error:` | Passed | Failed | Trials |
| --- | ---: | ---: | ---: |
| At least one | 9 | 27 | 36 |
| None | 75 | 89 | 164 |
| Total | 84 | 116 | 200 |

An alert based on this string alone would miss **89 of 116 failed trials** and flag **9 successful trials**. In the evaluator metadata, 101 failures have `r_actions=0`, 10 have `r_outputs=0` and five lack a classifiable result. The labels describe checks. They cannot establish why a task failed. Repeated trials share tasks.

```bash
curl -fL https://raw.githubusercontent.com/sierra-research/tau-bench/59a200c6d575d595120f1cb70fea53cef0632f6b/historical_trajectories/gpt-4o-airline.json -o airline.json
node scripts/airline.js airline.json
node --test
```

The script verifies the file digest and prints aggregate counts. The benchmark has no span timestamps. The browser example uses synthetic timings.

## Trace format

- **OTLP/JSON** · One trace per file in `resourceSpans[].scopeSpans[].spans[]`. Use hex IDs, string nanosecond timestamps and numeric status codes per the [OTLP specification](https://opentelemetry.io/docs/specs/otlp/#json-protobuf-encoding). Tool count uses [gen_ai.operation.name](https://opentelemetry.io/docs/specs/semconv/gen-ai/gen-ai-spans/) equal to `execute_tool`. Unset status is distinct from success.
- **TraceLens v1** · Import [retry.json](examples/retry.json) for serial retrieval and citation diagnostics. In the [simulator](https://jinxiu0705g.github.io/TraceLens/), choose 引用错位 to get a reply citing T99. The checker only accepts IDs returned by earlier successful retrievals. See the [field reference](README.zh-CN.md#票务轨迹格式).
- **Local development** · Use Node 22 for tests. Serve `docs` with `python -m http.server 8000 --bind 127.0.0.1 --directory docs` and visit [localhost](http://127.0.0.1:8000/).

## Limitations

The browser accepts up to 200 KB and 80 steps per file. OTLP traces must fit a 24-hour window. OTLP export retains names, IDs, timings, operation type and status, dropping message text and unrelated attributes. Check names and IDs before sharing. The v1 export retains its payloads. The app processes files locally. Citation checks establish ID presence only. The simulator uses fictional ticket rules.
