# 工程内设计记录与接续

更新：2026-12-02。状态：文件接口、CLI 与入口 skill 安装已实现；进度可视化已按用户最新要求移除。这个接口保存过程数据，不执行模型，也不代表真实视觉适配器已经接入。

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

snapshot.json/events.jsonl 是同一读取版本的可再生成导出，不是状态写入入口。export 两个文件分别原子替换，读者不能假设它们同时更新；并发导出也可能最后留下较旧版本。会话与调用方必须使用 status/readRecord，不能通过直接读取这两个导出文件来取得权威状态。revision 标明导出对应版本。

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

## 接口与范围

模块入口：runtime/runs.mjs 提供 createRecord、readRecord、listRecords、dispatch、exportRecord；runtime/workflow.mjs 管理步骤与任务反馈，runtime/resources.mjs 核对资源引用。CLI 是这些接口的本地 JSON 入口；显式 init 在选定项目安装 skill 和引擎配置，不注册宿主服务。

完整引擎状态目前通过重放全部命令恢复，适用于第一阶段的小规模记录；日志压缩、长期大项目性能、多机同步与 schema 迁移尚未实现。上层 init/update/uninit/doctor 用法见 [安装说明](getting-started.md)。

运行记录与本机安装指针默认不进入本仓库 Git。需要共享时由项目决定如何保存工程文件；切换机器要一起带上权威 journal 及实际引用的产物和证据。仅复制 snapshot 导出不能恢复可写记录。

## 验证范围

持久化测试覆盖未发布临时文件、损坏日志、重复请求、多个进程竞争同一 revision 和路径越界。0.2.0 另外验证项目安装隔离、托管文件冲突、卸载后记录保留、步骤重试、资源摘要与失效原因、反馈恢复。原合成实验仍由 FIXTURE_EVIDENCE / FIXTURE_FEEDBACK 阻挡正式交付。

旧版 local/views 文件不再读取或维护；现有设计 journal 保留并兼容。新增命令见 [工作命令](workflow-commands.md)。
