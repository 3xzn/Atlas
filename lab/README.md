# 问路（Atlas）双引擎实验

这是从 0.15.0-dev.1 的 37275b7 分出的实验，未改变正式产品版本。B、C 的界面、数据、批绘、布局算法、输入和文件格式相同。B 在独立 Worker 中运行 TypeScript 编译出的 JavaScript。C 在 Worker 中用 Rust/WASM 运行同一计算。没有生产库连接、模型工具、宿主写权限或遥测。

## 试用

1. 在桌面 Edge 中打开 B.html 或 C.html。右下角显示当前计算路径及实际绘制方式。首屏先用 Canvas 完整绘制，GPU 准备好后复用当前视图。若显示兼容模式，请勿将其记作对应引擎性能。
2. 首屏直接浏览 18 个合成问题。点“新建标签页”再选“自由编辑”或“浏览”。浏览可以切换规模与图形。点“分视图”可以从不同位置看同一文档。标签左侧下拉框能切换被挤到屏幕外的标签。
3. 点击一个节点，在阅读卡里选择一句话再点“选段注释”，写半段后切到另一个标签，切回后继续写。保存后另一个视图能读到这条笔记。右上角模式按钮可回到浏览。修订草稿保留原文和个人版本。
4. 双击空白建点，回车完成。右拖到节点连线，右拖到空白并输入标题可以一次建点和连线。按住 Ctrl 多选，再右击目标。Shift 拖动空白框选。右拖空白划除或按 Delete，正式资料仅在本视图隐藏。“恢复隐藏”恢复本视图的来源。Esc 取消手势或退出绘图。按“动态排布”开始或暂停。大图可用全图按钮查看，放大阅读文字。
5. 单独试验来源变更时，先另存当前会话。打开“邻域.json”，给第一个问题写笔记，再打开“单条更新.json”。当前来源升一版，旧批注标记待核。重复打开同一个更新应被拒绝。两个文件均由模拟学术库生成。
6. “另存”生成私人明文 JSON，含打开标签、原始导入内容和历史，有已关闭但待恢复的内容时会询问。保留在本机。打开文件前先保存原会话。关闭宿主面板、退出或重载前请核对下载成功。仅用合成数据和自己信任的实验文件测试。实验档不可回写到原版，务必保留旧文件。

B、C 子目录是分开命名的 DSH 实验插件，供隔离环境使用。宿主只提供沙箱显示，不提供日用存档或授权。不要替换正在使用的问路插件。

## 构建与复测

在仓库根目录运行。验证环境为 Windows、Node 24.22.3、Playwright 1.62.1、TypeScript 5.9.3、Rust 1.101.0 和 wasm32-unknown-unknown 标准库。可通过 LAB_TSC 指定可信的 TypeScript lib/tsc.js，LAB_SYSROOT 指向额外的目标 sysroot。rustc 应在 PATH 上。编译无需 wasm-pack 或 Cargo 依赖。浏览器控制只用于无头回归。结果在 local/ 下，原始文件不提交。

```powershell
npm ci
npm install --no-save --package-lock=false typescript@5.9.3
$env:ATLAS_BROWSER_CHANNEL='msedge'
node lab/build.mjs
node lab/projection.mjs
node lab/parity.mjs
node lab/replay.cjs
node lab/recovery.cjs
node lab/safety.cjs
node lab/library/library-test.mjs --sizes 10000,100000,1000000
node lab/joint.mjs <可信的问学插件源码目录>
node lab/startup.cjs
node lab/bench.cjs tabs
node lab/bench.cjs motion
node lab/journey.cjs
node lab/soak.cjs 30
```

用安装的 DSH Desktop Electron 可执行文件在 ELECTRON_RUN_AS_NODE=1 的单独进程中执行 lab/slots.cjs，验证真实 SlotCore 和 React 的挂载与释放。不要将该变量永久写入环境。库测试仅在系统临时目录建立合成 SQLite 文件，建议 TEMP 和 TMP 指向有足够空间的独立目录。

## 接口范围

- 标签 ID、文档 ID、来源定位和节点 ID 分离。视图保留坐标和输入状态，文档保留内容和操作组。计算回包由标签、文档、版本、代次校验。提交批注仅增加一项个人操作。旧档经原校验器解析，再保留完整原文。旧布局、批注和关系的显示为实验投影，未承诺还原所有原版样式。
- 计算区使用 f64，先存坐标和边端点对，后存增量与网格链表。一次只允许一个在途帧，两个实现均走可转移数组。C 会额外复制到 WASM 线性内存。浏览器主线程仍需准备数组、回填位置、绘制和命中测试。程序以 1 万活动节点和 2.2 万边为上限。实验会话上限 24 MiB。
- library/ 的 SQLite 模拟器支持稳定来源 ID、批取、邻域、分页、按版本读取变化、备份恢复和游标过期。用于探索查询形态，不能打开问学库。projection.mjs 演示由合成库输出一个邻域和一个版本差量。尚未接入持续流式查询、多人编辑或正式写入。
- 研究原型的旧版判断文件不自动迁移。旧引文在来源修订后保留并要求核对。宿主须在正式提交时重新认证和检查每条修订。详情见 docs/review/ENGINES.md。
