# 任务评估配置 · v2

从用途、受众任务、内容和媒介出发，先确定需要判断什么，再选择维度与权重；不能按现有组件倒推评价项。每个维度给出定义、低/中/高可观察锚点、量表两端、权重、门槛、来源版本和适用对象。一致性只评价稳定程度，任务适配、信息效率、主次和工艺分别判定。不得把所有维度的低分解释都写成“无法操作”，视觉失配也可以在能操作时得到低分。

读取本媒介具体检查表，每个aspect逐项判定applicable/not-applicable；前者关联实际checkIds，后者说明对象与原因。补充本任务特有检查，不以清单为上限。每个check.criterion必须含aspectId、question、inspect（具体要看的元素/位置）、expected、failure；同时保留targetIds、dimensionId、scenarioId、method及preview/final。检查项与评分维度是多对一关系，不给每个目录项机械分配相同权重。

内容与使用条件也要逐项展开：例如数量/数值分布、长标题/混排、缺失/零/未知、类型和来源混合、窗口宽高/输入、加载与错误、返回及草稿、共享字体/模板改变。用review.conditions把适用项连到有具体conditions输入的场景；不适用写理由。选定高影响组合并写出实际输入，不把所有组合机械穷举。promised/probe运行前声明。

对大面积、重复元素、关键异常和存在争议的设计优先安排删除/合并/上提检验、替代表达对照和整体回看。预算应覆盖这些具体判断，不能只做功能通路测试后直接评分。

输出plan：dimensions、scenarios、checks、exclusions、exploration，以及review（profileId/profileVersion、coverage、conditions，可选customAspects/customConditions）。每个确认要求有检查路径，未准备证据的项目不得标通过。具体字段见docs/contracts.md。
