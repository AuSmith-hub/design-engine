# 工具

维护内容解析、作品生成、真实渲染、截图、测量和验证工具。

工具应说明输入输出、环境要求、错误状态和证据位置。验证应覆盖目标交付格式，失败状态须能被编排层识别。

首个实验还需要支持任务量表、边界与表达极值场景配置、实际渲染测量、带版本的逐维报告、候选与前后版本比较，以及可追溯的局部修改和复评。工具选型依这些输入输出确定，具体接口尚未实现，详见[能力职责](../docs/design.md#capabilities)。

工具职责还包括对象与共享资源依赖、修改影响分析、局部与整体渲染对照、检查覆盖和证据失效记录；回归范围包含所有受影响位置和适用场景。以上是接口需求，尚未实现。

## 可运行工具

run-experiment.mjs 执行合成流程实验并输出报告；check-syntax.mjs 核验本子工程 JavaScript 语法。运行 npm run experiment / npm run check。真实渲染、视觉模型与文件导出工具尚未接入。

Design Engine CLI 位于 design-engine.mjs，提供项目 init/update/uninit/doctor、工作 create/command/status/list/export、skills/context 和资源摘要核对 resource。详见 [安装与使用](../docs/getting-started.md)。package-smoke.mjs 验证真实分发包的独立安装与接续。
