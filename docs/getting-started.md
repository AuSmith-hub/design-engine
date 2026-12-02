# 项目安装与使用（0.2.0）

Design Engine 通过项目 skill 和本地命令行工作，过程与证据保存在工程文件中。进度由当前会话用文字说明，本版本不包含浮窗、进度图或网页面板。

## 安装

需要 Node.js 24 或以上版本。将引擎放在稳定目录：

~~~sh
git clone git@github.com:AuSmith-hub/design-engine.git
cd design-engine
npm ci
node tools/design-engine.mjs init --project /absolute/path/to/project --ai codex
~~~

或直接从 GitHub 安装命令：

~~~sh
npm install -g git+ssh://git@github.com/AuSmith-hub/design-engine.git
design-engine init --project /absolute/path/to/project --ai codex
~~~

Windows 路径可使用正斜杠，带空格时加引号。引擎不需要前端构建或常驻服务。初始化记录当前引擎安装位置，请保留该目录；移动或升级引擎后，从新位置运行 update。

初始化只写入选定项目的 .agents/skills/design-engine 和 .design-engine。不修改全局技能、Codex 设置或 MCP 配置。入口只适用于设计、评审与迭代请求。

## 在另一个会话继续

在初始化的项目中明确使用 design-engine，例如：

> 使用 design-engine 评审项目总览。具体检查视图选择、元素价值、重复信息、局部排版和使用条件；按证据评分，允许低分。用简短文字同步进展，并把证据和下一步保存在工程里。

接续时可以说：

> 使用 design-engine 继续这个项目已有的设计工作。先读取记录和未处理反馈，核对证据是否仍有效，再执行记录中的下一步。

入口先运行 doctor/list/status。相同工作跨会话继续沿用 runId；只有独立设计任务才创建新记录。没有明确匹配时再澄清，不凭最新修改时间盲目续接。

在项目目录中也能直接调用已安装入口：

~~~sh
node .agents/skills/design-engine/scripts/run.mjs doctor
node .agents/skills/design-engine/scripts/run.mjs list
node .agents/skills/design-engine/scripts/run.mjs status --run homepage-redesign
~~~

## 更新、诊断与卸载

~~~sh
design-engine update --project /absolute/path/to/project --dry-run
design-engine update --project /absolute/path/to/project
design-engine doctor --project /absolute/path/to/project
design-engine uninit --project /absolute/path/to/project --dry-run
design-engine uninit --project /absolute/path/to/project
~~~

update 同步当前已安装引擎的项目文件，不代替升级引擎包。init/update 遇到同名用户文件或被编辑的托管文件会报冲突，不覆盖。卸载保留设计记录、用户修改和 .design-engine/.gitignore，避免卸载后本机记录意外被 Git 纳入。

异常退出留下 .design-engine/.install.lock 时，先确认没有安装进程，再移除这个锁文件重试。doctor 报告缺失文件、摘要变化和项目入口版本；它不证明模型已经执行了技能。

## 专业技能

默认发现项目及祖先目录的 .agents/skills，以及用户的 .agents/skills、.codex/skills。额外位置在初始化或更新时提供：

~~~sh
design-engine update --project /absolute/path/to/project --skill-root /path/to/specialist/skills
design-engine skills --project /absolute/path/to/project --medium ui --stage visual-review
~~~

结果列出实际 SKILL.md 路径和摘要，按任务媒介与阶段筛选。入口要求读取并应用选中技能；发现不等于执行。UI/UX Pro Max、品牌、设计系统和演示稿技能是按需支持，不会被复制进本分发包。缺少可选支持时明确说明。

## 记录与文件检查

通过 create/command 保存概要、步骤状态和反馈，详见 [工作命令](workflow-commands.md)。长工具步骤前后以及阻塞时留下 checkpoint；会话进度说明基于实际结果，不能捏造完成百分比。

resource.attach 记录真实文件的摘要；复用证据前执行：

~~~sh
design-engine resource --project /absolute/path/to/project --run homepage-redesign --resource screenshot-v1
~~~

命令返回摘要核对结果、文件位置和失效信息。字节匹配不代表审美检查通过，stale 表示需要重验。文件改变后作为新资源附加。

权威 journal 位于 .design-engine/runs/<runId>/journal。复制或备份项目时需包含所需记录和被引用文件；记录默认被 Git 忽略，推代码不等于备份设计历史。snapshot/events 导出可重建，不能替代 journal 恢复写入。

## 开发验证

~~~sh
npm ci
npm test
npm run check
npm run experiment
npm run test:package
~~~

包测试使用独立安装目录和带空格的项目路径，验证实际 skill 入口、工作步骤、资源检查、反馈、阶段上下文、更新与卸载后接续。合成实验通过仍不代表真实视觉评估已经接入或设计质量已被证明改善。
