# 步骤、资源与反馈命令

所有业务修改通过 command 追加到 journal，要求当前 expectedRevision 与唯一 requestId。JSON 输入采用 {type,input}；create 和 checkpoint 格式见 [持久化接口](persistence.md)。这些是内部工作状态，不提供流程可视化。

| type | input 与约束 |
| --- | --- |
| workflow.define | nodes: [{id,label,stage?}], edges: [{from,to,kind}]；一次定义，最多 120 步 |
| workflow.extend | 追加步骤与关系；dependency 必须无环，iteration 表示允许的迭代关系 |
| node.start | nodeId, summary；依赖全部 done，attempt 增加 |
| node.finish | nodeId, summary；仅 running 可完成 |
| node.wait | nodeId, summary；running 转等待 |
| node.block | nodeId, summary；说明具体阻塞 |
| node.retry | nodeId, summary；done/blocked/waiting 回 pending，下游结果 stale；有下游运行中时拒绝 |
| brief.update | title/objective/nextStep 的非空子集 |
| resource.attach | id,label,kind: artifact/evidence,path,nodeId?；项目内相对路径，保存 MIME/大小/摘要 |
| feedback.add | id,text,nodeId?；保存任务反馈 |
| feedback.resolve | id,reason；明确说明如何回应 |

示例：将以下 JSON 保存为 steps.json，再通过 command 写入。

~~~json
{
  "type": "workflow.define",
  "input": {
    "nodes": [
      {"id": "observe", "label": "读取实际界面", "stage": "visual-review"},
      {"id": "assess", "label": "逐项评分", "stage": "visual-review"}
    ],
    "edges": [{"from": "observe", "to": "assess", "kind": "dependency"}]
  }
}
~~~

~~~sh
design-engine command --project /path/to/project --run homepage-redesign --request define-steps --expected-revision 1 --file steps.json
~~~

定义关系不执行模型。node.retry 只记录重试意图，下一次 node.start 才增加尝试次数。agent 在实际开始、结束和阻塞后报告事实；不允许上传任意完整状态替换历史。

资源附加记录核心版本和 nodeAttempt。重试步骤及下游资源标记 stale 并保留原因；重新验证后附加新资源 ID。resource 命令重新核对文件字节：匹配则返回元信息，变化则报 RESOURCE_CHANGED。不会生成图片、HTML 或进度界面。实际作品仍由适用的渲染/测量工具评估。

任务反馈保存在 notes，不代替核心的版本绑定反馈、比较、收敛与交付门槛。步骤全部 done 不等于作品通过验收。来源是会话报告，executionObserved=false；保存与重新读取不会自动启动执行。
