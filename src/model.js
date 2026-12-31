/* Atlas Demo: a deterministic, synthetic, read-only presentation model.
   No production Core credentials, library paths, personal records or network calls. */
(function(root){
'use strict';
const MAX_SEQ=80;
const KIND={experience:'原话 / 经历',intent:'意向',reason:'理由',intervention:'介入',application:'应用',adoption:'采纳',judgment:'本人判断',amendment:'修订',question:'问题',difficulty:'困惑',attempt:'尝试',account:'解释',ground:'根据',use:'选据方式',material:'材料',resolution:'解答报告',guidance:'教学建议',case:'教学案例',synthesis:'总括',claim:'学术主张',annotation:'编注'};
const ROLE={judgeTarget:'判断对象',judgeAspect:'判断方面',judgePrev:'前次判断',amends:'更正原记录',replacement:'替代记录',amendPrev:'前次修订',from:'起点',to:'终点',quoted_from:'引自',follows:'接续',supersedes:'修订',via_answer:'经回答候选',contrasts:'对照',agent_hint:'Agent 编注',responds:'回应',basis:'根据',connection:'连接',result:'结论',settles:'报告解开',uses:'采用',about:'谈及',promptedBy:'由此发生',continues:'继续追究',reframes:'改问',sameQuestion:'同题主张',evidence:'来源',challenges:'提出异议',dependsOn:'依赖',requiresJudgment:'依赖判断',precedes:'活动先后',scope:'适用范围',related:'关联',sharedBasis:'共用根据',candidate:'候选线索',editorial:'编注关联',revision:'修订'};
const LAYERS={recorded:'记录关系',derived:'派生关系',candidate:'候选线索',editorial:'编注关系'};
const source=(title,edition,loc,excerpt,origin='合成示例')=>({title,edition,loc,excerpt,origin});
const N=(id,kind,title,extra={})=>({id,kind,title,topic:'数学',role:'agent',author:'示例助手',text:title,seq:1,entry:'DSH',status:'',...extra});
const E=(from,to,role,note='',layer='recorded',seq=1)=>({id:[from,to,role,seq].join(':'),from,to,role,note,layer,seq});
function personal(){
 const nodes=[
 N('p-q-proof','question','为什么这个因式分解成立？',{role:'owner',author:'示例学习者',seq:2,topic:'数学 · 分离法',entry:'DSH',text:'我能够展开平方，但想确认这一改写到底在哪一步成立。',source:source('DSH 求索记录','会话 A · 第 1 轮','本人原话','为什么这个因式分解成立？')}),
 N('p-q-idea','question','如何想到补出那个平方？',{role:'owner',author:'示例学习者',seq:5,topic:'数学 · 分离法',entry:'Codex',status:'open',text:'验证恒等式之后，我想追问构造的 idea 从哪里来。',source:source('Codex 求索记录','会话 B · 第 1 轮','本人原话','如何想到补出那个平方？')}),
 N('p-q-range','question','换掉系数，方法还何时成立？',{role:'owner',author:'示例学习者',seq:12,topic:'数学 · 分离法',status:'open',text:'把 4 改成任意正数，仍然能在有理系数中制造平方差吗？'}),
 N('p-attempt','attempt','从目标形式反推交叉项',{role:'owner',author:'示例学习者',seq:7,topic:'数学 · 分离法',text:'想得到 A² − B²，于是先试着凑成平方；但还不知道怎样决定 B。',source:source('Codex 求索记录','会话 B · 第 2 轮','尝试','想得到 A² − B²。')}),
 N('p-g-diff','ground','平方差恒等式',{seq:3,topic:'数学 · 分离法',text:'A² − B² = (A+B)(A−B)。需要核对 A、B 的定义及系数域。'}),
 N('p-g-cross','ground','补项与交叉项的系数',{seq:8,topic:'数学 · 分离法',text:'(a²+2b²)² = a⁴+4a²b²+4b⁴。额外引入的交叉项恰是 (2ab)²。'}),
 N('p-a-proof','account','证明：直接展开并分解',{seq:4,topic:'数学 · 分离法',text:'a⁴+4b⁴ = (a²+2b²)² − (2ab)²，再使用平方差恒等式。该解释回答等式成立的理由。',source:source('DSH 求索记录','会话 A · 第 1 轮','助手回复','直接展开右边即可验证。')}),
 N('p-a-idea','account','构造策略：从乘积目标逆向思考',{seq:9,topic:'数学 · 分离法',text:'目标是乘积，先寻找平方差表示。选择补项，使展开时出现的交叉项自身成为一个平方。这解释构造动机，而不只是验证。'}),
 N('p-a-alt','account','另一解释：对称性与配平',{seq:10,topic:'数学 · 分离法',text:'观察两个纯四次项的对称形式，尝试通过对称二次式的乘积进行配平；比较系数得到交叉项条件。'}),
 N('p-res-proof','resolution','本人报告：恒等式已想通',{role:'owner',author:'示例学习者',seq:6,topic:'数学 · 分离法',text:'我已经弄清等式为什么成立，但这不回答我对于构造动机的疑问。'}),
 N('p-q-sound','question','两根弦为什么会忽强忽弱？',{role:'owner',author:'示例学习者',seq:13,topic:'物理 · 声学',entry:'第二读者',status:'open',text:'调琴时两个频率接近的声音叠加，为什么响度呈现周期变化？'}),
 N('p-g-wave','ground','三角恒等式与频率差',{seq:14,topic:'物理 · 声学',text:'cos u + cos v = 2 cos((u+v)/2)cos((u−v)/2)。'}),
 N('p-a-wave','account','拍频来自两个波的叠加',{seq:15,topic:'物理 · 声学',text:'和差化积将快速振荡与慢变化包络分离。包络大小的周期受频率差控制。'}),
 N('p-q-spectrum','question','补零能提高真实频率分辨率吗？',{role:'owner',author:'示例学习者',seq:18,topic:'物理 · 声学',entry:'Codex',status:'open'}),
 N('p-g-window','ground','有限观测时间',{seq:19,topic:'物理 · 声学',text:'补零产生更密的频率采样栅格，但没有增加原始观测时间，不能直接替代真实分辨能力。'}),
 N('p-a-spectrum','account','区分频谱采样与观测信息',{seq:20,topic:'物理 · 声学',text:'应区分频域插值和观测信息增加。对具体信号，需要说明窗、噪声和估计模型。'}),
 N('p-book-r1','material','《雨后的窗》· 合成原文 v1',{role:'provider',author:'合成材料库',seq:21,topic:'文学 · 解释',entry:'第二读者',source:source('《雨后的窗》（虚构）','v1','第 2 页末句','雨停了，他仍坐在窗前。'),text:'雨停了，他仍坐在窗前。前页没有明确说他正在等待谁。'}),
 N('p-book-r2','material','《雨后的窗》· 合成原文 v2',{role:'provider',author:'合成材料库',seq:40,topic:'文学 · 解释',entry:'第二读者',source:source('《雨后的窗》（虚构）','v2','第 2 页末句','雨停了，他起身离开窗前。'),text:'雨停了，他起身离开窗前。此为合成修订版，与 v1 不可自动互换。'}),
 N('p-q-time','question','哪句话说明他何时离开？',{role:'owner',author:'示例学习者',seq:22,topic:'文学 · 解释',entry:'第二读者',text:'我想知道离开的时间由哪句话表达。'}),
 N('p-q-motive','question','为什么人物会离开或等待？',{role:'owner',author:'示例学习者',seq:23,topic:'文学 · 解释',entry:'第二读者',status:'open',text:'如果解释声称他在等待，到底有什么根据？'}),
 N('p-use-last','use','只取结尾一句作为解释依据',{seq:24,topic:'文学 · 解释',entry:'第二读者',text:'选用“仍坐在窗前”支持时间与动机两个方面；这项选据本身可单独被理解或反对。'}),
 N('p-a-novel','account','同一解释同时回应时间与动机',{seq:25,topic:'文学 · 解释',entry:'Codex',text:'最后一句说明人物一直坐到雨停；助手推测他可能在等人。后一个推断仍需要更多证据。'}),
 N('p-res-time','resolution','本人报告：时间这一问已解开',{role:'owner',author:'示例学习者',seq:27,topic:'文学 · 解释',entry:'DSH',text:'时间这一问我想通了，但单凭“仍”字不能证明他在等人。'}),
 N('p-guide','guidance','在选据遭反对时复读上文',{seq:30,topic:'文学 · 解释',entry:'DSH',text:'如果本人仍反对仅以末句支持动机，应先回看前文寻找更充分的证据。',dependsJudgment:'j-objection'}),
 N('p-a-counter','account','动机的另一解释：也可能只是发呆',{seq:32,topic:'文学 · 解释',entry:'Codex',text:'“仍”只表达动作延续，并不能单独区分等待、发呆等多种解释。'}),
 N('p-q-source','question','怎样区分一个文本的词义与解释者的选择？',{role:'owner',author:'示例学习者',seq:34,topic:'哲学 · 认识',status:'open',text:'想区分材料自身、选据方式和解释者提出的主张。'}),
 N('p-g-old','ground','旧判据：只看显著程度',{seq:35,topic:'哲学 · 认识',text:'旧主张：显著信息就是最重要的根据。引用时需注意适用场合。'}),
 N('p-g-new','ground','新判据：区分竞争解释的能力',{seq:43,topic:'哲学 · 认识',text:'一个根据的力量取决于它能否区分可行的竞争解释。此为修订后的示例主张。'}),
 N('p-a-criterion','account','基于旧判据得到的推论',{seq:36,topic:'哲学 · 认识',text:'按照旧判据，将末句的显著性作为解释动机的决定性依据。现在需要复核。'}),
 N('p-q-new','question','什么使一个问题真正出现？',{role:'owner',author:'示例学习者',seq:50,topic:'哲学 · 认识',text:'当事人先感到不对劲、随后才形成明确问题。',status:'open',source:source('独立求索记录','会话 D','本人原话','什么使一个问题真正出现？')}),
 N('p-case','case','一次短提示有效的教学案例',{seq:31,topic:'数学 · 分离法',role:'agent',text:'在本人已选择因式分解目标后，提示检查额外交叉项；本人继续尝试。不能据此规定所有任务都只用提示。'}),
 N('p-syn','synthesis','跨领域：区分结果与生成条件',{seq:53,topic:'哲学 · 认识',role:'agent',text:'分离法中构造的生成条件与文学中的选据理由并非同一对象，但都提示我们仅知结论不能替代对根据与作用的追究。'})
 ];
 const edges=[
 E('p-a-proof','p-q-proof','responds','验证恒等式', 'recorded',4),E('p-a-proof','p-g-diff','basis','使用平方差','recorded',4),E('p-res-proof','p-q-proof','settles','本人明确报告','recorded',6),E('p-q-proof','p-q-idea','continues','之后追究构造动机','recorded',5),E('p-attempt','p-q-idea','about','本人尝试','recorded',7),E('p-a-idea','p-q-idea','responds','构造动机','recorded',9),E('p-a-idea','p-g-cross','basis','补项约束','recorded',9),E('p-a-idea','p-attempt','basis','接续本人尝试','recorded',9),E('p-a-alt','p-q-idea','responds','另一条策略','recorded',10),E('p-a-alt','p-g-cross','basis','配平系数','recorded',10),E('p-q-idea','p-q-range','reframes','改变问题的条件','recorded',12),E('p-a-wave','p-q-sound','responds','拍频的解释','recorded',15),E('p-a-wave','p-g-wave','basis','和差化积','recorded',15),E('p-q-sound','p-q-spectrum','continues','转向频谱观测','recorded',18),E('p-a-spectrum','p-q-spectrum','responds','观测与插值','recorded',20),E('p-a-spectrum','p-g-window','basis','观测时间','recorded',20),E('p-use-last','p-book-r1','evidence','原文 v1 末句','recorded',24),E('p-a-novel','p-q-time','responds','时间问题','recorded',25),E('p-a-novel','p-q-motive','responds','动机问题','recorded',25),E('p-a-novel','p-use-last','basis','选据方式','recorded',25),E('p-res-time','p-q-time','settles','只报告时间这问','recorded',27),E('p-guide','p-use-last','scope','选据异议','recorded',30),E('p-a-counter','p-q-motive','responds','另一可能','recorded',32),E('p-a-counter','p-use-last','challenges','单一根据不足','recorded',32),E('p-q-motive','p-q-source','reframes','进一步关注选据','recorded',34),E('p-a-criterion','p-g-old','dependsOn','显著性判据','recorded',36),E('p-g-new','p-g-old','revision','修订为区分能力','recorded',43),E('p-syn','p-q-idea','basis','数学对象','recorded',53),E('p-syn','p-q-source','basis','解释的根据','recorded',53),E('p-case','p-attempt','about','提示前的本人尝试','recorded',31),E('p-q-idea','p-q-sound','candidate','都涉及将复杂现象分解，待本人核查','candidate',20),E('p-q-source','p-q-new','candidate','可能都与问题的发生有关，尚无明确接续','candidate',50)
 ];
 const events=[
 {id:'j-proof',seq:5,type:'judge',target:'p-a-proof',aspect:null,axis:'understand',value:'yes',author:'示例学习者'},
 {id:'j-understand',seq:26,type:'judge',target:'p-a-novel',aspect:null,axis:'understand',value:'yes',author:'示例学习者'},
 {id:'j-objection',seq:28,type:'judge',target:'p-use-last',aspect:null,axis:'endorse',value:'no',author:'示例学习者'},
 {id:'j-cleared',seq:45,type:'judge',target:'p-use-last',aspect:null,axis:'endorse',value:'clear',prev:'j-objection',author:'示例学习者'},
 {id:'rev-ground',seq:43,type:'amend',target:'p-g-old',replacement:'p-g-new',author:'示例助手'}
 ];
 return {id:'personal',title:'个人求索 · 合成资料',description:'36 项左右的合成个人学习记录，跨 DSH、Codex 与第二读者模拟入口。',kind:'personal',synthetic:true,nodes,edges,events,version:'demo-personal-1',excluded:true};
}
// Explicitly authored synthetic curriculum index. These are demo material
// subjects, not inferred academic taxonomies, imported papers or open problems.
const DEMO_INDEX={
 '线性代数':[['谱与二次型','Rayleigh 商|特征值|二次型'],['空间映射','向量空间|线性映射|矩阵秩'],['分解与内积','正交分解|奇异值分解|内积空间'],['线性方程','线性方程组']],
 '分析学':[['极限连续','数列极限|函数极限|连续函数'],['微分积分','一元微分|多元微分|黎曼积分'],['级数收敛','数项级数|一致收敛|傅里叶级数'],['测度积分','勒贝格积分']],
 '数论':[['整数算术','整除与素数|同余方程|剩余类'],['代数数论','代数整数|二次域|理想分解'],['解析数论','素数分布|算术函数|狄利克雷级数'],['丢番图','整数方程']],
 '拓扑':[['点集拓扑','开集与闭集|连续映射|紧致性'],['空间性质','连通性|分离公理|度量空间'],['代数拓扑','基本群|覆盖空间|同调群'],['流形','拓扑流形']],
 '概率论':[['概率基础','事件与测度|条件概率|随机变量'],['分布期望','概率分布|数学期望|联合分布'],['极限定理','大数定律|中心极限定理|依概率收敛'],['随机过程','马尔可夫链']],
 '动力系统':[['基本动力','不动点|轨道|稳定性'],['连续系统','相空间|线性系统|周期轨道'],['离散混沌','迭代映射|分岔|混沌'],['测度动力','遍历性']],
 '几何':[['欧氏几何','向量与距离|角与投影|仿射空间'],['微分几何','曲线曲率|曲面|测地线'],['黎曼几何','度量张量|联络|曲率张量'],['几何结构','等距映射']],
 '离散数学':[['集合逻辑','集合运算|命题逻辑|关系'],['组合计数','排列组合|生成函数|递推关系'],['图论','连通图|树|匹配'],['离散结构','偏序集']],
 '数值分析':[['误差稳定','舍入误差|条件数|稳定性'],['近似计算','插值|数值积分|逼近'],['数值求解','迭代法|线性方程求解|常微分方程'],['优化','梯度方法']],
 '逻辑':[['命题逻辑','命题演算|真值表|形式证明'],['谓词逻辑','量词|一阶语言|模型'],['证明理论','自然演绎|一致性|完备性'],['计算逻辑','可判定性']]
};
const DEMO_QUESTIONS={
 '分析学':['怎样用 ε-N 定义证明数列收敛？','函数极限与数列极限如何联系？','连续函数为何需要局部控制？','导数与局部线性近似如何联系？','偏导存在是否保证可微？','何时能用黎曼和刻画积分？','如何判定正项级数收敛？','逐点收敛与一致收敛有什么区别？','傅里叶级数何时收敛？','勒贝格积分如何处理可测函数？'],
 '数论':['整除与最大公因数如何联系？','何时线性同余方程有解？','中国剩余定理的条件是什么？','代数整数如何定义？','二次域的整数环有什么特殊性？','理想分解与元素分解有何区别？','如何描述素数的分布？','乘法算术函数有何结构？','狄利克雷级数的收敛域如何确定？','整数方程的局部条件是否充分？'],
 '拓扑':['开集定义如何决定拓扑？','连续性为何可用原像定义？','紧致与序列性质如何联系？','道路连通与连通有何区别？','Hausdorff 条件具有什么作用？','度量怎样诱导拓扑？','基本群如何区分空间？','覆盖空间有哪些局部性质？','同调群刻画什么拓扑信息？','流形为何需要局部坐标？'],
 '概率论':['概率测度满足哪些公理？','条件概率如何改变样本空间？','随机变量为何是可测函数？','分布函数如何确定分布？','何时数学期望存在？','独立性如何反映在联合分布中？','大数定律的假设是什么？','中心极限定理解释了什么？','依概率收敛与几乎处处收敛有何区别？','马尔可夫性质究竟意味着什么？']
};
function demoFacet(topic,i){
 const rows=DEMO_INDEX[topic].flatMap(([group,subjects])=>subjects.split('|').map(subject=>({group,subject})));
 const f=rows[i];return {...f,kind:'authored-synthetic-classification',topic,ordinal:i+1}
}
function catalog(){
 const topics=['线性代数','分析学','数论','拓扑','概率论','动力系统','几何','离散数学','数值分析','逻辑'];
 const nodes=[],edges=[],events=[];
 for(let d=1;d<=100;d++){
  const ds=String(d).padStart(3,'0'), topic=topics[(d-1)%10], mid='c-src-'+ds, i=Math.floor((d-1)/10),facet=demoFacet(topic,i),materialTitle='合成研究讲义 '+ds+' · '+facet.subject;
  nodes.push(N(mid,'material',materialTitle,{facet,role:'provider',author:'虚构资料提供者',entry:'学术目录',topic,seq:1,source:source(materialTitle,'r1','索引位置','这是专门生成的虚构材料，不是真实论文。','合成目录'),text:'合成讲义主题：'+facet.subject+'；登记分类：'+facet.group+'。仅供 Atlas 演示，没有真实出版物、作者或 DOI。'}));
  for(let j=1;j<=10;j++){
   const n=(d-1)*10+j,id='c-q-'+String(n).padStart(4,'0');
   const exemplar=DEMO_QUESTIONS[topic]?.[i]||'关于'+facet.subject+'，需要明确哪些定义与假设？';
   const practice=['核心定义或结论是什么？','需要哪些前置概念？','有什么最简单的例子？','改变假设会发生什么？','怎样检验相关推导？','有哪些反例或适用边界？','与相邻概念怎样区分？','如何检验对它的理解？'];
   const duplicate=(j===1?'给定假设下结论何时成立？':j===2?exemplar:facet.subject+'：'+practice[j-3]);
   nodes.push(N(id,'question',duplicate,{facet,demoRepresentative:j===2,role:'agent',author:'合成目录整理者',entry:'学术目录',topic,seq:2+(n%18),status:j%3===0?'open':'',text:j===1?'此问题措辞在不同虚构材料中故意重复。假设、对象与范围需分别查证。':'合成研习问法；登记主题：'+facet.subject+'。用于演示地图和来源回查，不代表真实未解决的数学问题，也没有在此虚构解释。',source:source(materialTitle,'r1','问题 '+j,'虚构问题的登记位置','合成目录'),cite:mid}));
   edges.push(E(id,mid,'evidence','登记在合成材料位置 '+j,'recorded',2+(n%18)));
  }
 }
 // A deliberately rich dossier with multiple authors' claims and separate versions.
 const replace=(id,obj)=>Object.assign(nodes.find(n=>n.id===id),obj);
 replace('c-q-0001',{demoRepresentative:true,landmarkLabel:'Rayleigh 商上界',title:'对称矩阵的 Rayleigh 商上界是什么？',text:'在给定实对称矩阵 A 的条件下，对非零向量 x，二次型比值 xᵀAx / xᵀx 的上界是什么？这是基础数学例题，不是公开未解猜想。',topic:'线性代数',status:'',seq:3});
 replace('c-q-0002',{demoRepresentative:false,title:'怎样从极值问题想到特征向量？',topic:'线性代数',text:'希望解释构造动机和适用条件，不只是计算 C。',status:'open'});
 replace('c-q-0003',{title:'约束改变后极值方法仍适用吗？',topic:'线性代数',status:'open'});
 nodes.push(N('c-a-rayleigh','account','实对称情形的特征值解释',{topic:'线性代数',seq:24,entry:'学术目录',author:'合成整理者 A',text:'在实对称矩阵的正交特征分解条件下，Rayleigh 商为特征值的加权平均，最大值为最大特征值。此为演示解释。'}));
 nodes.push(N('c-g-spectral','ground','实对称矩阵正交对角化',{topic:'线性代数',seq:21,entry:'学术目录',author:'合成整理者 A',text:'谱定理的实对称假设在这里不可省略。'}));
 nodes.push(N('c-claim-solved','claim','主张：实对称情形已有明确结论',{topic:'线性代数',seq:25,entry:'学术目录',author:'合成整理者 A',text:'该主张只在明确实对称、非零向量的条件下成立；这是有范围的演示状态主张。'}));
 nodes.push(N('c-claim-caution','claim','异议：不能推广至任意非对称矩阵',{topic:'线性代数',seq:28,entry:'学术目录',author:'合成整理者 B（模拟署名）',text:'如果去除实对称条件，直接使用最大特征值的说法需要重新审查。'}));
 nodes.push(N('c-src-001-v2','material','合成研究讲义 001 · Rayleigh 商 · r2',{facet:demoFacet('线性代数',0),role:'provider',author:'虚构资料提供者',topic:'线性代数',seq:31,entry:'学术目录',source:source('合成研究讲义 001 · Rayleigh 商','r2','问题 1','补充实对称的适用条件','合成目录'),text:'虚构修订版补充了假设。与原件 r1 分别定位。'}));
 nodes.push(N('c-claim-old','claim','旧整理：假设可能可以省略',{topic:'线性代数',seq:22,entry:'学术目录',author:'合成整理者 A',text:'用于演示旧主张被修订，不是推荐的数学结论。'}));
 nodes.push(N('c-claim-new','claim','更正：必须核对对称性假设',{topic:'线性代数',seq:33,entry:'学术目录',author:'合成整理者 A',text:'区分原问题与修改假设后的新问题。'}));
 nodes.push(N('c-syn','synthesis','依赖旧主张的综述',{topic:'线性代数',seq:23,entry:'学术目录',author:'合成整理者 A',text:'用于展示原主张更正后综述需复核。'}));
 edges.push(E('c-a-rayleigh','c-q-0001','responds','在实对称条件下','recorded',24),E('c-a-rayleigh','c-g-spectral','basis','谱定理','recorded',24),E('c-claim-solved','c-q-0001','about','有明确范围的状态主张','recorded',25),E('c-claim-solved','c-a-rayleigh','basis','解释','recorded',25),E('c-claim-caution','c-claim-solved','challenges','假设边界','recorded',28),E('c-q-0001','c-q-0002','continues','从结果走向生成动机','recorded',24),E('c-q-0002','c-q-0003','reframes','改变约束','recorded',25),E('c-q-0001','c-src-001-v2','evidence','另有修订版来源','recorded',31),E('c-syn','c-claim-old','dependsOn','实际依赖','recorded',23),E('c-claim-new','c-claim-old','revision','修订','recorded',33),E('c-q-0011','c-q-0021','sameQuestion','整理者提出候选同题主张，保留独立问法','recorded',22));
 events.push({id:'rev-c',seq:33,type:'amend',target:'c-claim-old',replacement:'c-claim-new',author:'合成整理者 A'});
 return {id:'catalog',title:'学术问题库 · 1000 问合成试验',description:'100 份虚构材料、1000 条彼此独立问法、一个细致的数学示例档案。合成署名不表示真实多人协作。',kind:'catalog',synthetic:true,version:'demo-catalog-1',nodes,edges,events,excluded:false};
}
function read(data,{through=MAX_SEQ,allowed=null}={}){
 if(data.localImport)return data.importView;
 through=Math.min(through,data.maxThrough??MAX_SEQ);
 let nodes=data.nodes.filter(n=>n.seq<=through&&(!allowed||allowed.has(n.id))).map(n=>({...n}));
 const ids=new Set(nodes.map(n=>n.id));
 const edges=data.edges.filter(e=>e.seq<=through&&ids.has(e.from)&&ids.has(e.to));
 const events=data.events.filter(e=>e.seq<=through&&ids.has(e.target)&&(!e.aspect||ids.has(e.aspect))&&(!e.replacement||ids.has(e.replacement))).sort((a,b)=>a.seq-b.seq);
 const eventIds=new Set(events.map(e=>e.id));
 for(const n of nodes){if(n.cite&&!ids.has(n.cite))delete n.cite;if(n.dependsJudgment&&!eventIds.has(n.dependsJudgment)){n.dependencyOmitted=true;delete n.dependsJudgment}}
 const heads={}; const old=new Set();
 for(const e of events){if(e.type==='judge')heads[[e.target,e.aspect||'',e.axis].join('|')]=e;if(e.type==='amend')old.add(e.target);}
 const byId=new Map(nodes.map(n=>[n.id,n])); const state=new Map();
 // Deliberately a small demonstration projection, not the full Core specification.
 const active=new Set(Object.values(heads).filter(e=>e.value!=='clear').map(e=>e.id));
 const settled=new Set(),answered=new Set();
 for(const e of edges){
   if(e.role==='settles'&&byId.get(e.from)?.role==='owner')settled.add(e.to);
   if(e.role==='responds')answered.add(e.to);
 }
 for(const n of nodes)state.set(n.id,{historical:old.has(n.id),unknown:!!n.dependencyOmitted,review:!!n.dependsJudgment&&!active.has(n.dependsJudgment),resolved:settled.has(n.id),hasAccount:answered.has(n.id)});
 let changed=true;
 for(let pass=0;changed&&pass<nodes.length;pass++){
  changed=false;for(const e of edges)if(e.role==='dependsOn'&&(state.get(e.to)?.historical||state.get(e.to)?.review)&&!state.get(e.from).review){state.get(e.from).review=true;changed=true}
 }
 return {dataId:data.id,version:data.version,kind:data.kind,title:data.title,nodes,edges,events,heads,state,byId,through,partial:!!allowed||!!data.excluded||through<(data.maxThrough??MAX_SEQ)};
}
function search(view,params={}){
 const {query='',kind='',topic='',status=''}=params;
 const terms=query.trim().toLowerCase().split(/\s+/).filter(Boolean);
 return view.nodes.filter(n=>{
  const s=view.state.get(n.id), words=terms.length&&[n.id,n.title,n.text,n.kind,n.topic,n.author,n.entry,n.source?.title,n.source?.edition,n.source?.loc,n.recordId,n.source?.excerpt,n.tags?.join(' '),n.fields?.map(f=>f.value).join(' ')].filter(Boolean).join(' ').toLowerCase();
  return (!kind||n.kind===kind) && (!topic||n.topic===topic) && (!status||(status==='open'&&(n.status==='open'&&!s.resolved))||(status==='review'&&s.review)||(status==='resolved'&&s.resolved)||(status==='historical'&&s.historical)||(status==='missing'&&n.kind==='question'&&!s.hasAccount)) && terms.every(t=>words.includes(t));
 });
}
function related(view,id,layers=['recorded','derived']){
 return view.edges.filter(e=>layers.includes(e.layer)&&(e.from===id||e.to===id));
}
function derive(view){
 const a=view.edges.filter(e=>e.role==='responds'&&!view.byId.get(e.from)?.localImport&&!view.byId.get(e.to)?.localImport),by=new Map();
 for(const e of a){if(!by.has(e.from))by.set(e.from,[]);by.get(e.from).push(e.to)}
 const out=[];
 for(const [account,allQs] of by){const qs=[...new Set(allQs)].slice(0,20);for(let i=0;i<qs.length;i++)for(let j=i+1;j<qs.length;j++)out.push(E(qs[i],qs[j],'sharedBasis','同一解释：'+(view.byId.get(account)?.title||account),'derived'));}
 const byGround=new Map();
 for(const e of view.edges.filter(e=>e.role==='basis'&&!view.byId.get(e.from)?.localImport&&!view.byId.get(e.to)?.localImport)){
  if(!byGround.has(e.to))byGround.set(e.to,[]);
  byGround.get(e.to).push(...(by.get(e.from)||[]));
 }
 for(const [g,all] of byGround){const qs=[...new Set(all)].slice(0,20);for(let i=0;i<qs.length;i++)for(let j=i+1;j<qs.length;j++)out.push(E(qs[i],qs[j],'sharedBasis','共用根据：'+view.byId.get(g)?.title,'derived'))}
 return [...new Map(out.map(e=>[e.id,e])).values()];
}
function neighborhood(view,id,{layers=['recorded','derived'],depth=1,limit=48,extra=[]}={}){
 if(!view.byId.has(id))return {nodes:[],edges:[],truncated:false};
 const all=view.edges.concat(extra).filter(e=>layers.includes(e.layer)&&view.byId.has(e.from)&&view.byId.has(e.to));
 const keep=new Set([id]);let front=[id],truncated=false;
 for(let d=0;d<depth;d++){
  const next=[];for(const x of front) for(const e of all)if(e.from===x||e.to===x){let to=e.from===x?e.to:e.from;if(!keep.has(to)){if(keep.size>=limit){truncated=true;continue}keep.add(to);next.push(to)}}
  front=next;if(!front.length)break;
 }
 return {nodes:[...keep].map(k=>view.byId.get(k)),edges:all.filter(e=>keep.has(e.from)&&keep.has(e.to)),truncated};
}
function path(view,start,end,{layers=['recorded','derived'],extra=[],directed=false}={}){
 if(!view.byId.has(start)||!view.byId.has(end))return null;if(start===end)return {nodes:[start],edges:[]};
 const es=view.edges.concat(extra).filter(e=>layers.includes(e.layer)&&view.byId.has(e.from)&&view.byId.has(e.to));
 const adj=new Map();for(const e of es){if(!adj.has(e.from))adj.set(e.from,[]);adj.get(e.from).push({id:e.to,e});if(!directed){if(!adj.has(e.to))adj.set(e.to,[]);adj.get(e.to).push({id:e.from,e})}}
 let q=[start],prev=new Map([[start,null]]);
 for(let i=0;i<q.length;i++){const x=q[i];for(const a of adj.get(x)||[]){if(prev.has(a.id))continue;prev.set(a.id,{from:x,e:a.e});if(a.id===end){const ns=[end],ee=[];let c=end;while(c!==start){let z=prev.get(c);ee.unshift(z.e);ns.unshift(z.from);c=z.from}return {nodes:ns,edges:ee}}q.push(a.id)}}
 return null;
}
// Follow explicit recorded references within the selected import only.
// Each destination retains one shortest path. Never infer common sources by text.
function sourcePaths(view,start) {
 const first=view.byId.get(start);
 if(!first?.localImport)return [];
 const next=new Map(),roles=new Set(['basis','evidence','promptedBy','quoted_from','uses']);
 for(const e of view.edges){
   if(e.layer!=='recorded')continue;
   let from=e.from,to=e.to;
   if(e.role==='responds'&&view.byId.get(from)?.kind==='account'&&view.byId.get(to)?.kind==='question'){
     [from,to]=[to,from];
   }else if(!roles.has(e.role))continue;
   if(!next.has(from))next.set(from,[]);
   next.get(from).push({to,role:e.role});
 }
 const queue=[{id:start,path:[]}],seen=new Set([start]),found=[];
 for(const {id,path} of queue){
   const n=view.byId.get(id);
   if(n.source)found.push({node:n,path});
   for(const step of next.get(id)||[]){
     if(seen.has(step.to)||!view.byId.get(step.to)?.localImport)continue;
     seen.add(step.to);
     queue.push({id:step.to,path:[...path,step]});
   }
 }
 return found;
}
function dossier(view,id){
 const n=view.byId.get(id);if(!n)return null;
 const questionIds=n.kind==='account'?view.edges.filter(e=>e.from===id&&e.role==='responds').map(e=>e.to):[id];
 const accounts=n.kind==='account'?[n]:view.edges.filter(e=>e.role==='responds'&&questionIds.includes(e.to)).map(e=>view.byId.get(e.from));
 const entries=accounts.map(a=>{
  // Only DSH lines use 'uses' for grounds. Core applications use it for a different role.
  const role=a.importFormat==='DSH Atlas v1'?'uses':'basis';
  const evidence=view.edges.filter(e=>e.from===a.id&&e.role===role)
   .map(e=>({object:view.byId.get(e.to),note:e.note}));
  return {a,evidence,questions:view.edges.filter(e=>e.from===a.id&&e.role==='responds').map(e=>view.byId.get(e.to)),grounds:evidence.map(g=>g.object),challenges:view.edges.filter(e=>e.role==='challenges'&&e.to===a.id).map(e=>view.byId.get(e.from)),state:view.state.get(a.id),heads:Object.values(view.heads).filter(j=>j.target===a.id)};
 });
 return {object:n,questions:questionIds.map(x=>view.byId.get(x)),accounts:entries,resolutions:view.edges.filter(e=>e.role==='settles'&&questionIds.includes(e.to)).map(e=>({object:view.byId.get(e.from),question:view.byId.get(e.to)}))};
}
// Presentation metadata only. No nodes, edges or knowledge claims are added.
function semanticRegion(view,ids){
 const keep=new Set(ids),ns=ids.map(id=>view.byId.get(id)).filter(Boolean),recorded=view.edges.filter(e=>e.layer==='recorded'&&keep.has(e.from)&&keep.has(e.to));
 const qs=ns.filter(n=>n.kind==='question'),degree=new Map(ns.map(n=>[n.id,0])),materialMembers=new Map(ns.filter(n=>n.kind==='material').map(n=>[n.id,new Set([n.id])]));
 for(const e of recorded){
   if(e.role==='evidence'||(view.byId.get(e.from)?.localImport||view.byId.get(e.to)?.localImport)&&['basis','uses','about','scope'].includes(e.role)){if(materialMembers.has(e.to))materialMembers.get(e.to).add(e.from);if(materialMembers.has(e.from))materialMembers.get(e.from).add(e.to)}
   else{degree.set(e.from,(degree.get(e.from)||0)+1);degree.set(e.to,(degree.get(e.to)||0)+1)}
 }
 const named=ns.filter(n=>n.facet?.kind==='authored-synthetic-classification'),themes=new Map();
 for(const n of named){const key=n.facet.topic+' / '+n.facet.group;if(!themes.has(key))themes.set(key,{key,label:n.facet.group,topic:n.facet.topic,members:[],anchors:[],materialCount:0,questionCount:0});const t=themes.get(key);t.members.push(n.id);if(n.kind==='material'){t.anchors.push(n.id);t.materialCount++}if(n.kind==='question')t.questionCount++}
 const materials=ns.filter(n=>n.kind==='material').map(n=>{
   const members=[...(materialMembers.get(n.id)||[])],membersQ=members.map(id=>view.byId.get(id)).filter(q=>q?.kind==='question'),rep=membersQ.find(q=>q.demoRepresentative)||membersQ.slice().sort((a,b)=>(degree.get(b.id)||0)-(degree.get(a.id)||0)||a.id.localeCompare(b.id))[0];
   return {id:n.id,label:n.facet?.subject||n.title,title:n.title,group:n.facet?.group||'',members,questionCount:membersQ.length,representative:rep?{id:rep.id,title:rep.title,explicit:!!rep.demoRepresentative}:null,synthetic:n.facet?.kind==='authored-synthetic-classification'};
 });
 const representative=qs.slice().sort((a,b)=>(degree.get(b.id)||0)-(degree.get(a.id)||0)||Number(!!b.demoRepresentative)-Number(!!a.demoRepresentative)||a.id.localeCompare(b.id))[0]||ns.slice().sort((a,b)=>(degree.get(b.id)||0)-(degree.get(a.id)||0)||a.id.localeCompare(b.id))[0];
 return {localImport:ns.some(n=>n.localImport),themes:[...themes.values()],materials,representative:representative?{id:representative.id,title:representative.title,label:representative.demoRepresentative?representative.landmarkLabel:undefined,kind:representative.kind,degree:degree.get(representative.id)||0}:null,counts:{objects:ns.length,questions:qs.length,materials:materials.length},classification:named.length?'合成分类':'未登记分类'};
}
function exportView(data,view,overlays=[],saved=[],options={}){
 if(options.publicOnly&&data.kind!=='catalog')throw Error('私人求索不能作为公共目录导出');
 const ids=new Set(view.nodes.map(n=>n.id));
 return {format:'atlas-demo-view/1',source:{id:data.id,kind:data.kind,version:data.version,synthetic:true,through:view.through,partial:view.partial},nodes:view.nodes,edges:view.edges,events:view.events,overlays:overlays.filter(o=>ids.has(o.id)&&(!o.to||ids.has(o.to))),saved:options.publicOnly?[]:saved.filter(s=>s.dataId===data.id),notice:'合成演示投影，不是 Core 数据库或真实协作协议'};
}
function validateImport(json){
 if(json?.format!=='atlas-demo-view/1'||json?.source?.synthetic!==true||!Array.isArray(json.nodes)||json.nodes.length>5000||!Array.isArray(json.edges)||json.edges.length>20000||!Array.isArray(json.events)||json.events.length>10000)throw Error('不支持的数据格式或超出演示范围');
 const ids=new Set();
 for(const n of json.nodes){if(typeof n.id!=='string'||n.id.length>160||ids.has(n.id)||typeof n.title!=='string'||n.title.length>500||typeof n.kind!=='string'||!Number.isFinite(n.seq))throw Error('无效或重复对象');ids.add(n.id)}
 for(const e of json.edges)if(!ids.has(e.from)||!ids.has(e.to)||!LAYERS[e.layer]||typeof e.role!=='string'||!Number.isFinite(e.seq))throw Error('无效关系端点');
 for(const e of json.events)if(!ids.has(e.target)||(e.replacement&&!ids.has(e.replacement))||(e.aspect&&!ids.has(e.aspect))||!Number.isFinite(e.seq)||!['judge','amend'].includes(e.type))throw Error('无效历史记录');
 return {id:'imported',title:'导入快照 · 合成',description:'从明确选择的 JSON 导入。只读，保持原始对象 ID。',kind:json.source.kind==='catalog'?'catalog':'personal',synthetic:true,maxThrough:Number.isFinite(json.source.through)?json.source.through:MAX_SEQ,version:json.source.version,nodes:json.nodes,edges:json.edges,events:json.events,excluded:!!json.source.partial};
}
const api={sourcePaths,semanticRegion,MAX_SEQ,KIND,ROLE,LAYERS,personal,catalog,read,search,related,derive,neighborhood,path,dossier,exportView,validateImport};
root.AtlasModel=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
