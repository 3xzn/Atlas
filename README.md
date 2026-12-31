# Atlas · 问学知识地图

Atlas 让你在同一张图上追溯问题、比较不同解释和根据，把需要一起思考的内容留在手边。点开节点可以原位阅读，拖动图章可保持一组内容的相对位置。自由画布能并置整个领域和一条具体问法。

![合成示例中的问题与解释](docs/review/home.png)

当前为 0.10.0-dev.2，含单文件离线版和 [DSH 左栏开发预览](docs/DSH.md)。内置内容为合成示例。导入问学快照后，原始记录保持只读。原生侧栏、跨会话协作和可编辑批注的进度见[工程记录](docs/STATUS.md)。

## 运行

安装 Node.js 20 或更高版本，在仓库根目录执行 `node build.mjs`，然后直接打开 `dist/Atlas-自由画布.html`。构建不需要下载依赖或启动服务。

1. 在图上选中问题，展开解释，沿连线核对来源。按住 Shift 多选，再组成图章。
2. 在主图多选后点“加入自由画布”。导入后也可点“⋯”把当前图中的全部对象加入画布。或进入“自由画布”，点“添加”，选取不同资料源和领域的内容。可拖动范围标题、切换概览或细看，也可以撤销操作。
3. 试用方案恢复时，分别导入 [DSH 测试快照](test-data/dsh-v7-scale-graph-data.json) 和 [Core 测试快照](test-data/core-v06-snapshot.json)，再通过“恢复方案”选择 [示例方案](examples/presentation.json)。先核对预览，再确认应用。

## 换个窗口继续

导入快照后点「保存方案」，按需要选择一种文件。

| 选择 | 保存的内容 | 怎样恢复 |
| --- | --- | --- |
| 下载布局 JSON | 记录键和布局等结构数据，不含正文和自定义名称 | 先导入对应快照，再点「恢复方案」 |
| 另存私人工作区 | 所有已导入快照的完整 JSON、布局、范围名、图章、画布选中项和镜头 | 重开独立页或嵌入页，点「导入」选择 `*.atlas.json`，核对后打开 |

**私人工作区是明文，包含未展示的字段。** 只用于自己接续，勿上传或分享。两种文件都不保存撤销栈，操作不会自动写盘。详见[保存边界](IMPORT.md)。

## 更新与追溯

在导入图谱或自由画布点“⋯”，选定要替换的资料源，再选新版文件。预览会列出受影响的编号与画布损失。确认后保留匹配项的编排，新增项留在来源图。操作会重置编辑历史，建议先另存方案。

点开问题的“来源回查”，可以沿已记录的解释、根据或原话关系回到原件登记和局部位置。仅显示快照实际提供的字段，不会自动打开外部文件。

## 画布与原记录

下面的 30 个问题保留了 29 条理解线关系投影。展开问题详情可核对原线，也可以将原线直接放上画布。画布位置和分组由你控制，不会将空间上的相邻写成知识关系。

![导入测试快照后，按问题编排的画布](docs/review/canvas-071.png)

## 数据与验证

- [快照导入说明](IMPORT.md) 介绍 DSH Atlas v1 及 Inquiry Core 0.6。用自己的数据前先读[基线评审](docs/review/BASELINE.md)和[当前状态](docs/STATUS.md)。
- 独立 HTML 只在当前页面处理导入记录。DSH 开发预览在同一窗口内跨聊天保留临时状态。重载前请主动保存。不要提交个人快照、工作区、方案或截图。
- 测试使用 Playwright。执行 `npm ci`，然后 `npx playwright install chromium`、`npm test`。Windows 已安装 Edge 时可跳过浏览器下载，在 PowerShell 设置 `$env:ATLAS_BROWSER_CHANNEL='msedge'`。也可以通过 `ATLAS_CHROME` 指定可执行文件，两者只设一项。
- `src/` 为网页源码，`before/` 为需要逐版对照的历史页面，`test-data/` 仅含一次性测试记录。生成文件写入 `dist/`。更多目标见[开发规划](docs/ROADMAP.md)。

## 来源与许可

采用 [Apache-2.0](LICENSE)。图谱渲染由 [dsh-inquiry 的 Atlas 示例](https://github.com/3xzn/dsh-inquiry/tree/05f611525a33da61e9ca2115c7d9279a4a74b28b/examples/atlas) 改编，扩展了原位卡片、图章、导航和画布布局。[vendor/core-v06](vendor/core-v06) 保留 [Inquiry Core](https://github.com/3xzn/inquiry-core/tree/5e02bebdf979cc51fd9fc3db0cb42d320b0c3af5/core) 的校验和投影代码及许可。
