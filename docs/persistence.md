# 工程内设计记录与接续

更新：2026-12-02。状态：文件接口和本地 CLI 已实现；入口 skill 安装、MCP 连接和 Codex 浮窗尚未实现。这个接口保存过程数据，不执行模型，也不代表真实视觉适配器已经接入。

## 使用方式

在仓库目录以 Node.js 24 或以上运行。以下 `PROJECT` 替换成已存在的目标工程绝对目录，`BRIEF` 和 `COMMAND` 替换成对应 JSON 文件路径；全部命令返回 JSON。

~~~text
node tools/design-engine.mjs help
node tools/design-engine.mjs create --project <PROJECT> --run homepage-redesign --request start-homepage --file <BRIEF>
node tools/design-engine.mjs status --project <PROJECT> --run homepage-redesign
node tools/design-engine.mjs list --project <PROJECT>
node tools/design-engine.mjs command --project <PROJECT> --run homepage-redesign --request checkpoint-1 --expected-revision 1 --file <COMMAND>
node tools/design-engine.mjs export --project <PROJECT> --run homepage-redesign
~~~

BRIEF 示例：

~~~json
{
  "title": "首页改版",
  "medium": "web",
  "objective": "减少重复入口，让主要操作容易找到",
  "nextStep": "取得当前页面和主要操作的实际证据"
}
~~~

COMMAND 示例：

~~~json
{
  "type": "checkpoint",
  "stage": "discovery",
  "status": "waiting",
  "summary": "已梳理使用目的，页面证据尚未取得",
  "nextStep": "打开目标页面，记录关键操作和重复元素"
}
~~~

同一工作换会话继续使用同一 runId。先 list/status，核对任务、revision、最后更新时间和 nextStep，然后提交下一条命令。请求成功与否不确定时，以同一 requestId、expectedRevision 和相同命令重试；新修改使用新的 requestId。旧 revision 产生 REVISION_CONFLICT，需要先读取当前状态，不可盲目覆盖。

## 文件与权威数据

~~~text
<project>/.design-engine/
  runs/<runId>/
    journal/00000001.json
    journal/00000002.json
    snapshot.json                 export 生成
    events.jsonl                  export 生成
  local/views/<conversation-hash>.json
~~~

journal 中的已发布命令是权威记录。每条包含 schemaVersion、runId、revision、expectedRevision、requestId、command、recordedAt、previousHash 与 hash。读取时验证顺序、摘要和命令，再通过同一内核重放状态。暂未实现版本迁移，未知 schema 或损坏日志明确失败。

写入先完成同目录临时文件并同步，再以硬链接独占发布序号文件。两个进程修改同一 revision 时只有一个能发布；同一请求的并发重试返回已有提交。不依赖常驻服务或可遗留的进程锁。未发布的点号临时文件不影响接续；本批不自动删除它们。要求文件系统支持原子硬链接，不支持时报告 ATOMIC_PUBLISH_UNAVAILABLE，不改用可能覆盖其他写入的方式。此实现验证进程中断与并发可见性，不承诺所有文件系统上的断电持久性。

snapshot.json/events.jsonl 是同一读取版本的可再生成导出，不是状态写入入口。export 两个文件分别原子替换，读者不能假设它们同时更新；并发导出也可能最后留下较旧版本。浮窗必须使用 status/readRecord，不能通过直接读取这两个导出文件来取得权威状态。revision 标明导出对应版本。

目录名限制为小写字母、数字、下划线和短横线，最多 64 字符，拒绝 Windows 设备名。项目存储路径拒绝符号链接或目录联接；所选工程本身先解析真实路径。保护面向可信本机工程中的误操作，不构成多租户文件沙箱。摘要只检查完整性，不是签名；有本地写权限的人可以修改记录。

## 记录事实与作品验收

checkpoint 的状态为 running、waiting、blocked 或 done，source 固定为 caller-report。它记录调用者报告的工作事实；旧 running 不能证明进程还在运行，所以状态始终明确 executionObserved=false，并带 recordedAt/updatedAt。不显示推测的百分比。

开始阶段可以只有任务概要和检查点。取得完整任务、量表与作品结构后，提交 {"type":"initialize-engine","input":...}，input 使用现有 [内核数据契约](contracts.md)。随后支持：

| type | input |
| --- | --- |
| change / undo / release-protection | 对应现有修改、撤销、人工保留解除请求 |
| evidence | 逐项观察记录 |
| comparison / feedback / convergence | 对应比较、反馈、收敛输入 |
| resolve-feedback | {feedbackId, resolution} |

所有操作调用原来的内核，不能重复初始化来丢弃历史，也不能上传一个任意完整状态替换当前状态。量表变更仍遵守现有内核限制，本批没有在同一记录中迁移量表的接口。新旧工作关联和分支迁移后续设计，不能静默重置。

snapshot.delivery 来自原有 deliveryGate，与 checkpoint 分开。即使 checkpoint 写 done，缺证据、未比较、未收敛以及 fixture 证据仍会阻挡正式交付。持久化没有扩大真实设计能力或为人工 Markdown 证据提供伪装入口。

## 会话视图偏好

~~~text
node tools/design-engine.mjs view-save --project <PROJECT> --conversation <CHAT> --file <VIEW>
node tools/design-engine.mjs view-read --project <PROJECT> --conversation <CHAT>
~~~

VIEW 示例：

~~~json
{
  "runId": "homepage-redesign",
  "visible": false,
  "bounds": {"x": 20, "y": 40, "width": 560, "height": 380},
  "zoom": 1,
  "selectedNode": null
}
~~~

每个会话单独原子保存，避免会话间互相覆盖。同一会话的视图更新采用最后写入生效；它不承担工作流并发控制。关闭和重开仅更新 visible，不改变设计工作 revision，不启动或取消执行。无记录时返回 null；损坏数据报错，不能悄悄还原默认值。当前命令只保存偏好，不会打开真正的宿主浮窗。

## 接口与范围

模块入口：runtime/runs.mjs 提供 createRecord、readRecord、listRecords、dispatch、exportRecord；runtime/views.mjs 提供 readView、saveView。CLI 是这些接口的本地 JSON 入口，后续宿主适配可以使用同一契约。没有启动 HTTP 服务、改变全局 Codex 配置或自动安装 skill。

完整引擎状态目前通过重放全部命令恢复，适用于第一阶段的小规模记录；日志压缩、长期大项目性能、多机同步与 schema 迁移尚未实现。当前上层 init/open/update/uninit 命令也尚未实现。

运行记录与视图偏好默认不进入本仓库 Git。需要共享时由项目决定如何保存工程文件；切换机器要一起带上权威 journal 及实际引用的产物和证据。仅复制 snapshot 导出不能恢复可写记录。

## 本批验证

2026-12-02：65 项测试通过，含 14 项新增持久化和 CLI 测试；24 个模块通过语法检查。原合成实验仍产生 5 个版本、96 条证据，并由 FIXTURE_EVIDENCE / FIXTURE_FEEDBACK 阻挡正式交付。测试还覆盖未发布临时文件、损坏日志、重复请求、多个进程竞争同一 revision、路径越界和会话偏好独立保存。工程所在 D 盘另行验证创建与恢复成功。
