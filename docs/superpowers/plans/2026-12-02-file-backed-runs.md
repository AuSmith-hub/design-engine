# 工程内设计记录 Implementation Plan

> 历史实施记录：其中的会话视图与宿主验证部分已按用户后续 R24 决定移除，不能作为当前任务要求。现行范围见 [项目级 Skill 分发计划](2026-12-02-project-skill-delivery.md)。


> **For agentic workers:** 使用 superpowers:executing-plans，在当前会话顺序实现。已有用户批准产品形态，不重复请求批准，不使用并行子代理。

**Goal:** 保存可跨会话恢复的设计工作、现有内核命令和会话视图偏好，为浮窗提供真实数据。

**Architecture:** 当前工程目录定位数据，runId 稳定标识设计工作。以原子发布的不可变 JSON 命令记录作为权威数据，重放现有内核取得状态；snapshot.json/events.jsonl 是可再生成导出。视图偏好分别存放，不影响流程。宿主入口未验证，绝不以网页替代浮窗。

**Tech Stack:** Node.js >=24 内置 fs、crypto、test；无新增依赖。

**Spec:** docs/product-form.md；docs/design.md R19—R23。用户于 2026-12-02 回复“可以，我觉得可以按照这个方式走”。

## Global Constraints

- 工程范围包括 UI、网页、平面与 PPT。
- 保持既有验证、fixture 证据与正式交付门槛。
- 首版不要求 projectId、数据库、云服务或常驻模型执行器。
- 浮窗仍需宿主真实支持；本批结果不能宣称浮窗完成。
- 使用可信本地文件系统，不把哈希当身份认证；拒绝明显越界路径及符号链接，不承诺抵抗本地文件的恶意并发改写。

### Task 1: 持久记录与引擎重放

**Files:** runtime/journal.mjs、runtime/runs.mjs、tests/persistence.test.mjs。

**Interfaces:** createRecord(project, {runId, requestId, title, medium, objective, nextStep}); readRecord(project, runId); listRecords(project); dispatch(project, runId, {requestId, expectedRevision, command}); exportRecord(project, runId)。返回 {snapshot, events}，写入另带 appliedRevision/duplicate。

- [x] 先测试：重启后恢复；独立 run 不覆盖；旧 revision 拒绝；同一请求重试只写一次；同一请求不同内容拒绝；并发只有一个写入获胜；未发布临时文件不破坏旧记录；损坏的正式记录拒绝；非法路径拒绝。
- [x] 跑测试确认尚无实现。
- [x] journal 以八位序号 JSON 文件保存 type/payload/previousHash/hash；完整写入临时文件并 fsync 后通过文件硬链接独占发布。冲突重新读取，不覆盖已有记录；不可用文件系统报明确错误，不退化成非原子覆盖。
- [x] runs 重放 create/checkpoint/initialize-engine/change/undo/release-protection/evidence/comparison/feedback/resolve-feedback/convergence。只有明确命令可改变引擎，不接受前端上传整个状态。
- [x] 测试跨进程修改与 fixture 交付门槛，确认没有因持久化绕过质量门槛。

### Task 2: 会话视图与命令行

**Files:** runtime/views.mjs、tools/design-engine.mjs、tests/persistence-cli.test.mjs。

**Interfaces:** readView(project, conversationId); saveView(project, conversationId, view)。视图含 runId、visible、bounds、zoom、selectedNode。

- [x] 测试两个会话显示偏好互不覆盖；隐藏/重开不改变工作 revision；CLI 在新进程恢复同一 run；失败退出非零且无部分提交。
- [x] 实现按会话哈希分文件原子写入偏好，不创建新的 run；读不到偏好时返回 null。
- [x] CLI 提供 create/command/status/list/export/view-read/view-save/help，参数显式携带 project、run、request 和 expected-revision。输出 JSON；命令输入从文件读取。
- [x] status 展示最后更新时间、阶段记录与正式验收结论；不声称执行者在线，不生成虚假百分比。

### Task 3: 能力记录、验收与提交

**Files:** docs/persistence.md、docs/host-capability-check.md、README.md、docs/design.md、docs/product-form.md、.gitignore。

- [x] 记录宿主探测实际结果、未执行项目和具体原因。
- [x] 更新用户确认与实现范围，提供能复制运行的 CLI 示例。
- [x] 运行 npm test、npm run check、npm run experiment；核对正式交付仍被 fixture 阻挡，运行独立 CLI 验收。
- [x] 核对 diff 与链接；提交并推送指定仓库。

## 验证结果

2026-12-02：npm test 65/65 通过；npm run check 检查 24 个模块；npm run experiment 通过，formalDeliveryAllowed=false 且阻断原因为 FIXTURE_EVIDENCE、FIXTURE_FEEDBACK。独立 CLI 测试覆盖跨进程接续、并发冲突、参数失败与会话视图隔离；另外在工程所在 D 盘完成创建和重新读取验证。修改文档的 41 个本地链接通过检查。

宿主窗口未通过验证：当前可用接口没有直接可调用的浮窗入口；原生点击受坐标能力限制，官方文档返回 403。该项保持未验证，不将数据接口完成宣称为浮窗完成。
