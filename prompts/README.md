# 提示词工程

新会话的人工评审使用 [启动提示词](review-session.md)，由 [REVIEW.md](../REVIEW.md) 串联方法手册、媒介目录、阶段提示与会话模板。此启动提示词不属于引擎九阶段 manifest，不代表新增真实模型或渲染调用。

维护九个阶段，manifest.json版本2。公共规则和阶段片段分别版本化，输入只选择当前阶段声明的键。

七个设计与评估阶段额外加载当前媒介的具体检查目录：评估配置、整体方向、内容与使用条件检验（内部id为boundary）、局部设计、视觉评审、评分驱动修改、回归收敛。需求探索与反馈理解不加载整套目录。目录位于evaluation/review-catalog.json，由evaluation/review-profile.mjs选择并展开；UI/web、平面、PPT的专用检查不会互相全部装入。

实际评分按具体检查输出：位置、输入条件、现象与证据、任务影响、分数与锚点、反证/不确定性、修改建议。不能以“边界场景已覆盖”“细节良好”代替视图选择、元素价值、重复冗余、主次、文字几何或具体操作检查。

先做形式与元素价值判断，再评分；一致性不推导质量，低分依据任务锚点正常使用，未观察记null。大面积、重复组件、重要异常、用户争议及高影响变化优先获得评审投入。

orchestration/context.mjs记录实际加载片段id/version与字符数，超预算显式失败，禁止静默删规则。plan.review、check.criterion和数值证据assessment由运行契约校验。语义质量仍需真实观察和判断；当前没有视觉模型调用或官方规范检索适配器。

- [具体评分提示词](stages/visual-review.md)
- [数据契约](../docs/contracts.md)
- [漏检复盘与评分校准](../docs/review-calibration-2026-12-01.md)
