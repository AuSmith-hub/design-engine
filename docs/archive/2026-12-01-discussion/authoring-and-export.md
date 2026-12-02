# 代码创作与最终导出：路线比较

日期：2026-12-01。状态：研究提案，尚未选定技术方案。

用户要求先研究成本和创作形式，暂不生成第一个真实 PPT。本次只核对官方资料并记录方案，没有安装工具、制作样例或验证本机导出能力。

## 当前建议

将内容与设计源文件、可交互预览、最终交付格式分开。以代码作为可追踪的创作来源，优先比较 HTML/CSS 或 Slidev 作为预览和评审载体，按实际编辑需求选择 PPTX 导出路径。

总成本需要包含生成与修改的模型调用、渲染及视觉评估、格式适配和人工修复。当前没有性能或费用基准，不能声称某条路线已证明更省成本。PptxGenJS 等工具也通过代码生成 PPTX；直接生成 PPTX 不等于用 GUI 逐页操作。

## 官方资料核对

- LaTeX Beamer 的官方说明以 PostScript 和 PDF 输出为主。若目标是可编辑 PPTX，需要另行确定转换路径和验证范围。
- Marp CLI 的常规 PPTX 输出使用预渲染背景图。可编辑导出仍标为实验性，依赖浏览器和 LibreOffice Impress；官方提示复杂样式可能失败或不完整，视觉还原较差，而且不支持演讲者备注。
- Slidev 当前文档提供普通图片型 PPTX 和 CLI 可编辑 PPTX 两条路线。可编辑模式按浏览器测量重建文本和形状；SVG、canvas、KaTeX 及若干 CSS 特效等成为图片，无法安全重建的页面可能整页回退。文字换行、字体和伪元素还存在明确限制。
- Quarto/Pandoc 可从 Markdown 生成 PPTX，通过 reference-doc 复用 PowerPoint 模板及指定布局；它不是任意网页 CSS 的通用转换器。
- PptxGenJS 可直接创建文本等幻灯片对象。其官方 HTML-to-PowerPoint 功能针对 HTML 表格，不能据此宣称支持任意网页转换。
- Playwright 支持整页、区域和元素截图；PowerPoint 的 Presentation.Export 支持导出各页图像，可分别提供预览与最终格式的视觉证据。

## 对 design-engine 的架构影响（提案）

1. 创作源：内容、数据、设计参数和素材引用保持可追踪；不急于建立覆盖所有媒介的通用设计语言。
2. 预览：浏览器负责展示，评审层支持并排比较、区域反馈和前后对照；页面或元素有稳定标识。
3. 优化：优先修改受影响的内容块或设计参数，缓存未变结果；全局样式变化需要重查所有受影响页面。
4. 导出：根据交付要求选择图片型、部分可编辑或对象级导出。可编辑需求未明确前，不默认图片型 PPTX 合格。
5. 验证：预览验收和最终格式验收独立。最终 PPTX 必须检查实际渲染，以及约定的文本、图表或图形编辑能力。
6. 转换限制：生成前加载目标导出能力范围；禁止在需要可编辑的对象上静默使用图片降级。转换器回退必须被编排捕获并按验收要求判定。

## 后续补充：画板必须支持双向编辑

用户新增了可交互画板和人工微调反馈要求。因此选型还需检查：人的操作能否写回作品源数据、AI 能否读取并保留有效修改、预览与导出是否源于同一版本。只提供代码生成和只读预览的路径不足以满足这些要求。

结构化作品模型、受支持的编辑能力和媒介适配方案见[画板与修改反馈提案](canvas-and-feedback.md)。此提案尚未选定具体实现。

## 成本控制与技术验证建议

后续若决定验证路线，先使用一个小型技术样本，覆盖中文长文本、图表或表格、公式及复杂视觉元素。分别比较创作时间、模型用量、渲染时间、转换缺陷和人工修改量，再选择路线。

把大多数设计迭代留在预览阶段，但在采用新元素或复杂版式时提前进行局部导出探测。选定方案后再导出全套并验证最终交付格式，避免转换风险全部延后。

技术样本用于验证转换链，不构成用户的第一份正式 PPT 任务。本提案尚未执行该样本。

## 待澄清的关键要求

PPTX 是仅供演示，还是后续需要直接编辑；如果需要编辑，具体包括哪些对象（文字、图表数据、图形布局或其他部分）。通过对话确定，不能用一个笼统的“可编辑”代替验收条件。

## 官方来源

核对日期：2026-12-01。以下说明可能随工具版本变化，选型时需要锁定版本并实测。

- Beamer：  https://ctan.org/pkg/beamer
- Marp CLI：  https://github.com/marp-team/marp-cli/blob/main/README.md
- Slidev 导出：  https://sli.dev/guide/exporting
- Quarto PowerPoint：  https://quarto.org/docs/presentations/powerpoint.html
- PptxGenJS 文本：  https://gitbrent.github.io/PptxGenJS/docs/api-text/
- PptxGenJS HTML 表格转换：  https://gitbrent.github.io/PptxGenJS/docs/html-to-powerpoint.html
- Playwright 截图：  https://playwright.dev/docs/screenshots
- PowerPoint Presentation.Export：  https://learn.microsoft.com/en-us/office/vba/api/powerpoint.presentation.export
