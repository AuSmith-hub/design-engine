# 评估、修改与回归骨架实现计划

> **For agentic workers:** Use superpowers:executing-plans in this session. Steps use checkbox syntax for tracking.

**Goal:** 将上轮提出的第一批工作落实为可执行、可追溯的流程内核，使用明确标记的合成实验数据验证规则。

**Architecture:** 采用纯函数处理不可变 JSON 状态，作品、评估配置、证据与比较记录分别绑定版本。按对象依赖计算回归范围；交付门槛集中计算，提示词按阶段和媒介加载。

**Tech Stack:** Node.js ES modules、内置 node:test / assert / crypto / fs；不新增第三方依赖。

**Spec:** [当前需求与设计](../../design.md)，重点 R03、R04、R08、R09、R14、R15 和第 13 节。

## 范围与实现决定

本次“继续推进”承接上一会话最后明确的第一批实现范围。两页结构化技术夹具是工程测试选择，不代表用户已选择正式媒介、风格、评估标准或模型。完整首阶段实验还需要真实渲染、模型接入、画板及实际人的往返比较，本批不能宣称这些已经完成。

全部文件置于 design-engine/；现有目录不是 Git 仓库，不创建提交或改动外层项目。数据可序列化为 JSON，不启动服务，不使用外部模型、不读取凭据。

## Task 1：版本、契约与修改

Files: contracts/validate.mjs、orchestration/state.mjs、orchestration/changes.mjs、tests/fixtures/two-page.mjs、tests/engine.test.mjs。

接口：createRun({ task, plan, artifact }) → run；applyChange(run, { id, baseVersion, actor, changes, rationale, targetDimensions, risks, feedbackIds }) → newRun；impactOf(artifact, changedIds) → objectIds。

- [x] 写测试：assert.throws(() => applyChange(run, { ...change, baseVersion: 'old' }), /STALE_VERSION/)；人改字号后 AI 同属性修改必须冲突；共享资源改动涉及所有引用位置。
- [x] 运行 node --test tests/engine.test.mjs，确认缺少实现时失败。
- [x] 实现 schemaVersion=1、唯一对象身份、无环父子和依赖关系、冻结状态、内容摘要、版本检查及人工保留约束。局部检查可以复用依赖不变的证据；最终格式必须精确绑定版本。
- [x] 验证核心测试。

## Task 2：逐维证据、比较、反馈与交付

Files: evaluation/evidence.mjs、evaluation/compare.mjs、orchestration/review.mjs、orchestration/gate.mjs、tests/engine.test.mjs。

接口：recordEvidence(run, observation) → newRun；assess(run, { versionId, phase }) → checks；compareVersions(run, beforeId, afterId) → deltas；recordComparison / recordFeedback / resolveFeedback / recordConvergence 返回新状态；deliveryGate(run) → { allowed, blockers }。

- [x] 写测试：assert.equal(deliveryGate(allChecksPassed).allowed, false)；边界失败、缺证据、旧版本、未处理反馈、合成证据均阻止正式交付。
- [x] 观察测试失败，再实现每项结果计算、依赖指纹、逐维变化、比较授权与收敛校验。
- [x] 验证分数不能覆盖失败，修改和追加反证会使比较与收敛失效；预算耗尽没有自动通过分支。

## Task 3：阶段提示词与可复现实验

Files: prompts/manifest.json、prompts/stages/*.md、orchestration/context.mjs、tests/context.test.mjs、tools/run-experiment.mjs、docs/contracts.md、README.md。

接口：compileContext({ stage, medium, context, maxChars }) → { text, fragments, chars }；CLI 写出 JSON / Markdown 报告。字符预算不冒充模型 token 计量。

- [x] 写测试：视觉评审只加载公共规则和视觉阶段片段；未提供必要输入或预算不足时明确拒绝，不静默截断约束。
- [x] 实现需求探索、评估配置、整体方向、边界探索、局部设计、视觉评审、反馈理解、修改规划、回归收敛片段和加载清单。
- [x] 执行 node tools/run-experiment.mjs，输出初版、局部退步版、回归修正版的逐维变化、失效证据、比较与最终阻塞原因。
- [x] 执行 npm test、npm run check、npm run experiment，更新主文档中的当前实现状态与明确未完成部分。

## 验收与边界

运行测试证明流程规则可执行，不能证明模型审美提升。所有实验评分和模拟人的反馈均注明 fixture；正式交付门槛必须拒绝这些证据。规范来源与评分锚点保留版本和适用范围，不伪称来自 Apple、Microsoft 或其他设计规范。

## 执行结果

2026-12-01：35 项自动测试通过，16 个模块语法检查通过；实验输出 5 个作品版本和 96 条合成证据。正式交付仍被 FIXTURE_EVIDENCE / FIXTURE_FEEDBACK 阻止。补充了新反馈撤销收敛、人工依赖保护、明确解除、圈画目标关联和跨父区域依赖传播的回归测试。当前目录无 Git 仓库，未创建提交。
