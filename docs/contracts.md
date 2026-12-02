# 流程内核的数据契约 v2

状态：2026-12-01，可执行骨架，加入具体检查与评分依据校验。规范依据为 [主文档](design.md)；本文件描述实际已实现接口和明确限制。全部函数运行于可信本地调用方，不构成多租户安全边界。返回新的冻结状态，调用方不能忽略返回值。

## 六类核心记录

| 记录 | 必需内容 | 实现位置 |
| --- | --- | --- |
| task | id、purpose、audience、medium、finalFormat、requirements、unknowns、authorizations | contracts/validate.mjs |
| plan | id/version、sources、dimensions、scenarios、checks、review、exclusions、exploration | contracts/validate.mjs |
| artifact/version | 稳定 nodes、parentId、props、dependsOn、dependencyCompleteness；版本 id、父版本及内容摘要 | orchestration/state.mjs |
| evidence | checkId、作品与量表摘要、score/null、现象、数值评分的assessment、不确定性、失败项、来源和证据引用 | evaluation/evidence.mjs |
| change/feedback | 基础版本、操作者、属性前后值、目标维度、副作用、原话、排序、圈画、处理关系 | orchestration/changes.mjs、review.mjs |
| comparison/convergence | 被比较版本、逐维变化、证据签名、有效选择、停止依据和失效条件 | evaluation/compare.mjs、orchestration/review.mjs |

可执行示例在 [两页夹具](../tests/fixtures/two-page.mjs)。这是用于暴露流程冲突的测试内容；medium=web 和 finalFormat=design-json 仅标识该夹具，不是用户的正式媒介选择。量表属于 engineering-fixture 来源，未从企业设计规范抽取，也未作主观评分校准。

### 任务与评估配置

requirements 分别标明 confirmed / inferred / unresolved，并保留 origin。authorizations 只接受明确记录的 select 授权和原始 instruction；缺授权时 AI 不能作为人的选择来源。unknowns 保留未决议题，不被当成确认要求。

每个 dimension 包含 min、max、threshold、weight、覆盖min/max且至少两个可观察 anchors（任务应进一步细化低/中/高） 和 sourceId。每个 scenario 包含 kind（baseline / boundary / extreme）、scope（promised / probe）、question 和非空对象 conditions（具体输入条件，不接受只有名称的空对象）。check 绑定 dimensionId、scenarioId、targetIds、phase（preview / final）、method 和 requirementIds。

每个场景及维度在 preview 和 final 都必须有覆盖，每条确认要求也须被覆盖。现有维度×选定场景仍采用保守全覆盖矩阵；新增review逐项声明检查目录及条件的适用性，但未改变这个评分矩阵。exclusions 需给理由，不能删除已承诺检查来放行。创建 run 后配置冻结并生成 planDigest；更换量表需建立新 run 并复评，本批没有跨量表分数迁移功能。

### 具体检查覆盖与评分依据

getReviewProfile(medium)提供当前媒介的id/version、aspects、conditions和calibration。UI/web使用ui-web，平面使用graphic，演示使用ppt。它们是项目可扩展检查目录，不是固定权重或官方规范。

plan.review必须含：

- profileId/profileVersion：与任务媒介当前目录匹配；版本变化需要明确重建计划，不能静默沿用。
- coverage：每个aspectId恰好一条。status=applicable时给checkIds，所指check的criterion.aspectId必须一致，至少包含preview和final；status=not-applicable时给具体reason且不能同时存在该项检查。
- conditions：每个conditionId恰好一条。适用时给scenarioIds，不适用给具体reason。所有检查和所有已选场景都必须被引用。
- 可选customAspects/customConditions：数组元素为id/title/reason，ID不能与已有项冲突；新增项同样须有适用性覆盖。目录不是全部可能问题的上限。

每个check增加criterion：aspectId、question、inspect（要检查的元素或局部位置字符串数组）、expected、failure。targetIds仍指向实际作品对象，dimensionId仍是本任务选择的评分维度。若一个具体因素需要多维评分，创建独立check并解释各自影响，避免重复扣分。

数值score的observation增加assessment：location（具体画面/对象位置）、impact（对任务或表达的影响）、anchorReason（为何落在该等级）、recommendation（修正或保留的具体措施）、counterEvidence（支持保留或可能推翻判断的证据及其限制）。原observation承载实际现象，evidenceRefs承载证据，uncertainty承载不确定性。score=null可不提供assessment，但必须保留缺失证据与原因，不能算通过。

这次输入契约收紧：旧plan缺review、旧check缺criterion、旧数值证据缺assessment均会被拒绝；仓库唯一运行夹具已同步迁移。历史审计和旧导出是追溯材料，不自动修改或导入。当前无任意状态导入/迁移接口。

校验确保字段、引用和覆盖完整，不声称识别所有泛泛文案或证明视觉事实；不适用理由也需实际评审。真实模型与渲染接入之前，合成夹具依旧不能用于真实质量验收。

### 作品、修改与人工保留

createRun({ task, plan, artifact }) 建立 v1。applyChange(run, change) 仅支持修改现有对象的既有 props 属性，暂不支持增删对象、改变层级、自由代码导入或多分支合并。版本号不等于内容差异；比较相同内容的两个版本会被拒绝。

change 包含 id、baseVersion、actor（human / ai）、changes（objectId / property / value）、rationale、targetDimensions、risks、feedbackIds。基础版本不等于当前版本时抛 STALE_VERSION，批量修改原子生效；重复属性、未知对象、非 JSON 值均拒绝。状态保存属性 before 值、影响对象和失效检查清单。

