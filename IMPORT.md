# 本地只读问学快照

## 0.9.0 本地更新与来源回查

“导入”添加另一个来源。“⋯”中的“替换已有快照”只替换指定来源。选择新版后先查看增删、同编号身份冲突与字段变化，再决定是否继续。换库、换协议或缺失共同身份时，改用单独导入。兼容性沿用呈现方案的结构指纹或至少两个且覆盖较小快照一半的同身份记录。上游没有稳定库标识，匹配无法认证来源。DSH 正文变化可能仍属同一记录，须核对文件。

确认后保留有效范围名、匹配的手工坐标和画布镜头。删除或身份不符的项不再占用原位置，图章不足两项则解除，空范围移除。历史、筛选和局部阅读重置。取消时不更改已导入的资料或图谱。缺项可能来自导出范围变化。页面重载后仍须重导。

来源回查沿快照内明确记录的引用查找，列出每个可达来源的一条最短路径。同一材料不同登记分别保留。DSH 摘录、根据来源、回答引用与 Core 原件登记、原话出处分别标明。引用不表示已获原件或认可其内容。仅显示文字，没有自动连接宿主或访问原件。

## 0.7.1 更新

自由画布沿用疑问主图的理解线投影。计数包含投影并标出数量。展开疑问详情中的“理解线关系 · 回查原端点”，可把两条理解线加入画布。两端都在场时，原边取代投影。撤销不会删除来源记录。导入范围的标签在屏幕上避让，远览与概览优先地标。比较区会显示判断方面和 DSH 用据备注。

保存前会检查能否在当前来源集合中恢复。避免重复导入相同快照，如遇歧义请保留当前窗口，在另一窗口用单份来源重新组织，勿直接清除未保存的编排。以下各轮描述记录了能力的演进。

打开 dist/Atlas-自由画布.html，点顶栏「导入」并选择 JSON，或拖入一个 JSON 文件。导入成功后直接进入该来源的经典图谱，可搜索、原位展开、阅读，再点「＋ 加入自由画布」；也能在自由画布中按资料源与导出标签选择范围。**刷新或点「清除」后必须重新导入。** 当前网页仅在内存处理真实文件，私人文本、记录 ID、文件名、布局和撤销历史不写浏览器持久存储。内置合成演示布局独立保留，本地会话可在另一张仅内存的画布混排。无联网、无上传、无写回、不自动访问文件所指向的原件。

## 支持一：DSH Atlas v1 原生 graph-data.json

