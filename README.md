# TraceLens

**[打开在线调试台 ↗](https://jinxiu0705g.github.io/TraceLens/)** · [下载一条示例轨迹](examples/retry.json) · [核心逻辑](docs/engine.js) · [回归测试](test/engine.test.js)

一次检索超时之后，助手还能答对吗？TraceLens 在浏览器里回放串行 Agent 的工具调用，能看到每一步的输入、输出、耗时，以及答案引用的文档是否出现过。

默认演示使用虚构票务规则、关键词检索和确定性的回复模板。所有时间都是模拟值，无需模型、API Key 或后端。也可以导入自己的轨迹。页面在本机解析文件，不会把内容上传。

[![默认提问的模拟耗时。首次检索成功用时 572 毫秒，重试后成功用时 1492 毫秒。](examples/latency.svg)](https://jinxiu0705g.github.io/TraceLens/)

## 试三个故障

保留默认提问，最多重试设为 1 次。选择故障后点击 **运行模拟**，点时间线里的色条查看具体步骤。

| 场景 | 总耗时 | 可以验证什么 |
| --- | ---: | --- |
| 无故障 | 572 ms | 检索到 T14 后才生成引用 T14 的回复 |
| 首次超时 | 1,492 ms | 第二次检索成功，多出的 920 ms 来自 800 ms 超时和 120 ms 退避 |
| 引用错位 | 572 ms | 回复引用了不存在的 T99，即使工具调用成功也要标记 |
| 检索离线 | 1,839 ms | 用完重试预算后停止作答，展示转人工提示 |

把问题换成「可以寄存行李吗？」并选择无故障。即使工具执行成功，空检索结果仍会触发降级。

## Trace format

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
- 按最后一次回复诊断，证据只取该回复之前成功检索的 ID。能检出引用缺失，无法判断引用内容是否支持结论。时间轴按顺序累加，不处理并行 span。

## Local development

使用 Node.js 20+ 跑测试，使用任意静态服务器预览。没有第三方前端依赖。

```bash
node --test
node scripts/timeline.js
python -m http.server 8000 --bind 127.0.0.1 --directory docs
```

访问 [localhost:8000](http://127.0.0.1:8000/)。在 [engine.js](docs/engine.js) 中修改检索和故障策略，在 [app.js](docs/app.js) 中检查渲染与文件读写。