人的有效属性调整进入 protectedProperties。AI 改同属性抛 HUMAN_EDIT_CONFLICT；AI 改共享依赖或父级导致人工对象依赖指纹变化时抛 HUMAN_DEPENDENCY_CONFLICT。人可用 releaseProtection(run, { id, actor: 'human', baseVersion, instruction, properties }) 明确解除指定保留约束，原指令与历史保留；AI 不能自行解除。

undoChange(run, { id, baseVersion, changeId, actor: 'human' }) 只撤销最近一笔非撤销编辑，生成新版本并恢复之前的保护状态。不提供任意历史选择性撤销或 redo UI。历史不删除；偏好提取将来需依据有效变化，不能将全部历史当当前指令。

### 依赖与证据

impactOf 先扩展变更容器、后代和反向依赖，再纳入祖先；祖先受影响不意味着无关兄弟都直接变化。subjectDigest 包含检查对象、后代、所依赖资源及祖先属性。局部变化使局部、父级及整体检查失效，另一页证据仅在这些依赖完全一致时复用。依赖不明确时使用整个作品指纹。实际布局依赖必须由后续适配器完整表达；这里不推断 DOM/CSS 关系。

recordEvidence(run, observation) 绑定当前 versionId、planDigest、checkId、format，保存 score（或 null）、observation、uncertainty、failures、evidenceRefs 和 provenance。失败项优先于分数，null 保持未验证。最终格式证据必须精确匹配版本和作品摘要；预览复用不等于最终检查复用。追加新反证优先于旧观察。

**当前仅允许 provenance.kind=fixture。** 真实渲染、文件摘要验证和模型适配器尚未实现。把来源字段换成 model/tool 会被 ADAPTER_NOT_CONNECTED 拒绝。evidenceRefs 是合成引用，不是已验证的图像或文件。正式交付门槛明确拒绝所有夹具证据，因此这个版本不会产生可正式交付的真实作品。

### 比较、反馈与收敛

compareVersions(run, beforeId, afterId) 用于内部逐维诊断，包含改善、退步、不变、未验证及来源证据；可比较失败版本帮助定位。归一化汇总按维度权重计算，只观察 promised 场景，不参与通过判定。beforeQuality/afterQuality同时返回qualified、failedChecks（承诺内失败）、unverifiedChecks（包括未观测探测）和weakestChecks（承诺内最低归一化分的全部检查，保留原分/量表/位置）。这些字段避免只展示平均分；归一化最弱仅用于定位，不能替代逐维解释。

recordComparison 需要至少两个内容不同的候选，包含当前版本；候选的 promised 检查须通过，probe 须有观察，但可出现刻意探测的失败。此函数保存逐维比较，不生成视觉评审，也不等于已经收到人反馈。

recordFeedback 接收 selection、request、comment；保留 actor、provenance、raw、comparisonId 及可选 ranking。ranking 的每一层表示并列，允许部分排序。selection 必须指向比较中的版本。圈画记录 versionId、objectIds、画布 width/height 和画布坐标 points；允许无明确对象的区域。坐标转换、重新定位和绘制 UI 属于后续画板工作。

request 默认 open。resolveFeedback 需要与请求关联且影响所圈对象的当前修改和合格回归，保存处理依据与目标依赖指纹；后续相关变化重新使该请求待处理。记录字段说明“已复评”不能代替检查。

recordConvergence 需要最新有效选择、当前版本、比较及证据签名、feedbackIds 和明确 reason；不能挑选更早的同轮意见。新作品、新证据、新比较、新反馈或保留约束变化会使相关比较/收敛失效。停止判断仍由人或授权调用方作出，运行时不会从一句自然语言里推断满意程度。

### 交付门槛

deliveryGate(run) 只计算 allowed 和 blockers，不写“已交付”状态。任何 promised 失败、任意未验证检查、未解决反馈、缺失/失效比较或收敛、未决要求、合成证据及模拟人的确认都会阻止交付。probe 的预先声明失败保留诊断，未观察的 probe 仍阻止流程结束。最终格式检查和预览检查分别存在。

记录来自可信调用方，JSON 状态不是防篡改数据库。当前提供 JSON 导出用于查看和追溯，不提供任意 JSON 导入执行、签名授权、并发写入或迁移服务。

## 按需提示词和预算

compileContext({ stage, medium, context, maxChars }) 从 prompts/manifest.json 加载公共规则和当前阶段，以及其声明必需的上下文键。reviewProfile=true的七个阶段额外加载当前媒介目录（evaluation-plan/direction/boundary/local-design/visual-review/change-plan/regression）；discovery/feedback保持较轻上下文。输入缺失或超预算报错，禁止截掉门槛规则。只标字符单位，尚未对接任何模型 tokenizer；基础阶段规则共用，项目检查目录按媒介加载并记录片段版本；外部平台规范、风格包及真实模型调用尚未接入。

allocateReasoningBudget({ totalUnits, decisions }) 按 impact、uncertainty、failureCost、disagreement 分配整数相对投入，保留每项 minimum。risk-priority-v1 的权重是工程启发式，不是校准后的审美评分，也不是实际模型 token。预算不足抛错，不降低最低资源或自动收敛。输出可审计的分配依据，不要求隐藏思维链。

## 下一环节的接入条件

渲染适配器需返回作品摘要、场景、渲染环境和真实图像/测量；证据接收层需验证文件摘要和版本，不能直接开放任意 provenance 字符串。视觉评估需实际发送这些图像、记录模型与配置、校验输出，并对无依据结果保留 unverified。最小画板再接现有 change/feedback 契约，完成真实人的排序、微调、圈画与再次比较。达到这些条件后才能开展首个完整设计实验和直接生成对照。
