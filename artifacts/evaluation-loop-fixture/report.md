# 评估与回归流程实验

**流程夹具检查通过；真实设计实验尚未完成。** 所有分数和人的反馈都是合成数据，不构成视觉证据或用户确认。

| 步骤 | 版本 | 交付阻塞原因 |
| --- | --- | --- |
| A：检查通过，尚未比较 | v1 | FIXTURE_EVIDENCE、COMPARISON_MISSING、CONVERGENCE_MISSING |
| B：修改后证据失效 | v2 | CHECK_UNVERIFIED、FIXTURE_EVIDENCE、COMPARISON_MISSING、CONVERGENCE_MISSING |
| B：总分上涨，整体主次失败 | v2 | CHECK_FAILED、FIXTURE_EVIDENCE、COMPARISON_MISSING、CONVERGENCE_MISSING |
| D：保留人工修改并执行局部优化，等待回归 | v5 | CHECK_UNVERIFIED、FIXTURE_EVIDENCE、COMPARISON_STALE、CONVERGENCE_MISSING、OPEN_FEEDBACK |
| D：流程记录齐全，合成证据仍不允许正式交付 | v5 | FIXTURE_EVIDENCE、FIXTURE_FEEDBACK |

总分反例：归一化加权分从 50 上涨到 70，整体主次从 3 降为 2（门槛 3），仍被阻止。此数值仅用于检验门槛逻辑。

共享字体变更涉及 body-a、body-b、font、page-a、page-b、title-a、title-b、work，回归清单扩展到两页及整体。人工标题修改为 32 后，模拟 AI 仅修改正文，并在再次评估后比较 C 与 D。

最终剩余阻塞：FIXTURE_EVIDENCE、FIXTURE_FEEDBACK。程序没有把模拟跑通声明为正式作品交付。

已按需加载 core + change-plan + review-ui-web，共 35822 个 JavaScript 字符单位；没有调用模型。预算分配为相对检查投入，不是 token 用量。

运行：在 design-engine 目录执行 npm run experiment。完整逐维结果见 [report.json](report.json)，作品、编辑、评估、圈画和比较记录见 [run.json](run.json)。

下一步需要实际渲染与测量适配器、视觉模型评审、最小画板和真实人的往返比较，再运行同一任务的直接生成与完整流程对照。