已核对公开上游 [export.mjs](https://github.com/3xzn/dsh-inquiry/blob/05f611525a33da61e9ca2115c7d9279a4a74b28b/examples/atlas/export.mjs)、[curate.mjs](https://github.com/3xzn/dsh-inquiry/blob/05f611525a33da61e9ca2115c7d9279a4a74b28b/examples/atlas/curate.mjs)、[library.js](https://github.com/3xzn/dsh-inquiry/blob/05f611525a33da61e9ca2115c7d9279a4a74b28b/library.js)。DSH 2.0.3 的 openLibrary(path,{snapshot:true}) 以只读方式从 v6 或正式 v7 固定读取切面，collect 按疑问范围读取理解线和引用根据；graph-data.json 是紧凑投影，不是完整学习库。

在自己已安装的问学插件所在目录运行（Node.js 24+）：

~~~powershell
node examples/atlas/export.mjs --db "F:/your/learn.db" --domain "哲学" --max 100 --out "./atlas-philosophy-private"
~~~

路径/领域是占位示例，请换成自己的本机实际输入；输出目录须不存在。可按需要换用 --sessionId、--setId、--query 等已有选项。打开产出的 **graph-data.json**；已有 raw 或 curate 成品不必重新导出。

- questions[].id/text/quote/intent/open/tags/source/session：保留疑问原编号、文本、原话摘录、意向、未决、导出标签、来源类型和会话别名。DSH 的 he_asked（登记为本人发问）及 reconstructed（提炼候选，未确认）按原值区分，不冒充 Core actor/role。
- lines[].id/answer/status/reason/result/open/grounds：保留理解线编号、回答引用、连接、结果、未决、线状态和用据。回答 ID **不是回答全文**，原话是已有摘录；文件未给出原件版本、完整原会话、独立本人判断事件，不补造。confirmed 等线状态不等于本人报告解开。
- grounds[]：依据原编号、正文、来源描述和状态；显式所属关系 explains 显示为“回应”（同时保留原词），uses 和线间关系引用的真实端点保留；不把同一疑问的不同理解线合并。默认疑问主图仅把已有 line 关系绘制到导出明示的所属疑问端点；关系图层、原角色、原 fromLine/toLine 和注记不变，疑问详情「理解线关系 · 回查原端点」可以进入两条原始理解线。在扩展的内容视图中，如果两个真实线端点在场，就直接绘制原关系而非投影；不向 V.edges 添加新的疑问关系。
- relations 中的 via_answer 依据上游文档是经回答的候选推回，另入候选层；hints 候选层、editorial.links Agent 编注层默认关闭。上游自动显示组及 Agent 改写标题/主题单独保留原值，不覆盖疑问，不当作确认分类或确证边。导出标签本身可能含宿主推断，故明确称“导出标签”而非登记子领域。
- more:true 标明部分范围，未导出的对象不自动补回。这个格式没有完整尝试/材料/反馈状态，即使原库有也不凭空恢复。DSH 默认完整展示该导出范围内全部疑问（最多 300），按上游显式疑问端点投影理解线关系，不按节点插入顺序截断。候选默认关闭。点击「＋ 内容对象」按疑问、理解线、根据等优先级显示最多 300 个主/内容对象，焦点及其直接邻域可额外加入；被省略对象标“部分范围”，全部对象仍可搜索、查看局部及加入自由画布。Core 大快照也按主对象优先级取样，未超上限的快照保留全量呈现。
- sample:true 是上游合成示例，明确标为合成。本地导入其它文件不意味着其内容已获身份认证。

## 支持二：Inquiry Core 0.6 官方 snapshot(port) 返回值

依据 [协议 0.6](https://github.com/3xzn/inquiry-core/blob/5e02bebdf979cc51fd9fc3db0cb42d320b0c3af5/design/%E5%8D%8F%E8%AE%AE.md)、[snapshot.js](https://github.com/3xzn/inquiry-core/blob/5e02bebdf979cc51fd9fc3db0cb42d320b0c3af5/core/service/snapshot.js)、[project.js](https://github.com/3xzn/inquiry-core/blob/5e02bebdf979cc51fd9fc3db0cb42d320b0c3af5/core/domain/project.js) 及 schema.js。Core 0.6.0-dev.7 官方 snapshot(port,{through,limit}) 返回 {through,items,heads,statements}。本版直接导入这个原生 JSON，校验每条事件 v="0.6"（空快照无事件版本不可核实）、序号、署名资格、参数、引用完整性，复用上游原样核验及投影算法，核对固定上界 heads/statements，不发明新的交换格式。vendor/core-v06 中三个 Apache-2.0 文件为指定公开提交原文；浏览器仅包含纯校验/投影，不含 store、授权连接和任何真实端口。

有权读取整个范围的**可信宿主**已取得官方授权只读端口时，可把 await snapshot(port) 的返回值保存为新 JSON 文件。本包 tools/export-core-snapshot.mjs 提供最小宿主辅助函数，不打开库、不签发授权、不扫描磁盘，不把端口交网页：

~~~js
import * as core from 'inquiry-core';
import { exportCoreSnapshot } from './tools/export-core-snapshot.mjs';
// authorizedReadPort 必须来自可信宿主已有授权，不能来自模型或网页。
await exportCoreSnapshot({core, port: authorizedReadPort, output:'./my-local-snapshot.json'});
~~~

选择该文件。Atlas 原样保留 record ID、seq、actor、role、via、writer、提交时间、say 正文、origin 来源版本及局部、pin 原件登记、尝试、解释、根据、条件以及判断/修订记录。understand 与 endorse 及末笔 clear 独立；官方投影 historical、missing、issues、review、unknown 等原字段可展开查看。只对署名 owner 的现行非复核明确 resolution 标“本人报告已解开”，不拿理解或认可替代解答报告。未知扩展词保留，无自动同题合并。Core 原生 snapshot 没有登记领域分类，本版绝不按正文编子领域；远览以实际 pin/材料地标及相对已有非来源关系较多的原问题退化显示。原件 pin 仅为登记引用；原文未随快照提供时不从外部查找。

快照结构/投影一致性不能证明身份认证、来源可信或权限。可信宿主应遵守上游读权边界，缺少整个范围读取权时不得向网页发出未裁剪快照。当前仅支持完整固定切面，不支持部分 read 页或未知版本，不直接打开私人 SQLite、自动连接生产宿主、增量/实时同步、跨库交换和授权裁剪。

## 安全边界与开销

- 仅选择 JSON（UTF-8/BOM；本轮 8 MiB、3000 对象、22000 关系限制），拒绝未知版本、重复 ID、缺失端点、Core 投影不一致。整体拒绝时原视图不改变，不会半导入。
- 不同来源即使原 ID 相同也不合并。内部图谱键按文件会话隔离，原记录 ID 原样显示可核对。无跨源语义边；不生成进口记录的自动派生关系，原演示派生层保留。候选、编注默认关闭，私人会话不新建编注。
- 文件、文件名、原文本、编号、布局和撤销历史均在当前页面内存；CSP 禁止 connect、外部脚本、表单提交，导入文字转义，字符串不会触发加载。刷新/清除后需重新导入，原有演示布局恢复。真正数万对象性能未做基准。
- DSH v1 不含 host /v1/source 实时回查所需会话原件，也可能没有原始事件和独立判断；本轮尚无 DSH/Codex/第二读者自动读取按钮或生产宿主适配，该页不负责创建或授权私人库。请在本机用已有导出路径，不必上传私人文件给我们。

## 上游验收的真实结构输入（不是内置 demo）

test-data 只有可处置的**测试记录文字**，不含用户私人内容。tools/generate-upstream-test-exports.mjs 通过真正的公开 DSH openMemory 在临时 v6 库写入测试记录，调用 Core 官方 migrateLive 迁到 v7，再运行上游**--db** export.mjs 和 curate.mjs；导出前后数据库 SHA-256 不变，付诸浏览器的是独立 JSON 文件而非硬编码 Atlas fixture。另外通过官方 Core openCore、授权的独立测试 read port、snapshot(每页2条) 取得18个原生事件及固定上界投影。脚本结束清除临时数据库。第三方协议和生成器提交、输入文件哈希记录在 test-data/PROVENANCE.json，实际生成日志为 upstream-generation.log。

复现（仅在一次性测试目录写记录，不读取你的现有库）：

~~~powershell
$env:DSH_INQUIRY_DIR = "C:/public-checkouts/dsh-inquiry"
$env:INQUIRY_CORE_DIR = "C:/public-checkouts/inquiry-core"
node tools/generate-upstream-test-exports.mjs
~~~

公开版本：DSH 05f611525a33da61e9ca2115c7d9279a4a74b28b；Core 5e02bebdf979cc51fd9fc3db0cb42d320b0c3af5。无需重新生成就可以用随包外部 JSON 复跑测试。本轮没有将个人实际数据作为测试内容；真正个人资料兼容性待你在本机选择授权文件做复验。测试路径证明适配的是两个真实上游的实际产物，而不是只与自身合成格式匹配。


## 第六轮：真实密度阅读
仅在导入的经典/局部图谱启用屏幕空间排版。名称由原记录文字直接截断/换行，不是生成分类或摘要；默认优先疑问，密集时可暂时隐藏理解线名称，原方形节点和记录边保留。悬停、选中、搜索、实际路径聚焦优先原名和相邻关系，淡化无关背景；点击真实节点可打开原位卡片（远览时如原版须放大后恢复）或原记录详情。灰色标题引线不是语义关系。已有世界坐标、原始 ID、关系图层与原件来源完全不因标签移动而改变。真实数据全库检索、原生校验与隔离、只在内存处理、刷新与清除释放仍保持。自由画布保留第四轮语义层级和可逆编辑，本轮没有替换自由画布详细标签机制。


## 第六轮兼容修复 0.6.1
选中记录打开抽屉时，若字体和可用空间使地图的高亮关系类型标注全部无法放置，Atlas 先优先保住焦点标题，给一条明确关系的类型重排让位。仍无安全位置时，在抽屉标题栏下方直接列出对应实际高亮边的方向、类型与另一端，保留真实边 ID、端点和层级信息，不把未显示的类型误记成地图标注。恢复空余空间后自动回到正常图内标注。当选中记录清除、关闭或换源，摘要也清除。零存储、零联网、只读不变。


## 第七轮 0.7.0：只读快照与可携带呈现方案分离
导入本地快照后，使用顶部「保存方案」显式下载呈现数据（只包含原记录键、结构/身份散列及布局元数据）。不包含正文与自由文本名称，不写浏览器持久存储。刷新/清除依然释放全部私人原始内容与呈现状态。要恢复时先再次导入对应 DSH Atlas v1/Core 0.6 文件，再选择「恢复方案」；可跨文件导入顺序匹配，在预览结构一致/部分兼容、记录增删与冲突后确认应用。不同/歧义来源、坏格式、校验失败不改变当前布局。详见 README 第七轮格式、兼容性与限制。
