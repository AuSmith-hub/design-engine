# Design Engine · 设计生成引擎

面向 UI、网页、平面与 PPT 的设计生成子工程。提示词工程、skill、工具、流程编排、评估和偏好学习的相关开发与资料统一放在此目录。

## 产品形态与当前发布范围

本仓库保存 design-engine 的流程内核、提示词、评估规则、测试和文档。0.2.0 采用项目级 skill＋命令行初始化＋工程文件记录，支持专业技能发现、阶段上下文、步骤与反馈的持久化。根据用户最新决定，本轮移除浮窗和其他进度可视化，进展通过会话中的简短文字说明。使用方式见 [安装与使用](docs/getting-started.md)、[产品形态](docs/product-form.md)、[持久化接口](docs/persistence.md) 与 [工作命令](docs/workflow-commands.md)。

仓库保留上游初始 Apache-2.0 许可证。TaskOS 产品审计的原始数据库、截图、日志、二进制及本机记录不随此仓库发布；artifacts/evaluation-loop-fixture 是明确标记的合成流程示例。

## 进行实际设计评审

新会话从 [评审入口 REVIEW.md](REVIEW.md) 开始：按任务选检查，实际取证，逐项评分并记录接续状态。另有 [启动提示词](prompts/review-session.md)、[方法手册](docs/review-playbook.md) 和 [会话模板](templates/review-run.md)。默认只诊断，修改后复评与评估并优化另行明确范围。

当前会话式评审可使用现有工具查看真实产物；引擎本身仍只接受合成证据。两种能力须分开表述。诊断报告可以包含缺陷和未验证，产品通过验收则有独立要求。

## 开发入口

- [需求与系统设计主文档](docs/design.md)：前期讨论合并稿，区分已确认要求、实现建议和待决策事项。
- [项目协作约束](AGENTS.md)：后续开发、需求探索和交付规则。
- [历史讨论快照](docs/archive/2026-12-01-discussion/README.md)：合并前记录及校验清单，仅供追溯。

当前已实现第一批流程内核：版本化作品、修改与人工保留、依赖回归、逐维证据、比较反馈、收敛和交付门槛，以及按阶段加载的提示词和相对推理预算分配。

本次补入具体设计检查：视图选择、元素价值、重复冗余、主次、排版几何、状态操作及内容/使用条件逐项配置；评分记录须给位置、影响、等级理由与反证。一致性与设计质量分开，低分保留，比较结果直接显示失败和最弱项。详见[漏检复盘与修订](docs/review-calibration-2026-12-01.md)。

**真实设计实验尚未完成。** 当前引擎评估接口只接受明确标记的合成夹具；真实渲染、视觉模型、画板、画笔界面和最终格式导出尚未接入，不能据此宣称审美改善或正式作品交付。

## 运行

在本目录使用 Node.js 24 或更高版本；本次实际验证版本为 24.21.0。先运行 npm ci 安装锁定依赖。

~~~powershell
npm ci
npm test
npm run check
npm run experiment
npm run test:package
node tools/design-engine.mjs help
~~~

实验输出到 [流程实验报告](artifacts/evaluation-loop-fixture/report.md)，并保存完整作品、修改、圈画、比较与证据 JSON。报告预期 formalDeliveryAllowed=false，原因应包括 FIXTURE_EVIDENCE 和 FIXTURE_FEEDBACK；这表示合成结果被正确挡在正式交付之外。

- [数据契约与实际限制](docs/contracts.md)
- [第一批实现计划](docs/superpowers/plans/2026-12-01-evaluation-loop.md)
- [九阶段提示词清单 v2](prompts/manifest.json)
- [按媒介具体检查目录](evaluation/review-catalog.json)
- [具体评审修订计划](docs/superpowers/plans/2026-12-01-concrete-review.md)

这批实现验证的是流程约束。首阶段的真实验收还需要：实际渲染和测量 → 视觉模型评审 → 最小画板中的真实人机往返 → 同任务直接生成对照。

## 目录职责

| 目录 | 内容 |
| --- | --- |
| docs/ | 需求、决策、架构与实现文档 |
| prompts/ | 分阶段提示词、任务片段、示例和加载说明 |
| skills/ | 本项目的 skill 与适配说明 |
| tools/ | 内容解析、生成、渲染、测量和验证工具 |
| runtime/ | 项目安装、专业技能发现、工程记录与引擎命令重放 |
| orchestration/ | 对话状态、上下文编译、流程调度、修改循环与交付控制 |
| evaluation/ | 按任务组织的标准、评分锚点、门槛、校准材料与验收规则 |
| knowledge/ | 规范来源、适用范围、版本和视觉参考资料 |
| preferences/ | 人的排序、局部选择及偏好记录契约 |
| tests/ | 提示词评测、工具测试和流程验证用例 |
| artifacts/ | 运行产物、渲染结果、验证证据和交付清单 |

具体依赖与运行方式随实现确定，并在本文件维护。项目范围和机制以主文档中的确认状态为准；旧专题文档保留为跳转入口。
