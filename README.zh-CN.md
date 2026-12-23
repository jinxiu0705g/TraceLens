# TraceLens · Agent 调用回放

[![Tests](https://github.com/jinxiu0705g/TraceLens/actions/workflows/tests.yml/badge.svg)](https://github.com/jinxiu0705g/TraceLens/actions/workflows/tests.yml) · [English](README.md) · [并行示例](https://jinxiu0705g.github.io/TraceLens/#parallel) · [Apache 2.0](LICENSE)

检查工具报错、并行耗时和引用错位。浏览器在本机解析文件，无需模型或 API Key。

[![并行调用示意图](examples/walkthrough.gif)](https://jinxiu0705g.github.io/TraceLens/#parallel)

## 先看一条并行轨迹

导入 [parallel.json](examples/parallel.json)，选中红色的票价查询。它和查座位的工具有重叠，父调用也包含这两个步骤。四个 span 累计 1,500 ms，首尾实际相差 700 ms。示例中的耗时是模拟值。

[适配器](docs/otel.js) 支持单条 [OTLP JSON](https://opentelemetry.io/docs/specs/otlp/) 轨迹，按纳秒时间戳计算相对位置。工具统计依据 `gen_ai.operation.name=execute_tool`。单文件上限 200 KB、80 个 span、24 小时时间跨度。OTLP 导出仅保留名称、ID、时序、操作与状态。分享前请检查名称和 ID。票务 v1 导出保留输入输出。

## 真实任务中的错误信号

对 [τ-bench 航空历史轨迹](https://github.com/sierra-research/tau-bench/blob/59a200c6d575d595120f1cb70fea53cef0632f6b/historical_trajectories/gpt-4o-airline.json) 的 50 个任务各四次试验做[离线统计](README.md#error-signals-on-real-trajectories)。200 次中，84 次成功，116 次失败。只按工具消息是否以 `Error:` 开头告警，会漏掉 89 次失败，同时将 9 次成功标记为异常。

失败中有 101 次动作检查未通过，10 次输出检查未通过，5 次缺少分类信息。分类来自归档评测字段，不能据此断言失败原因。原轨迹没有计时信息。复算无需调用模型。

## 试三个故障

保留默认提问，最多重试设为 1 次。选择故障后点击 **运行模拟**，点时间线里的色条查看具体步骤。

| 场景 | 总耗时 | 可以验证什么 |
| --- | ---: | --- |
| 无故障 | 572 ms | 检索到 T14 后才生成引用 T14 的回复 |
| 首次超时 | 1,492 ms | 第二次检索成功，多出的 920 ms 来自 800 ms 超时和 120 ms 退避 |
| 引用错位 | 572 ms | 回复引用了不存在的 T99，即使工具调用成功也要标记 |
| 检索离线 | 1,839 ms | 用完重试预算后停止作答，展示转人工提示 |

把问题换成「可以寄存行李吗？」并选择无故障。即使工具执行成功，空检索结果仍会触发降级。

## 票务轨迹格式

导出 JSON 后可以重新导入。也可以把外部应用的串行调用映射到以下格式。导入只做回放和诊断，**运行模拟**始终执行内置票务示例。请先移除真实用户信息和密钥。

```json
{
  "version": 1,
  "query": "入场时间？",
  "steps": [
    {"kind":"tool","name":"search","ms":55,"status":"ok","input":{},"output":{"hits":[{"id":"T37"}]}},
    {"kind":"answer","name":"respond","ms":87,"status":"ok","input":{},"output":{"answer":"提前 30 分钟。","citations":["T37"]}}
  ]
}
```

- 每步都有 `kind`、`name`、非负整数 `ms`、`status`（`ok / warn / error`）和对象形式的 `input`、`output`。类型支持 `plan / tool / wait / answer / check / fallback`。
- 成功的检索步骤需要 `hits` 数组，每条命中带字符串 `id`。回复或降级步骤需要 `answer` 字符串和 `citations` 字符串数组。上限为 200 KB 和 80 步。
- 按最后一次回复诊断，证据只取该回复之前成功检索的 ID。能检出引用缺失，无法判断引用内容是否支持结论。v1 时间轴按顺序累加。并行调用请用 OTLP 格式。

## 本地开发

使用 Node.js 20+ 跑测试，使用任意静态服务器预览。没有第三方前端依赖。

```bash
node --test
node scripts/timeline.js
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

访问 [localhost:8000](http://127.0.0.1:8000/)。在 [engine.js](docs/engine.js) 中修改检索和故障策略，在 [app.js](docs/app.js) 中检查渲染与文件读写。
