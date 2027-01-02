'use strict';
const M=AtlasModel,$=id=>document.getElementById(id),E=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const D={personal:M.personal(),catalog:M.catalog(),corefixture:CORE_FIXTURE};
let cards=new Set(),blockedAuto=new Set(),autoPreview=false,readingD=false,multi=new Set(),multiMode=false;
let savedLayouts={};try{savedLayouts=JSON.parse(localStorage.getItem('atlas-composer-v1')||'{}')||{}}catch{}
let composing=false,blocks=[],pickerChosen=new Set();
let privateSession=false,privateLayouts={},privateHistory=null,privateCamera=null,localCounter=0,demoBefore=null,importing=false;
let pendingPresentation=null,pendingPresentationExport=null,presentationBusy=false,presentationEpoch=0;
let historyPast=[],historyFuture=[],historyHead=null,historyReplay=false,pendingHistory=null;
const HISTORY_KEY='atlas-composer-history-v3',HISTORY_LIMIT=30,HISTORY_BYTES=1400000;
const sourceNames={personal:'个人求索',catalog:'学术问题库',corefixture:'Core 合成快照'};
const origins=new Map(Object.entries(D).flatMap(([key,d])=>d.nodes.map(n=>[n.id,key])));
const layoutKey=()=>composing?'composition':S.dataset;
const layouts=()=>privateSession?privateLayouts:savedLayouts;
const imported=n=>!!n?.localImport;
function blockProvenance(ids){const src=[...new Set(ids.map(id=>origins.get(id)).filter(Boolean))];const local=src.filter(k=>D[k]?.localImport);const demo=src.some(k=>!D[k]?.localImport||D[k]?.synthetic);return local.length?(demo?'本地＋演示':local.length>1?'多份本地':'本地'):'合成演示'}
function blockDisplay(b){return privateSession?'['+blockProvenance(b.ids)+'] '+b.name:b.name}
const included=()=>new Set(blocks.flatMap(b=>b.ids));
function regionProjection(){const seen=new Set();return blocks.map(b=>({id:b.id,name:blockDisplay(b),compact:!!b.compact,members:b.ids.filter(id=>{if(!V.byId.has(id)||seen.has(id))return false;seen.add(id);return true})}));}
function combinedView(){const vs=Object.values(D).map(d=>M.read(d,{through:d.maxThrough??M.MAX_SEQ}));const nodes=vs.flatMap(v=>v.nodes);if(new Set(nodes.map(n=>n.id)).size!==nodes.length)throw Error('演示源 ID 冲突');return {nodes,edges:vs.flatMap(v=>v.edges),events:vs.flatMap(v=>v.events),heads:Object.assign({},...vs.map(v=>v.heads)),state:new Map(vs.flatMap(v=>[...v.state])),byId:new Map(nodes.map(n=>[n.id,n])),partial:vs.some(v=>v.partial)};}

// History is for the composition's presentation state, not camera movement
// or source records. One completed pointer gesture is one transaction.
function historyString(snapshot=map.snapshot()){
 const {camera,...layout}=snapshot;return JSON.stringify({map:layout,blocks,...(privateSession&&threads.length?{threads}:{}),...(privateSession&&marks.length?{marks}:{}),...(privateSession&&notes.length?{notes}:{}),cards:[...cards],blocked:[...blockedAuto],autoPreview});
}
function historyButtons(){
 for(const [id,stack] of [['undo-layout',historyPast],['redo-layout',historyFuture]]){const el=$(id);if(!el)continue;el.hidden=!composing;el.disabled=!stack.length;el.setAttribute('aria-disabled',!stack.length)}
}
function historySave(){
 if(!composing||historyHead===null)return;
 if(privateSession){privateHistory={head:historyHead,past:historyPast.slice(),future:historyFuture.slice()};return}
 try{let past=historyPast.slice(-HISTORY_LIMIT),future=historyFuture.slice(-HISTORY_LIMIT),payload=JSON.stringify({head:historyHead,past,future});
 while(payload.length>HISTORY_BYTES&&(past.length||future.length)){if(past.length>=future.length)past.shift();else future.shift();payload=JSON.stringify({head:historyHead,past,future})}
 if(payload.length<=HISTORY_BYTES)localStorage.setItem(HISTORY_KEY,payload);else localStorage.removeItem(HISTORY_KEY)
 }catch{}
}
function historyRecord(snapshot){
 if(!composing){historyButtons();return}const next=historyString(snapshot);
 if(historyHead===null){const old=pendingHistory;pendingHistory=null;historyPast=old?.head===next&&Array.isArray(old.past)?old.past.filter(x=>typeof x==='string').slice(-HISTORY_LIMIT):[];historyFuture=old?.head===next&&Array.isArray(old.future)?old.future.filter(x=>typeof x==='string').slice(-HISTORY_LIMIT):[];historyHead=next;historySave();}
 else if(next!==historyHead){if(!historyReplay){historyPast.push(historyHead);if(historyPast.length>HISTORY_LIMIT)historyPast.shift();historyFuture=[]}historyHead=next;historySave()}
 historyButtons();
}
function historyStep(redo=false){
 if(!composing)return;if(!$('placement-banner').hidden){cancelPlacement();toast('已取消未提交的放置预览');return}
 const from=redo?historyFuture:historyPast,to=redo?historyPast:historyFuture;if(!from.length)return;
 const target=from.pop();let state;try{state=JSON.parse(target)}catch{historyButtons();return}
 const c=map.camera();to.push(historyHead);historyReplay=true;
 try{
   cancelPlacement();S.focus=null;multi.clear();annotationMulti.clear();multiMode=false;readingD=false;traceFrom=null;backstack=[];tabs=[];$('drawer').hidden=true;
   threads=privateSession?(state.threads||[]):[];marks=privateSession?(state.marks||[]):[];notes=privateSession?(state.notes||[]):[];blocks=state.blocks;cards=new Set(state.cards);blockedAuto=new Set(state.blocked);autoPreview=!!state.autoPreview;
   map.restore(state.map,{stable:true,storedCamera:c});map.setAuto(autoPreview);
   renderBlocks();renderMap();historyHead=historyString();
 }finally{historyReplay=false;historyButtons();historySave()}
 toast(redo?'已重做布局':'已撤销布局');
}
function persistCamera(){window.AtlasWindow?.dirty();window.AtlasWindow?.notify();if(!composing)return;if(privateSession){privateCamera=map.camera();return}try{localStorage.setItem('atlas-composer-camera-v2',JSON.stringify(map.camera()))}catch{}}
function storedCamera(){if(privateSession)return privateCamera;try{return JSON.parse(localStorage.getItem('atlas-composer-camera-v2')||'null')}catch{return null}}
function persist(){if(!V)return;const snapshot=map.snapshot(),target=layouts();target[layoutKey()]={map:snapshot,cards:[...cards],blocked:[...blockedAuto],autoPreview,...(composing?{blocks}: {}),...(composing&&privateSession&&threads.length?{threads}:{}),...(composing&&privateSession&&marks.length?{marks}:{}),...(composing&&privateSession&&notes.length?{notes}: {})};
 if(!privateSession){try{localStorage.setItem('atlas-composer-v1',JSON.stringify(savedLayouts));localStorage.setItem('atlas-composer-active',composing?'1':'0')}catch{}}
 if(composing&&target[layoutKey()].map.camera)persistCamera();historyRecord(snapshot);window.AtlasWindow?.dirty();window.AtlasWindow?.notify(true)
}
function restoreLayout(){if(composing){historyHead=null;historyPast=[];historyFuture=[];if(privateSession)pendingHistory=privateHistory;else try{pendingHistory=JSON.parse(localStorage.getItem(HISTORY_KEY)||'null')}catch{pendingHistory=null}}else historyButtons();let saved=layouts()[layoutKey()];threads=privateSession&&composing?saved?.threads||[]:[];marks=privateSession&&composing?saved?.marks||[]:[];notes=privateSession&&composing?saved?.notes||[]:[];map.restore(saved?.map,{stable:composing,storedCamera:composing?storedCamera():null});if(composing)blocks=Array.isArray(saved?.blocks)?saved.blocks.filter(b=>Array.isArray(b.ids)&&typeof b.name==="string"):[];cards=new Set(saved?.cards||[]);blockedAuto=new Set(saved?.blocked||[]);autoPreview=saved?.autoPreview===true;map.setAuto(autoPreview);multi.clear();annotationMulti.clear();multiMode=false;readingD=false;}
let S={layout:'a',dataset:'personal',group:'',sourceId:null,focus:null,local:false,localRoot:null,expanded:false,layers:['recorded','derived'],depth:2,through:80,query:'',status:'',extras:[],page:0},V,allEdges,visible=[],nav=true,backstack=[],tabs=[],traceFrom=null,timer=null;
const palette=['#e69a35','#4b72e5','#229b86','#8056db','#d34f84','#3c97b9','#778d42','#d27c46','#66738a','#ae8273'];
const groups=()=>[...new Set(V.nodes.map(n=>n.topic))].sort((a,b)=>a.localeCompare(b,'zh'));
const fullGroups=()=>[...new Set((composing?V.nodes:current().nodes).map(n=>n.topic))].sort((a,b)=>a.localeCompare(b,'zh'));
let topicColors=new Map();const color=n=>topicColors.get(n.topic)||palette[0];
const kind=n=>atlasVisualLabel(n,M.KIND[n.kind]||n.kind);
const state=n=>V.state.get(n.id)||{};
const label=n=>n.title.length>17?n.title.slice(0,17)+'…':n.title;
const roleName=n=>({owner:'本人',agent:'Agent',provider:'资料提供者',reader:'读者',unknown:'署名未导出'}[n.role]||n.role||'');
// Visual grammar only. Never changes endpoint, data, role, event or provenance.
const EDGE_CORE_LABELS=Object.freeze({
 responds:'回应',basis:'引作根据',connection:'引作连接',result:'引作结果',
 from:'主张起点',to:'主张终点',adopts:'采纳',occasion:'应用场合',uses:'采用',
 settles:'报告解开',content:'引作内容',condition:'引作条件',intervention:'引作介入',
 response:'引作反应',outcome:'引作结果',scope:'适用范围',action:'拟采取行动',
 about:'谈及',evidence:'引用出处',limit:'列其为限制',challenges:'质疑',promptedBy:'由此引发',
 by:'经由应用',dependsOn:'依赖',requiresJudgment:'依赖判断',
 judgeTarget:'判断对象',judgeAspect:'判断方面',judgePrev:'前次判断',
 amends:'修订原记录',replacement:'替代记录',amendPrev:'前次修订'
});
const EDGE_DSH_DIRECTION=Object.freeze({
 follows:'接续自',supersedes:'修订自',depends_on:'依赖',refines:'细化',
 subsumes:'涵盖',explains:'回应',uses:'采用根据',
});
const EDGE_DSH_SYMMETRIC=Object.freeze({contrasts_with:'对照',contrasts:'对照'});
const EDGE_DEMO_NEUTRAL=new Set(['sameQuestion','sharedBasis','related','contrasts','contrasts_with','editorial','agent_hint','candidate','via_answer']);
const EDGE_RELATIONS=new Set(['sameQuestion','continues','reopens','reframes','precedes']);
function atlasEdgeMeaning(e,source,target){
 const role=e.rawRole||e.role,fmt=source?.importFormat,old=Object.hasOwn(M.ROLE,e.role)?M.ROLE[e.role]:e.role;
 if(e.layer==='candidate')return{kind:'candidate',label:old,rule:'候选线索 · 不声明方向'};
 if(e.layer==='editorial')return{kind:'editorial',label:old,rule:'编注关联 · 不声明方向'};
 if(e.projection)return{kind:'projection',label:'投影 · '+(Object.hasOwn(EDGE_DSH_DIRECTION,role)?EDGE_DSH_DIRECTION[role]:Object.hasOwn(EDGE_DSH_SYMMETRIC,role)?EDGE_DSH_SYMMETRIC[role]:old),rule:'理解线投影 · 疑问之间没有新增直接关系；回查原端点'};
 if(e.layer==='derived')return{kind:'derived',label:old,rule:'派生关联 · 不声明方向'};
 if(fmt==='Core 0.6'){
   const label=source.rawKind==='sameQuestion'&&role==='from'?'同题端 A':source.rawKind==='sameQuestion'&&role==='to'?'同题端 B':EDGE_CORE_LABELS[role]||('原角色 '+role);
   return{kind:'reference',label,rule:role.startsWith('x.')?'扩展引用 · 仅定位目标，不解释扩展语义':'原记录引用 · 箭头由引用者指向被引用对象'};
 }
 if(fmt==='DSH Atlas v1'){
   if(role==='explains'||role==='uses')return{kind:'reference',label:EDGE_DSH_DIRECTION[role],rule:'DSH 引用 · 箭头由记录指向所引用对象'};
   if(Object.hasOwn(EDGE_DSH_SYMMETRIC,role))return{kind:'neutral',label:EDGE_DSH_SYMMETRIC[role],rule:'DSH 对照 · 两端并列，不推断方向'};
   if(Object.hasOwn(EDGE_DSH_DIRECTION,role))return{kind:'asserted',label:EDGE_DSH_DIRECTION[role],rule:'DSH 已记录方向 · from 至 to；不是因果'};
   return{kind:'unknown',label:'原关系 '+role,rule:'DSH 关系语义未登记 · 原始 from/to 保留，不猜方向'};
 }
 if(fmt==='sr.reading/1')return{kind:'reference',label:'引用原文',rule:'读解引用 · 指向引文，不代表认可'};
 if(EDGE_DEMO_NEUTRAL.has(role))return{kind:'neutral',label:old,rule:'合成关联 · 不声明方向'};
 if(Object.hasOwn(EDGE_CORE_LABELS,role))return{kind:'reference',label:EDGE_CORE_LABELS[role],rule:'合成记录引用 · 指向被引用对象'};
 if(role==='precedes')return{kind:'asserted',label:'活动先于',rule:'合成活动先后 · 非因果'};
 if(['follows','supersedes','continues','reframes','reopens','revision'].includes(role))return{kind:'asserted',label:({follows:'接续自',supersedes:'修订自',revision:'修订自'})[role]||old,rule:'合成关系记录方向 · from 至 to，不推断时间或因果'};
 return{kind:'unknown',label:'原关系 '+role,rule:'未登记方向语义 · 保留原端点'};
}
function atlasEdgeSense(e){return atlasEdgeMeaning(e,V.byId.get(e.from),V.byId.get(e.to))}
// Map captions only. Full role, source, directions and explanations stay in tooltip/detail.
const EDGE_COMPACT=Object.freeze({
 responds:'回应',basis:'引作根据',connection:'引作连接',result:'引作结果',
 from:'主张起点',to:'主张终点',adopts:'采纳',occasion:'应用场合',uses:'采用',
 settles:'报告解开',content:'引作内容',condition:'引作条件',intervention:'引作介入',
 response:'引作反应',outcome:'引作结果',scope:'适用范围',action:'拟采取',
 about:'谈及',evidence:'引自',limit:'引作限制',challenges:'质疑',promptedBy:'缘起于',
 by:'经由',dependsOn:'依赖',requiresJudgment:'依赖判断',judgeTarget:'判断对象',
 judgeAspect:'判断方面',judgePrev:'前次判断',amends:'修订记录',replacement:'替代记录',amendPrev:'前次修订'
});
function atlasEdgeCaption(e){
 const s=atlasEdgeSense(e),role=e.rawRole||e.role,source=V.byId.get(e.from),fmt=source?.importFormat;
 if(s.kind==='candidate')return '候选';
 if(s.kind==='editorial')return '编注';
 if(s.kind==='projection')return '线投影';
 if(s.kind==='derived')return e.note?.startsWith('同一解释：')?'同一解释':'共用根据';
 if(s.kind==='unknown')return '未释关系';
 if(fmt==='Core 0.6'&&source.rawKind==='sameQuestion'&&role==='from')return '同题甲端';
 if(fmt==='Core 0.6'&&source.rawKind==='sameQuestion'&&role==='to')return '同题乙端';
 if(fmt==='Core 0.6'&&role.startsWith('x.'))return '扩展引用';
 if(fmt==='sr.reading/1')return '引自原文';
 if(fmt==='DSH Atlas v1'&&role==='uses')return '引作根据';
 if(fmt==='Core 0.6'||!fmt&&s.kind==='reference')return EDGE_COMPACT[role]||'原角色';
 if(Array.from(s.label).length<=4)return s.label;
 return s.kind==='asserted'?'记录关系':'关联';
}
function atlasEdgeDescription(e){
 const s=atlasEdgeSense(e),a=V.byId.get(e.from),b=V.byId.get(e.to),direction=['reference','asserted'].includes(s.kind);
 return s.rule+'\n'+(direction?'起端：':'端 A：')+(a?.title||e.from)+'\n'+s.label+' · '+(e.rawRole||e.role)+'\n'+(direction?'指向：':'端 B：')+(b?.title||e.to)+(e.note?'\n'+e.note:'');
}
function atlasEdgeDetail(e,id){
 const s=atlasEdgeSense(e);
 return (['reference','asserted'].includes(s.kind)?(e.from===id?'本条 → 对方 · ':'对方 → 本条 · '):'两端 · ')+s.label;
}
function atlasRelationReadout(n){
 if(n.importFormat!=='Core 0.6'||!EDGE_RELATIONS.has(n.rawKind))return '';
 const from=V.edges.find(e=>e.from===n.id&&e.rawRole==='from'),to=V.edges.find(e=>e.from===n.id&&e.rawRole==='to');
 if(!from||!to)return '';
 const a=V.byId.get(from.to),b=V.byId.get(to.to);if(!a||!b)return '';
 const title=atlasVisualLabel(n,n.rawKind);
 return '<div class="atlas-assertion"><small>署名主张 · '+E(n.author)+' · 记录中的 from / to</small><div>'+E(a.title)+' <b>'+E(n.rawKind==='sameQuestion'?'— 同题 —':'— '+title+' →')+'</b> '+E(b.title)+'</div><small>'+E(n.rawKind==='sameQuestion'?'同题无先后，from/to 仅供定位。':n.rawKind==='precedes'?'活动先后，不表示因果。':'方向由这条主张给出，不表示自动传递或合并。')+'</small></div>';
}

const relName=e=>atlasEdgeSense(e).label;
const relation=(e,id)=>e.from===id?V.byId.get(e.to):V.byId.get(e.from);
const selected=()=>V.byId.get(S.focus);
const current=()=>D[S.dataset];
const max=()=>current().maxThrough??M.MAX_SEQ;
const contentObjects=n=>['question','account','claim','synthesis'].includes(n.kind);
const result=n=>'<button class="result" data-open="'+E(n.id)+'"><small>'+E(kind(n))+' · '+E(n.topic)+(privateSession?' · '+E(sourceNames[origins.get(n.id)]||''):'')+'</small>'+E(n.title)+'</button>';
const relButton=(n,caption='')=>'<button class="rel" data-open="'+E(n.id)+'" style="--tone:'+color(n)+'"><small>'+E(caption||kind(n))+'</small>'+E(n.title)+'</button>';
const rels=id=>allEdges.filter(e=>e.from===id||e.to===id);
const status=n=>{const v=state(n),a=[];if(v.resolved)a.push('本人报告已解开');else if(n.status==='open')a.push('明确未决');if(v.historical)a.push('历史记录');if(v.review)a.push('依赖已变 · 需复核');if(v.unknown)a.push('依赖状态未知');if(n.kind==='question'&&!v.hasAccount)a.push('当前范围无已录解释');if(n.sourceStatus)a.push('导出状态：'+n.sourceStatus);if(n.sourceKind)a.push(n.sourceKind);return a};
const map=atlasMap($('net'),(id,opt)=>id?choose(id,opt):clearSelection(),id=>{const n=V.byId.get(id);return n?{kind:kind(n),title:n.title,topic:n.topic,role:roleName(n),source:privateSession?(imported(n)?(n.synthetic?'本地合成':'本地快照'):'合成演示'):(n.synthetic?'合成演示':'示例资料'),status:status(n),statusTone:state(n).review?'review':state(n).resolved?'resolved':'neutral',tone:color(n),pinned:map.isPinned(id)}:''},ev=>{if(ev?.camera){persistCamera();return}if(ev?.physicsSettled){const was=historyReplay;historyReplay=true;try{persist()}finally{historyReplay=was}return}if(ev?.cardMoved){const id=ev.cardMoved;cards.add(id);blockedAuto.delete(id);S.focus=id;renderMap()}persist();renderSelection()},()=>renderSelection(),positionNotes);
function data(){V=composing?combinedView():M.read(current(),{through:S.through});topicColors=new Map(fullGroups().map((t,i)=>[t,palette[i%palette.length]]));if(S.localRoot&&!V.byId.has(S.localRoot)){S.local=false;S.localRoot=null}if(S.sourceId&&!V.byId.has(S.sourceId))S.sourceId=null;allEdges=V.edges.concat(M.derive(V),S.extras).filter(e=>S.layers.includes(e.layer)&&V.byId.has(e.from)&&V.byId.has(e.to));if(S.focus&&!V.byId.has(S.focus))S.focus=null;tabs=tabs.filter(id=>V.byId.has(id));}
function setNav(show){nav=show;$('nav').hidden=!nav;$('nav-toggle').setAttribute('aria-pressed',nav)}
function syncAnnotationSelection(){
 const live=new Set(composing?[...notes,...marks].map(n=>n.id):[]);
 for(const id of annotationMulti)if(!live.has(id))annotationMulti.delete(id);
 for(const el of document.querySelectorAll('.atlas-note,.mark-object'))el.classList.toggle('annotation-selected',annotationMulti.has(el.dataset.note||el.dataset.mark));
}
function selectAnnotationsBox(box,append){
 if(!append)annotationMulti.clear();
 if(!composing)return;
 const hit=r=>r.width>0&&r.height>0&&r.right>=box.left&&r.left<=box.right&&r.bottom>=box.top&&r.top<=box.bottom;
 for(const el of document.querySelectorAll('.atlas-note,.mark-object')){
   const r=el.classList.contains('mark-object')?el.querySelector('.mark-outline').getBoundingClientRect():el.getBoundingClientRect();
   if(hit(r))annotationMulti.add(el.dataset.note||el.dataset.mark)
 }
}
function toggleAnnotationSelection(id){
 if(!composing)return;
 if(S.focus&&visible.includes(S.focus))multi.add(S.focus);
 if(annotationMulti.has(id))annotationMulti.delete(id);else annotationMulti.add(id);
 S.focus=null;map.setMulti(multi);map.select(null);renderSelection();
}
function annotationSelectionActions(){
 const ns=notes.filter(n=>annotationMulti.has(n.id)),ms=marks.filter(m=>annotationMulti.has(m.id));
 return (ns.length?btnA('fold-annotations',ns.every(n=>n.collapsed)?'展开所选文字':'收起所选文字'):'')+(ns.length||ms.length?btnA('delete-annotations','移除所选批注'):'');
}
function boxSelection(ids){multi=new Set(ids);S.focus=null;map.setMulti(multi);map.select(null);renderSelection()}
function setMultiMode(on){multiMode=on;$('select-mode').setAttribute('aria-pressed',on);if(!on){multi.clear();annotationMulti.clear()}else if(S.focus&&visible.includes(S.focus))multi.add(S.focus);map.setMulti(multi);renderSelection()}
function btnA(action,label,primary=false){return '<button data-act="'+action+'" class="'+(primary?'primary':'')+'">'+E(label)+'</button>'}
function renderSelection(){
  if(!V)return;syncAnnotationSelection();if(directory()){$('selection-tools').hidden=true;return}const ids=[...multi].filter(id=>visible.includes(id));const n=selected();const stamp=n&&map.stampFor(n.id);let h='';
  if(ids.length){const canLock=ids.length>=2&&!ids.some(id=>map.stampFor(id)||composing&&regionProjection().some(r=>r.compact&&r.members.includes(id)));h='<small>已选 '+ids.length+' 节点'+(annotationMulti.size?' · '+annotationMulti.size+' 批注':'')+'</small>'+(composing&&ids.length===2?btnA('connect','临时连线',true):'')+btnA('expand-multi',annotationMulti.size?'展开 / 收起节点':'展开 / 收起')+btnA('pin-selected',annotationMulti.size?'固定所选节点':'固定所选')+btnA('unpin-selected',annotationMulti.size?'解除节点固定':'解除所选')+(canLock?btnA('lock',annotationMulti.size?'组成节点图章':'组成图章',true)+btnA('arrange','局部排布'):'')+btnA('clear-multi','清除选择')+(composing?btnA('remove-selected',annotationMulti.size?'移出所选节点':'移出画布'):btnA('send-selection','＋ 加入自由画布',true));}
  else if(annotationMulti.size){h='<small>已选 '+annotationMulti.size+' 项批注</small>'+btnA('clear-multi','清除选择')}
  else if(n&&visible.includes(n.id)){h='<small>'+E(kind(n))+'</small>'+(map.cardMode(n.id)==='explicit'?'':btnA('toggle-card',cards.has(n.id)?'收起内容':map.cardMode(n.id)==='auto'?'固定展开':'展开内容',true)+(map.cardMode(n.id)==='auto'?btnA('hide-auto','收起预览'):'')+btnA('read','阅读全文'))+(!stamp&&map.overlapping(n.id).length>1?btnA('arrange-overlap','整理重叠'):'')+(stamp?btnA('select-stamp','选中图章')+btnA('release','解除图章'):btnA('pin',map.isPinned(n.id)?'取消定点':'固定位置'))+(composing?btnA('remove-selected','移出画布'):'');}
  else if(multiMode)h='<small>点击节点或批注选择</small>'+btnA('clear-multi','取消');
  if(annotationMulti.size)h+=annotationSelectionActions();
  if(composing&&(ids.length||n&&visible.includes(n.id)))h+=btnA('edition','选编 HTML');
  $('selection-tools').hidden=!h;$('selection-tools').innerHTML=h;$('select-mode').setAttribute('aria-pressed',multiMode);map.relabel();
}
function toggleCard(id){if(!id||!V.byId.has(id))return;if(composing&&regionProjection().some(r=>r.compact&&r.members.includes(id))){toast('该范围处于概览。点击「细看」恢复原位摘录，或打开阅读全文。');return}if(cards.has(id)){cards.delete(id);blockedAuto.add(id)}else{cards.add(id);blockedAuto.delete(id)}renderMap();if(composing&&cards.has(id))map.ensureCard(id);persist();if(cards.has(id)&&map.tier()==='far')toast('已记住展开：放大后恢复摘录')}
function clearSelection(){S.focus=null;multi.clear();annotationMulti.clear();readingD=false;traceFrom=null;$('drawer').hidden=true;map.setMulti(multi);map.select(null);if(current().localImport&&!composing&&!S.local)renderMap();else renderSelection()}
function renderBlocks(){
 const rs=regionProjection(),union=included();
 $('composition-nav').innerHTML='<div class="section-label"><span>画布范围 · '+union.size+' 项</span><button data-act="picker">＋ 添加</button></div>'+
 (blocks.length?blocks.map((b,i)=>{const shared=b.ids.length-rs[i].members.length;return '<div class="block-row"><button class="block-focus" data-block-focus="'+E(b.id)+'">'+E(blockDisplay(b))+'<small>'+b.ids.length+' 项'+(b.compact?' · 概览':'')+(shared?' · '+shared+' 已在其他范围':'')+'</small></button><button class="block-size" data-block-size="'+E(b.id)+'" title="独立调整此范围的呈现粒度">'+(b.compact?'细看':'概览')+'</button><button class="block-remove" data-block-remove="'+E(b.id)+'" title="从画布移除此范围（保留其他范围的共享记录）">×</button></div>'}).join(''):'<p>从任意资料源选整域、部分记录或材料，再放入同一张图。</p>')+
 '<p>拖动范围标题整体平移，拖节点独立移动；「概览 / 细看」单独切换该块的密度。点击名称聚焦。虚框只是空间分组。</p><button data-act="picker" style="font-size:12px">选择内容…</button>';
}
function renderNav(){
 document.body.classList.toggle('private-session',privateSession);$('close-local').hidden=!privateSession;const hasImports=Object.values(D).some(d=>d.localImport);$('save-presentation').hidden=!privateSession;$('restore-presentation').hidden=!hasImports;$('save-presentation').textContent=hasImports?'保存方案':'保存工作区';$('sample-label').textContent=privateSession?(!hasImports?'本地工作区 · 仅内存':composing?'本地会话 · 混排可含合成演示':current()?.localImport?(current().synthetic?'本地导入 · 合成示例':'本地导入 · 只读'):'合成资料 · 本地会话'):'合成资料';
 $('composition-nav').hidden=!composing;$('groups').hidden=composing;for(const d of document.querySelectorAll('#nav .secondary'))d.hidden=composing;
 if(composing){renderBlocks();$('nav-footer').textContent=privateSession?(window.AtlasWindow?'本窗口跨聊天保留 · 分享需逐次确认':'本地会话画布 · 仅内存 · 不写回 · 刷新清除'):'独立画布 · 合成资料 · 不修改源记录';renderSearch();return}
 // Count each topic once, including topics without questions. Imports
 // count every record, while the built-in examples count questions only.
 const counts=new Map(),allRecords=current().localImport;
 let total=0;
 for(const n of V.nodes){
   const amount=allRecords||n.kind==='question'?1:0;
   counts.set(n.topic,(counts.get(n.topic)||0)+amount);
   total+=amount;
 }
 $('groups').innerHTML='<button class="group" data-group="" aria-pressed="'+(!S.group)+'"><i style="--tone:var(--muted)"></i><b>全部内容</b><small>'+total+'</small></button>'+
   groups().map(t=>'<button class="group" data-group="'+E(t)+'" aria-pressed="'+(S.group===t)+'"><i style="--tone:'+color({topic:t})+'"></i><b>'+E(t)+'</b><small>'+counts.get(t)+'</small></button>').join('');
 $('filters').innerHTML='<label>资料源<select id="nav-dataset">'+Object.entries(D).map(([k,d])=>'<option value="'+k+'"'+(S.dataset===k?' selected':'')+'>'+E(d.title)+'</option>').join('')+'</select></label><label>范围 <select id="status-filter"><option value="">不限</option>'+[['open','明确未决'],['review','需复核'],['resolved','已报告解开'],['missing','无已录解释'],['historical','历史']].map(([k,v])=>'<option value="'+k+'"'+(S.status===k?' selected':'')+'>'+v+'</option>').join('')+'</select></label><button data-act="settings">图谱设置…</button>';$('revisit').innerHTML=['review','open','missing'].map(k=>{const list=M.search(V,{status:k}).slice(0,5);return list.length?'<small style="margin-top:9px">'+({review:'需复核',open:'明确未决',missing:'无已录解释'}[k])+'</small>'+list.map(result).join(''):''}).join('')||'<small>当前没有此类记录。</small>';$('nav-footer').textContent=(current().localImport?'本地只读 · '+current().version+' · ': '合成资料 · ')+(V.partial?'部分记录':'当前快照')+' · '+V.nodes.length+(current().localImport?' 个已导入对象':' 个可见对象')+(privateSession?(window.AtlasWindow?' · 本窗口跨聊天保留':' · 刷新清除'):'');renderSearch();}
function renderSearch(){const q=S.query.trim();const ns=q?M.search(V,{query:q}):[];let html=ns.length?' <small style="padding:6px">全库找到 '+ns.length+' 项 · 显示 '+Math.min(40,ns.length)+'</small>'+ns.slice(0,40).map(result).join(''):(q?'<small style="padding:8px">没有匹配内容</small>':'');$('matches').hidden=!q;$('matches').innerHTML=html;$('quick-matches').innerHTML=html;map.mark(new Set(ns.map(n=>n.id)))}
function catalogSources(topic){return V.nodes.filter(n=>n.kind==='material'&&(!topic||n.topic===topic)).sort((a,b)=>a.title.localeCompare(b.title,'zh'))}
function catalogQuestions(source){const ids=new Set(V.edges.filter(e=>e.role==='evidence'&&(e.from===source||e.to===source)).map(e=>e.from===source?e.to:e.from));return [...ids].map(id=>V.byId.get(id)).filter(n=>n?.kind==='question')}
function directory(){return !composing&&S.dataset==='catalog'&&!S.local&&!S.sourceId}
function renderDirectory(){
 const host=$('directory'),q=V.nodes.filter(n=>n.kind==='question'),materials=catalogSources(S.group);const inTopic=S.group?q.filter(n=>n.topic===S.group):q;
 host.hidden=false;$('net').style.visibility='hidden';$('selection-tools').hidden=true;$('empty').hidden=true;
 $('scope').hidden=true;$('expand').hidden=true;$('select-mode').hidden=true;$('tool-pin').disabled=true;$('catalog-back').hidden=!S.group;
 $('count').textContent=inTopic.length.toLocaleString('zh')+' 问 · '+materials.length+' 材料版本';
 $('view-label').textContent='学术问题库'+(S.group?' / '+S.group:'');$('space-name').textContent='学术问题库';$('time-label').textContent=S.through<max()?'· 记录 #'+S.through:'';
 $('zoom-tier').textContent='目录';document.querySelector('.zoom-group').hidden=true;$('hint').textContent='选择领域 → 材料版本 → 问题图谱';$('minus').disabled=$('plus').disabled=$('fit').disabled=true;
 let subtitle=S.group?'按实际材料版本下钻，相关问题通过登记的来源关系呈现。':'当前快照全部领域的问法与材料索引；目录不是知识关系图，不添加虚构关联。';
 const rows=S.group?materials.map(n=>'<button class="directory-entry" data-source="'+E(n.id)+'"><i class="dot-mini" style="--tone:'+color(n)+'"></i><span class="entry-title">'+E(n.title)+'<small>'+E(n.source?.edition||'未标版次')+' · '+E(n.source?.origin||'合成材料')+'</small></span><span class="entry-meta">'+catalogQuestions(n.id).length+' 个来源引用 ›</span></button>'):
 groups().map(t=>{const qs=q.filter(n=>n.topic===t),ms=catalogSources(t);return '<button class="directory-entry" data-directory-topic="'+E(t)+'"><i class="dot-mini" style="--tone:'+color(V.nodes.find(n=>n.topic===t))+'"></i><span class="entry-title">'+E(t)+'<small>'+ms.length+' 个材料版本</small></span><span class="entry-meta">'+qs.length+' 问 ›</span></button>'});
 host.innerHTML='<div class="directory-head"><h1>'+E(S.group||'学术问题库')+'</h1><p>'+E(subtitle)+'</p><p>合成演示 · '+inTopic.length.toLocaleString('zh')+' 条独立问法</p></div><div class="directory-grid">'+rows.join('')+'</div>';
 visible=[];renderSearch();
}
function sourceGraph(id){const ids=new Set([id]);const qs=catalogQuestions(id);for(const q of qs)ids.add(q.id);
 // Interpretations, premises and claims only by actual relation; do not invent same-topic edges.
 for(let i=0;i<2;i++){const now=new Set(ids);for(const e of allEdges){if(e.role!=='evidence'&&(now.has(e.from)||now.has(e.to))){ids.add(e.from);ids.add(e.to)}}}
 if(S.focus&&V.byId.has(S.focus))ids.add(S.focus);
 let ns=[...ids].map(id=>V.byId.get(id)).filter(Boolean);return {nodes:ns,edges:allEdges.filter(e=>ids.has(e.from)&&ids.has(e.to)),total:ns.length};}
// The DSH export already names the owning questions of each line relation.
 // This is a display projection only: the authoritative edges and IDs stay in V.
function dshProjection(e){
 if(!e.questionFrom||!e.questionTo||e.questionFrom===e.questionTo)return e;
 return {...e,from:e.questionFrom,to:e.questionTo,projection:true,
  note:'理解线关系投影（非新增疑问关系）\n原线：'+e.fromLine+' → '+e.toLine+(e.note?'\n'+e.note:'')};
}
// The true endpoints always win. A projection only draws a link whose
// owning questions are both visible and whose original lines are not both visible.
function visibleEdges(ids){
 const result=[];
 for(const e of allEdges){
  const shown=ids.has(e.from)&&ids.has(e.to)?e:dshProjection(e);
  if(shown.from!==shown.to&&ids.has(shown.from)&&ids.has(shown.to))result.push(shown);
 }
 return result;
}
function localGlobal(ns){
 const dsh=current().version==='DSH Atlas v1',focus=selected();
 const rank=n=>n.kind==='question'?0:['account','claim','synthesis','resolution'].includes(n.kind)?1:['experience','attempt','reason','guidance'].includes(n.kind)?2:3;
 const qs=ns.filter(n=>n.kind==='question');
 // All DSH questions (upstream accepts at most 300) remain visible. Content is
 // optional; explicit expansion prioritizes primary objects, not insertion order.
 const onlyQuestions=dsh&&!S.expanded&&qs.length>0&&!S.status;
 const limit=dsh||S.expanded?300:Math.max(80,Math.min(300,qs.length));
 const pool=(onlyQuestions?qs:[...ns]).sort((a,b)=>rank(a)-rank(b)||a.recordId.localeCompare(b.recordId));
 const ids=new Set(pool.slice(0,limit).map(n=>n.id));
 const add=id=>{if(V.byId.has(id))ids.add(id)};
 // Same-question line relations must remain actual line-to-line relations.
 if(onlyQuestions)for(const e of allEdges)if(e.questionFrom&&e.questionFrom===e.questionTo&&ids.has(e.questionFrom)){add(e.from);add(e.to)}
 if(focus){
   const projected=dsh?allEdges.map(dshProjection):allEdges;
   add(focus.id);
   // Keep a focused record and its real direct neighbors within the visible
   // graph before filling with secondary objects. A question with no inter-
   // question links may still have its own explanation, which is not an island.
   const incident=projected.filter(e=>e.from===focus.id||e.to===focus.id);
   const relevant=onlyQuestions&&focus.kind==='question'&&incident.some(e=>ids.has(e.from)&&ids.has(e.to))?[]:
       allEdges.filter(e=>e.from===focus.id||e.to===focus.id);
   for(const e of relevant.slice(0,60)){add(e.from);add(e.to)}
 }
 const edges=visibleEdges(ids);
 return {nodes:[...ids].map(id=>V.byId.get(id)),edges,total:pool.length,omitted:pool.filter(n=>!ids.has(n.id)).length,hidden:onlyQuestions?ns.filter(n=>!ids.has(n.id)).length:0,onlyQuestions,partial:!!V.partial};
}
function renderMap(){return map.batch(paintMap)}
function paintMap(){
 if(!composing)showNotes();
 if(directory()){renderDirectory();return}
 $('directory').hidden=true;$('tool-pin').disabled=false;document.querySelector('.zoom-group').hidden=false;$('hint').textContent='点击展开 · 滚轮缩放 · Shift 追加选择';$('net').style.visibility='visible';$('scope').hidden=$('expand').hidden=$('select-mode').hidden=false;$('catalog-back').hidden=S.dataset!=='catalog';$('minus').disabled=$('plus').disabled=$('fit').disabled=false;
 let nodes,edges,total,scopeLabel,localInfo;let ns=composing?[]:M.search(V,{topic:S.group,status:S.status});let subset=S.expanded?ns:ns.filter(contentObjects);
 if(composing){const ids=included();nodes=V.nodes.filter(n=>ids.has(n.id));edges=visibleEdges(ids);scopeLabel='自由画布';map.setRegions(regionProjection().map(r=>({...r,semantic:M.semanticRegion(V,r.members)})));}
 else if(S.local&&S.localRoot){const g=M.neighborhood(V,S.localRoot,{layers:S.layers,depth:S.depth,limit:60,extra:M.derive(V).concat(S.extras)});nodes=g.nodes;edges=g.edges.filter(e=>S.layers.includes(e.layer));scopeLabel='附近 · '+V.byId.get(S.localRoot)?.title+(g.truncated?' · 部分':'');}
 else if(S.dataset==='catalog'&&S.sourceId){const g=sourceGraph(S.sourceId);nodes=g.nodes;edges=g.edges;total=g.total;scopeLabel=(S.group?S.group+' / ':'')+(V.byId.get(S.sourceId)?.title||'材料图谱');}
 else if(current().localImport){localInfo=localGlobal(ns);({nodes,edges,total}=localInfo);scopeLabel=S.group||'本地快照 · '+current().version;}
 else{nodes=subset.slice(0,80);if(S.focus&&!nodes.some(n=>n.id===S.focus))nodes.unshift(selected());let ids=new Set(nodes.map(n=>n.id));edges=allEdges.filter(e=>ids.has(e.from)&&ids.has(e.to));total=subset.length;scopeLabel=S.group||(current().localImport?'本地快照 · '+current().version:'个人求索');}
 nodes=nodes.filter(Boolean);visible=nodes.map(n=>n.id);$('empty').hidden=nodes.length>0;$('empty').textContent=composing?'空白画布 · 选下方的便签或文本，双击空白处创建':'没有匹配内容';
 $('scope').textContent=S.local?'局部':S.dataset==='catalog'?'来源':'全局';$('scope').setAttribute('aria-pressed',S.local);$('scope').title=S.local?'返回全局图谱':'切换到所选问题附近的关系图谱';
 $('expand').hidden=S.dataset==='catalog'||composing;
 const coreView=!!current().localImport&&current().version!=='DSH Atlas v1';
 const expandLabel=coreView?(S.expanded?'恢复常规范围':'显示更多记录'):(S.expanded?'隐藏根据等':'显示根据等');
 $('expand').textContent=expandLabel;$('expand').title=coreView?'扩大可见记录上限至 300（包含根据、尝试等），保持当前视野与缩放。':'切换根据、材料、尝试等次级对象的可见性；保持当前视野与缩放。';$('expand').setAttribute('aria-label',expandLabel);$('expand').setAttribute('aria-pressed',S.expanded);
 $('count').textContent=nodes.length+' 节点 · '+edges.length+' 关系'+((localInfo?localInfo.omitted>0:total>nodes.length)?' · 部分范围':'')+(localInfo?.partial?' · 快照部分导出':'')+(localInfo?.hidden?' · '+localInfo.hidden+' 内容可展开':'');
 const projectedCount=edges.filter(e=>e.projection).length;
 if(composing&&projectedCount)$('count').textContent+=' · 其中 '+projectedCount+' 条理解线投影';
 if(localInfo?.onlyQuestions)$('hint').textContent='疑问主图 · 理解线关系按所属疑问投影 · 灰色标题引线非关系';
 $('view-label').textContent=S.dataset==='catalog'?'学术问题库 / '+scopeLabel:scopeLabel;$('space-name').textContent=current().localImport?current().version:S.dataset==='catalog'?'学术问题库':S.dataset==='corefixture'?'Core 合成快照':'个人求索';$('time-label').textContent=S.through<max()?'· 记录 #'+S.through:'';if(composing){$('view-label').textContent='自由画布 · '+blocks.length+' 个范围';$('space-name').textContent='自由画布';$('time-label').textContent='';$('hint').textContent='拖动标题 · Ctrl+Z 撤销 · 滚轮缩放';}
 const compactIds=new Set(composing?regionProjection().filter(r=>r.compact).flatMap(r=>r.members):[]);map.show(nodes.map(n=>{const st=state(n),statusParts=status(n);const statusMark=st.review?'!':st.historical?'↶':st.resolved?'✓':n.status==='open'&&n.kind!=='question'?'?':'';
 const preview={kind:kind(n),role:(privateSession?(imported(n)?(n.synthetic?'本地合成 · ':'本地 · '):'演示 · '):'')+roleName(n),title:n.title,text:n.text,status:statusParts[0]||n.entry,statusMark,statusClass:st.review?'review-mark':st.historical?'historical-mark':st.resolved?'resolved-mark':''};
 return {id:n.id,compact:compactIds.has(n.id),title:label(n),group:n.topic,objKind:n.kind,visualKey:atlasVisualIdentity(n).key,visualOrigin:atlasVisualIdentity(n).origin,ground:['ground','use','material'].includes(n.kind),color:color(n),pending:n.kind==='question'&&!st.resolved&&['open','candidate'].includes(n.status),description:kind(n)+'：'+n.title,preview,noAuto:blockedAuto.has(n.id),card:cards.has(n.id)?preview:null}
 }),edges.map(e=>({from:e.from,to:e.to,kind:e.layer==='candidate'?'candidate_hint':e.role,rawRole:e.rawRole||e.role,name:atlasEdgeCaption(e),fullName:relName(e),sense:atlasEdgeSense(e).kind,recordId:e.id,projection:!!e.projection,layer:e.layer,style:e.layer==='candidate'?'clue':e.layer==='derived'?'via':e.layer==='editorial'?'lineLink':e.role==='revision'?'lineLink':e.role==='evidence'?'source':e.role==='uses'?'use':'',description:atlasEdgeDescription(e)})),S.focus,{dense:composing?nodes.some(imported):!!current().localImport});map.setMulti(multi);renderSearch();renderSelection();showNotes();persist();
}
function collapseGraphCard(id){
 if(!V.byId.has(id)||!map.cardMode(id))return false;
 cards.delete(id);blockedAuto.add(id);
 map.preserveView(()=>renderMap());persist();return true;
}
function choose(id,opt={}){
 if(!V.byId.has(id))return;
 if(opt.action==='collapse'){collapseGraphCard(id);return}
 if(createTool==='pin'&&(opt.pointer||opt.pinTool)){if(map.stampFor(id)){$('create-tip').textContent='此节点属于图章 · 请先解除图章 · Esc 退出';return}map.pin(id);$('create-tip').textContent=map.isPinned(id)?'已固定 · 点击其他节点继续 · Esc 退出':'已解除 · 点击其他节点继续 · Esc 退出';return}
 if(opt.multi||multiMode){if(!multi.size&&!multiMode&&S.focus&&S.focus!==id)multi.add(S.focus);if(multi.has(id))multi.delete(id);else multi.add(id);S.focus=id;map.setMulti(multi);map.select(id);renderSelection();return}
 if(S.focus&&S.focus!==id)backstack.push(S.focus);S.focus=id;multi.clear();annotationMulti.clear();map.setMulti(multi);
 $('float-search').hidden=true;
 if(!visible.includes(id)&&!composing){if(S.dataset==='catalog'||S.local||current().localImport&&V.byId.get(id).kind!=='question'){S.local=true;S.localRoot=id}else if(S.group!==V.byId.get(id).topic)S.group='';renderMap()}else if(current().localImport&&!composing&&!S.local){renderMap()}else map.select(id);
 if(opt.action==='read'){readingD=true;renderDetail();return}
 if(opt.expand){toggleCard(id);return}
 if(readingD)renderDetail();if(innerWidth<=800)setNav(false);renderSelection();
}
function closeDetail(){readingD=false;$('drawer').hidden=true;renderSelection()}
function open(id){if(!V.byId.has(id))return;
 // Search/record navigation is explicitly allowed to enter the new scope and names it.
 if(composing){choose(id);readingD=true;renderDetail();return}
 if(directory()||!visible.includes(id)&&S.dataset==='catalog'){S.local=true;S.localRoot=id;S.group=V.byId.get(id).topic;S.sourceId=null;S.focus=id;renderMap();renderNav()}
 else if(!visible.includes(id)&&S.group){S.group='';S.local=false;S.localRoot=null;renderNav();renderMap()}
 choose(id);readingD=true;renderDetail()
}
function enterLocal(){if(!S.focus)return;if(composing){const g=M.neighborhood(V,S.focus,{layers:S.layers,depth:S.depth,limit:Infinity,extra:M.derive(V)});addBlock(g.nodes.map(n=>n.id),'附近 · '+selected().title);return}S.local=true;S.localRoot=S.focus;renderMap()}
function leaveLocal(){S.local=false;S.localRoot=null;S.focus=null;multi.clear();annotationMulti.clear();readingD=false;closeDetail();renderMap()}
function openTopic(t){S.group=t;S.sourceId=null;S.local=false;S.localRoot=null;S.focus=null;multi.clear();annotationMulti.clear();multiMode=false;readingD=false;refresh()}
function openSource(id){S.sourceId=id;S.local=false;S.localRoot=null;S.focus=null;S.group=V.byId.get(id)?.topic||S.group;multi.clear();annotationMulti.clear();readingD=false;refresh()}
function sendToCanvas(ids,label){
 if(composing)return;
 const onScreen=new Set(visible);
 const selectedIds=ids.filter(id=>V.byId.has(id)&&onScreen.has(id));
 if(!selectedIds.length)return;
 if($('dialog').open)$('dialog').close();
 toggleCompose();
 // A selection may overlap previous ranges. Do not duplicate, move or refit them.
 addBlock(selectedIds,label);
}
function toggleCompose(){
 cancelPlacement();persist();composing=!composing;document.body.classList.toggle('composing',composing);$('compose').setAttribute('aria-pressed',composing);$('compose').textContent=composing?'返回浏览':'自由画布';$('add-block').hidden=!composing;
 S.focus=null;S.query='';S.extras=[];traceFrom=null;backstack=[];tabs=[];readingD=false;$('search').value=$('quick-search').value='';
 restoreLayout();refresh();
 if(composing&&blocks.length===0)toast('添加记录，或从下方选择便签和文本');
}
function cancelPlacement(){if(createTool!=='select')selectTool('select');map.cancelPlacement();$('placement-banner').hidden=true}
function addBlock(ids,name,manual=false){
 cancelPlacement();
 const wanted=[...new Set(ids)].filter(id=>V.byId.has(id));if(!wanted.length){toast('至少选择一个内容对象');return false}
 const existing=included(),fresh=wanted.filter(id=>!existing.has(id));
 if(!fresh.length){toast('这些对象已经在画布中，没有重复放置');return false}
 const plan=map.planBlock(fresh,visibleEdges(new Set(fresh)));
 const commit=at=>{
   $('placement-banner').hidden=true;map.placeBlock(plan,at);
   blocks.push({id:'range-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),name:name.trim().slice(0,42)||'自定义范围',ids:wanted});
   S.focus=null;multi.clear();annotationMulti.clear();readingD=false;closeDetail();renderBlocks();renderMap();persist();
   toast('已加入 '+fresh.length+' 个新对象'+(wanted.length>fresh.length?' · '+(wanted.length-fresh.length)+' 个共享对象保留原位置':'')+(existing.size&&!at?' · 点击范围名称聚焦，或「适应」看全图':''));
 };
 if(manual){closeDetail();$('toast').hidden=true;if(innerWidth<=800)setNav(false);$('placement-banner').hidden=false;map.beginPlacement(plan,commit)}
 else commit(null);
 return true
}
function toggleBlockSize(id){const block=blocks.find(b=>b.id===id),region=regionProjection().find(r=>r.id===id);if(!block||!region?.members.length)return;const factor=block.compact?1/.38:.38;if(!map.scaleRegion(region.members,factor)){toast('该范围包含固定图章。解除图章后才能压缩，避免破坏相对位置。');return}block.compact=!block.compact;renderBlocks();renderMap();persist();}
function pruneComposition(){
 const remain=included();map.pruneStamps(remain);
 const removed=new Set([...notes,...marks].map(n=>n.anchor).filter(id=>id&&!remain.has(id)));
 const positions=new Map(map.snapshot().locations);
 AtlasThreads.reconcile(threads,remain);AtlasNotes.detach(notes,removed,positions);AtlasMarks.detach(marks,removed,positions);
}
function removeBlock(id){cancelPlacement();blocks=blocks.filter(b=>b.id!==id);pruneComposition();if(!included().has(S.focus)){S.focus=null;readingD=false;closeDetail()}multi.clear();annotationMulti.clear();renderBlocks();renderMap();persist();toast('范围已移除，资料记录未修改')}
function pickScope(){const key=$('picker-source').value,t=$('picker-domain').value;return V.nodes.filter(n=>(key==='all'||origins.get(n.id)===key)&&(!t||n.topic===t))}
function pickDomains(){const key=$('picker-source').value;const topics=[...new Set(V.nodes.filter(n=>key==='all'||origins.get(n.id)===key).map(n=>n.topic))].sort((a,b)=>a.localeCompare(b,'zh'));$('picker-domain').innerHTML='<option value="">全部领域</option>'+topics.map(t=>'<option value="'+E(t)+'">'+E(t)+'</option>').join('');}
function pickResults(){const ids=new Set(M.search(V,{query:$('picker-query').value}).map(n=>n.id));return pickScope().filter(n=>ids.has(n.id))}
function pickRender(){
 const result=pickResults(),active=included();$('pick-list').innerHTML=result.map(n=>'<label><input type="checkbox" data-pick-id="'+E(n.id)+'"'+(pickerChosen.has(n.id)?' checked':'')+'><span>'+E(n.title)+'<small>'+E(kind(n)+' · '+n.topic+' · '+sourceNames[origins.get(n.id)])+(active.has(n.id)?' · 已在画布':'')+(n.source?' · '+E(n.source.title+' '+n.source.edition):'')+'</small></span></label>').join('')||'<p>没有匹配内容</p>';
 pickCounts(result.length);
}
function pickCounts(count=pickResults().length){$('picked-count').textContent='已选 '+pickerChosen.size+' · 匹配 '+count;$('pick-all-domain').textContent='添加整个范围（'+pickScope().length+'）';$('pick-add').textContent='添加所选（'+pickerChosen.size+'）';$('pick-add').disabled=!pickerChosen.size;
}
function picker(){
 cancelPlacement();pickerChosen=new Set();
 modal('添加到自由画布','<label>资料源<select id="picker-source">'+Object.entries(sourceNames).map(([k,v])=>'<option value="'+k+'"'+(S.dataset===k?' selected':'')+'>'+E(v)+'</option>').join('')+'<option value="all">所有资料源</option></select></label><label>领域<select id="picker-domain"></select></label><p>可整域加入，也可搜索、勾选具体问题、解释和材料。切换领域时保留已勾选项。</p><input id="picker-query" type="search" placeholder="筛选题目、材料版本、关键词…"><div class="pick-controls"><button id="pick-check-results" data-act="pick-check">勾选当前匹配</button><button data-act="pick-clear">清空所选</button><span id="picked-count"></span></div><div id="pick-list"></div><label>范围名称（可选）<input id="block-name" placeholder="如：线性代数 · 谱定理"></label><label class="placement-choice"><input id="place-manually" type="checkbox">在画布中指定位置（点击放置）</label><div class="actions"><button id="pick-all-domain" data-act="pick-domain"></button><button id="pick-add" data-act="pick-add"></button></div>');
 pickDomains();pickRender();
}
function pickFinish(all){
 const ids=all?pickScope().map(n=>n.id):[...pickerChosen];const name=$('block-name').value.trim()||($('picker-domain').value||sourceNames[$('picker-source').value]||'跨领域')+(all?' · 整体':' · 选编');
 if(addBlock(ids,name,$('place-manually').checked))$('dialog').close();
}
function section(title,html){return html?'<h2>'+E(title)+'</h2>'+html:''}
function fold(title,html){return html?'<details><summary>'+E(title)+'</summary>'+html+'</details>':''}
function renderTabs(){if(S.layout!=='c'||!tabs.length){$('reading-tabs').hidden=true;return}$('reading-tabs').hidden=false;$('reading-tabs').innerHTML=tabs.map(id=>'<div class="tab '+(id===S.focus?'active':'')+'"><button data-open="'+E(id)+'" title="'+E(V.byId.get(id).title)+'">'+E(V.byId.get(id).title)+'</button><button data-tab-close="'+E(id)+'" title="关闭标签">×</button></div>').join('')}
function judgmentRow(j){
 const axis={understand:'理解',endorse:'认可'}[j.axis]||j.axis;
 const value={yes:'是',no:'否',clear:'已撤回'}[j.value]||j.value;
 const aspect=j.aspect?(V.byId.get(j.aspect)?.title||j.aspect):'整体';
 const who=j.recordId?' · '+j.actor+' #'+j.seq:'';
 return '<div class="judge-row"><span>'+E(axis+' · '+aspect+who)+'</span><b>'+E(value)+'</b></div>';
}
function compareAccount({a,questions,evidence,heads}){
 const grounds=evidence.filter(g=>g.object).map(g=>
  relButton(g.object,'根据')+(g.note?'<small class="local-link-note">'+E(g.note)+'</small>':'')).join('');
 const body=a.text===a.title?'':'<p style="font-size:13px">'+E(a.text)+'</p>';
 return '<div class="account-comparison">'+relButton(a,'解释 · '+a.author)+body+
  '<small>回应：'+E(questions.filter(Boolean).map(q=>q.title).join('；'))+'</small>'+
  grounds+heads.map(judgmentRow).join('')+'</div>';
}
function renderSourcePaths(n){
 if(!imported(n))return '';
 const paths=M.sourcePaths(V,n.id);
 const entries=paths.map(({node,path})=>{
   const s=node.source;
   const label=node.rawKind==='pin'?'原件登记 · 未导入全文':
    node.citation?'第二读者引文':node.importFormat==='Core 0.6'?'原话出处':node.kind==='account'?'回答编号 · 未导出全文':
    node.kind==='question'?'原话摘录':'根据来源';
   const via=path.map(step=>M.ROLE[step.role]||step.role);
   const fields=[s.resource,s.edition,s.loc].filter(Boolean).map(E).join(' · ');
   return '<div class="trace-source">'+(via.length?'<small>'+E(via.join(' → '))+'</small>':'')+
     (node===n?'<p>'+E(label)+' · '+E(s.title)+'</p>':relButton(node,label+' · '+s.title))+
     '<small>'+fields+'</small></div>';
 }).join('');
 return fold('来源回查 · '+paths.length+' 项',entries||'<small>沿当前快照的记录关系未找到来源登记。</small>');
}
function renderDetail(){const n=selected();if(!readingD){$('drawer').hidden=true;return}if(!n){$('drawer').hidden=true;return}$('drawer').hidden=false;$('drawer-label').textContent=kind(n);$('pin-read').hidden=S.layout!=='c';$('back').disabled=!backstack.length;renderTabs();
 const rr=rels(n.id),a=rr.filter(e=>e.role==='responds'&&e.to===n.id),grounds=rr.filter(e=>['basis','evidence','uses','dependsOn'].includes(e.role)&&e.from===n.id),others=rr.filter(e=>!a.includes(e)&&!grounds.includes(e)),d=M.dossier(V,n.id),judges=Object.values(V.heads).filter(j=>j.target===n.id),events=V.events.filter(j=>j.target===n.id||j.replacement===n.id);
 const linklist=es=>es.map(e=>{const x=relation(e,n.id);return x?relButton(x,atlasEdgeDetail(e,n.id)+' · '+M.LAYERS[e.layer]+(imported(n)&&e.rawRole?' · 原关系 '+e.rawRole:''))+(imported(n)&&e.note?'<small class="local-link-note">'+E(e.note)+'</small>':''):''}).join('');
 const projectedLinks=n.kind==='question'&&n.importFormat==='DSH Atlas v1'?allEdges.filter(e=>e.questionFrom===n.id||e.questionTo===n.id).map(e=>{
 const other=V.byId.get(e.questionFrom===n.id?e.questionTo:e.questionFrom),from=V.byId.get(e.from),to=V.byId.get(e.to);
 const showLines=composing&&(!visible.includes(e.from)||!visible.includes(e.to));
 const reveal=showLines?'<button class="inline-action" data-reveal-lines="'+E(e.id)+'">＋ 加入两条原理解线</button>':'';
 return '<div class="local-link-note">'+E(relName(e)+' · '+M.LAYERS[e.layer]+' · 理解线原关系（疑问端点投影）')+'</div>'+relButton(other,'所属疑问')+relButton(from,'原起点理解线 · '+e.fromLine)+relButton(to,'原终点理解线 · '+e.toLine)+reveal+(e.note?'<small>'+E(e.note)+'</small>':'')
 }).join(''):'';
 const judgments=judges.length?judges.map(judgmentRow).join('') :imported(n)&&n.importFormat==='DSH Atlas v1'?'<small>该导出未包含独立的本人判断事件；状态不能替代判断。</small>':'<small>未有获准明确判断；不等于否定。</small>';
 const source=n.source?'<div class="source"><b>'+E(n.source.title)+'</b><br>'+E(n.source.edition)+' · '+E(n.source.loc)+'<br>'+E(n.source.excerpt)+'</div>':'';
 const localFacts=imported(n)?'<div class="local-provenance"><b>'+E(sourceNames[origins.get(n.id)])+'</b><br>原记录 ID：<span class="local-id">'+E(n.recordId)+'</span><br>'+E(roleName(n))+' · '+E(n.author)+'<br>'+(n.importFormat==='DSH Atlas v1'?'紧凑摘录；未导出全文、独立判断与版本时不得推断。':n.importFormat==='sr.reading/1'?'第二读者 · 选据关系不代表本人认可。':'Core 0.6 固定上界记录；登记引用不等于拥有原件全文。')+'</div>'+fold('源字段（原值）',(n.fields||[]).map(f=>'<div class="local-field"><small>'+E(f.label)+'</small><p>'+E(f.value)+'</p></div>').join('')):'';
 const dossier=n.kind==='question'&&d?.accounts.length?d.accounts.map(compareAccount).join(''):'';
 $('details').innerHTML='<div class="eyebrow"><i style="--tone:'+color(n)+'"></i>'+E(n.topic)+' · '+(composing?E(sourceNames[origins.get(n.id)])+' · ':'')+E(n.entry)+(imported(n)&&n.seq===0?' · 无序号':' · #'+n.seq)+'</div><h1>'+E(n.title)+'</h1>'+ (status(n).length?'<div class="record-state '+(state(n).resolved?'resolved':'')+'">'+E(status(n).join(' · '))+'</div>':'')+'<p>'+E(n.text)+'</p>'+atlasRelationReadout(n)+source+originalControls(n)+localFacts+renderSourcePaths(n)+
   section('解释',linklist(a))+section('根据与材料',linklist(grounds))+section('关联',linklist(others))+fold('理解线关系 · 回查原端点',projectedLinks)+
   fold('展开解释全文与比较',dossier)+fold('本人判断',judgments)+fold('来源与发生记录','<p>'+E(n.author)+' · '+E(n.role)+' · '+E(n.entry)+' · #'+n.seq+'</p>'+source+events.map(j=>'<div class="judge-row"><span>#'+j.seq+' · '+E(j.type==='amend'?'修订':j.axis)+'</span><b>'+E(j.type==='amend'?'修订记录':j.value)+'</b></div>').join(''))+
   (composing?'<button class="inline-action" data-act="add-single">＋ 加入此对象</button><button class="inline-action" data-act="local">＋ 加入附近关系</button>' :'<button class="inline-action" data-act="local">◎ 只看附近</button>'+(imported(n)?'<button class="inline-action" data-act="add-to-canvas">＋ 加入自由画布</button>':''))+'<button class="inline-action" data-act="handoff">整理求索草稿</button><details><summary>更多</summary><button class="inline-action" data-act="trace">从此寻路</button><button class="inline-action" data-act="annotation">添加编注关联</button></details>';
 $('details').scrollTop=0;
 if(traceFrom&&traceFrom!==n.id){const p=M.path(V,traceFrom,n.id,{layers:S.layers,extra:M.derive(V).concat(S.extras)});$('details').insertAdjacentHTML('afterbegin','<div class="source">'+(p?E(p.nodes.map(x=>V.byId.get(x).title).join(' — ')):'当前关系层中没有路径')+'<br><button class="inline-action" data-act="cancel-trace">清除路径</button></div>');map.trace(traceFrom,n.id)}
 map.relabel();
}
function refresh(){map.batch(()=>{data();renderNav();renderDetail();renderMap()})}
function modal(title,html){const fresh=!$('dialog').open||$('dialog-title').textContent!==title;$('dialog-title').textContent=title;$('dialog-body').innerHTML=html;if(!$('dialog').open)$('dialog').showModal();if(fresh)$('dialog-body').scrollTop=0}
let updateRequest=null,updatePreview=null;
function refreshControls() {
 if(!privateSession)return '';
 const choices=Object.entries(D).filter(([,d])=>d.localImport&&(composing||d===current()));
 if(!choices.length)return '';
 const options=choices.map(([key,d])=>'<option value="'+E(key)+'"'+
   (key===S.dataset?' selected':'')+'>'+E(d.title)+'</option>').join('');
 return '<div class="refresh-settings"><label>替换已有快照<select id="update-source">'+options+
   '</select></label><button data-act="update-file">选择新版并预览…</button></div>';
}
function chooseUpdate(){
 const key=$('update-source')?.value;
 if(!D[key]?.localImport||presentationBusy||importing)return;
 updateRequest={key,epoch:presentationEpoch};
 $('update-file').click();
}
async function previewUpdate(file){
 const request=updateRequest;updateRequest=null;
 $('update-file').value='';
 if(!file||!request||request.epoch!==presentationEpoch||!privateSession)return;
 const {key,epoch}=request;
 const valid=()=>privateSession&&epoch===presentationEpoch&&$('dialog').open&&$('update-source')?.value===key;
 if(!valid()||presentationBusy)return;
 presentationBusy=true;
 try{
   if(file.size>AtlasImport.LIMIT_BYTES)throw Error('文件超过 8 MiB');
   const raw=await file.text();
   if(!valid())return;
   const name=file.name.replace(/\.json$/i,'').slice(0,80);
   const replacement=AtlasWorkspace.source(raw,key,name);
   persist();
   const plan=await AtlasRefresh.prepare(key,replacement,D,privateLayouts);
   if(!valid())return;
   updatePreview={...plan,epoch};
   const report=(label,ids)=>!ids.length?'':'<details><summary>'+label+' · '+ids.length+
     '</summary><p class="update-keys">'+ids.map(E).join('<br>')+'</p></details>';
   const losses=plan.losses;
   modal('更新快照 · 核对变化',
     '<p>'+E(D[key].title)+' → '+E(replacement.title)+'</p>'+
     '<p>匹配 '+plan.matched+' · 缺失 '+plan.removed.length+' · 新增 '+plan.added.length+' · 冲突 '+plan.conflicts.length+'</p>'+
     (replacement.excluded?'<p>新版为部分导出。缺失只表示不在本次快照中。</p>':'')+
     report('同编号但身份不符，不继承位置',plan.conflicts)+report('缺失',plan.removed)+
     report('新增',plan.added)+report('匹配项中字段有变化',plan.edited)+
     '<p>关系结构'+(plan.relationsChanged?'有变化':'一致')+'。移除 '+losses.positions+
     ' 个位置，解除 '+losses.stamps+' 个图章，移除 '+losses.ranges+' 个空范围。失去锚点的便签 '+losses.notes+' 张、标记 '+losses.marks+' 个。另有 '+losses.threads+' 条临时连线失去端点，保留在列表中。</p>'+
     '<p>请核实文件来自同一资料库。确认后保留匹配位置与自定义名称，新增对象不加入旧选编。清空搜索、局部视图与编辑历史，不能撤销。原文件不变。</p>'+
     '<div class="actions"><button data-act="dismiss-local">取消</button><button data-act="apply-update">确认更新</button></div>');
 }catch(error){
   if(valid())modal('未更新快照','<p>'+E(error.message)+'</p><button data-act="dismiss-local">返回</button>');
 }finally{presentationBusy=false}
}
function replaceSource(key,d){
 for(const n of D[key].nodes)origins.delete(n.id);
 D[key]=d;sourceNames[key]=d.title;
 for(const n of d.nodes)origins.set(n.id,key);
}
function applyUpdate(){
 const plan=updatePreview;updatePreview=null;
 if(!plan||!privateSession||plan.epoch!==presentationEpoch||importing)return;
 const key=plan.dataset,previous=D[key],active=activePresentation();
 const oldLayouts=privateLayouts,oldHistory=privateHistory;
 function show(d,layouts,history){
   replaceSource(key,d);
   privateLayouts=layouts;privateHistory=history;
   historyHead=null;historyPast=[];historyFuture=[];pendingHistory=null;
   pickerChosen.clear();blocks=[];
   clearLocalPanels();
   restorePresentationWorkspace(active);
 }
 presentationEpoch++;cancelPlacement();$('dialog').close();
 try{
   show(plan.replacement,plan.layouts,null);
   toast('已更新快照 · 保留 '+plan.matched+' 个匹配对象');
 }catch(error){
   show(previous,oldLayouts,oldHistory);
   toast('更新失败，已恢复旧快照和画布');
 }
}
function layoutSetting(){return '<label><input type="checkbox" id="dynamic-layout"'+(map.dynamic()?' checked':'')+'>连续力导向（固定节点与图章不动）</label>'}
function settings(){if(!composing&&current().localImport){modal('本地只读快照',refreshControls()+'<p>只读浏览导出的对象。可将图中当前显示的内容作为一个范围加入自由画布。</p>'+ (visible.length?btnA('send-view','＋ 当前图加入画布（'+visible.length+' 项）'):'')+layoutSetting()+'<label>关系层</label>'+Object.entries(M.LAYERS).map(([k,v])=>'<label><input type="checkbox" data-layer="'+k+'"'+(S.layers.includes(k)?' checked':'')+'>'+E(v)+'</label>').join('')+'<div class="actions"><button data-act="apply-composition-settings">应用</button><button data-act="theme">浅色 / 深色</button></div>');return}if(composing){modal('自由画布设置',refreshControls()+'<p>各资料源相互独立。自由画布不修改记录。</p>'+btnA('edition-ranges','按范围选编…')+btnA('edition-all','选编整个画布…')+layoutSetting()+'<label>关系层</label>'+Object.entries(M.LAYERS).map(([k,v])=>'<label><input type="checkbox" data-layer="'+k+'"'+(S.layers.includes(k)?' checked':'')+'>'+E(v)+'</label>').join('')+'<div class="actions"><button data-act="apply-composition-settings">应用</button><button data-act="theme">浅色 / 深色</button></div>');return}modal('图谱设置','<label>资料源<select id="dataset">'+Object.entries(D).map(([k,d])=>'<option value="'+k+'"'+(S.dataset===k?' selected':'')+'>'+E(d.title)+'</option>').join('')+'</select></label>'+layoutSetting()+'<label>关系层</label>'+Object.entries(M.LAYERS).map(([k,v])=>'<label><input type="checkbox" data-layer="'+k+'"'+(S.layers.includes(k)?' checked':'')+'>'+E(v)+'</label>').join('')+'<label><input type="checkbox" id="show-all"'+(S.expanded?' checked':'')+'>显示根据、材料、尝试等记录</label><label><input type="checkbox" id="auto-preview"'+(autoPreview?' checked':'')+'>近距离自动预览焦点（可选）</label><label>局部深度<select id="depth"><option value="1"'+(S.depth===1?' selected':'')+'>1</option><option value="2"'+(S.depth===2?' selected':'')+'>2</option><option value="3"'+(S.depth===3?' selected':'')+'>3</option></select></label><label>历史记录上界 #<output id="range-out">'+S.through+'</output><input style="width:100%" id="through" type="range" min="1" max="'+max()+'" value="'+S.through+'"></label><div class="actions"><button data-act="apply-settings">应用</button><button data-act="theme">浅色 / 深色</button><button data-act="reset">重置布局</button>'+'</div><p>候选线索与明确记录分层；历史快照仅查看，不写回。</p>')}
function switchDataset(k){persist();const wasLocal=current().localImport;S.dataset=k;S.group='';S.sourceId=null;S.status='';S.focus=null;S.local=false;S.localRoot=null;if(wasLocal||current().localImport)S.expanded=false;S.through=max();S.page=0;S.query='';S.extras=[];traceFrom=null;backstack=[];tabs=[];$('search').value=$('quick-search').value='';restoreLayout();refresh()}
function setComposition(on){composing=on;document.body.classList.toggle('composing',on);$('compose').setAttribute('aria-pressed',on);$('compose').textContent=on?'返回浏览':'自由画布';$('add-block').hidden=!on}
function resetScope(k){S.dataset=k;S.group='';S.sourceId=null;S.status='';S.focus=null;S.local=false;S.localRoot=null;S.through=D[k].maxThrough??M.MAX_SEQ;S.page=0;S.query='';S.extras=[];S.expanded=false;traceFrom=null;backstack=[];tabs=[];readingD=false;$('drawer').hidden=true;$('details').replaceChildren();$('search').value=$('quick-search').value=''}
async function importLocal(file){
 if(!file||importing||presentationBusy||$('dialog').open)return;importing=true;
 try{
   if(file.size>AtlasWorkspace.MAX_BYTES)throw Error('只接受 8 MiB 以内快照或 24 MiB 以内工作区');
   const epoch=presentationEpoch,key='local-'+(++localCounter),name=file.name.replace(/\.json$/i,'').slice(0,80),text=await file.text();
   if(epoch!==presentationEpoch)return;
   if(/"atlas-workspace\//.test(text)&&AtlasWorkspace.accepts(JSON.parse(text.replace(/^\uFEFF/,'')).schema)){
     await previewWorkspaceOpen(text,epoch);return;
   }
   const d=AtlasWorkspace.source(text,key,name);
   presentationEpoch++;pendingPresentation=null;pendingPresentationExport=null;
   // No mutation or persistent writes before validation succeeds.
   cancelPlacement();persist();
   if(!privateSession){demoBefore={dataset:S.dataset,composing,layers:[...S.layers],depth:S.depth,expanded:S.expanded};privateSession=true;privateLayouts={};privateHistory=null;privateCamera=null}
   D[key]=d;sourceNames[key]=d.title;for(const n of d.nodes)origins.set(n.id,key);
   $('toast').hidden=true;setComposition(false);resetScope(key);S.layers=['recorded','derived'];restoreLayout();refresh();
   if(!$('dialog').open){modal('本地快照已导入','<p>'+E(d.description)+'</p><p>'+d.nodes.length+' 个对象 · '+d.edges.length+' 条显式记录/候选/编注关系（分层显示）</p><p><b>'+(window.AtlasWindow?'切换聊天或面板后，资料仍在本窗口。换人使用前请清除。':'只在本页内存。')+'</b> 私人文本、编号、文件名、布局和撤销历史均不保存到浏览器存储。刷新或清除后可重新导入。'+(window.AtlasWindow?'仅在你确认后将预览内容交给请求会话，不写回问学。':'无联网、不上传、不写回。')+'</p><div class="actions"><button data-act="dismiss-local">查看图谱</button></div>')}
 }catch(error){toast('未导入：'+String(error.message||'格式错误').slice(0,130))}
 finally{importing=false;$('local-file').value=''}
}
function clearLocalPanels(){
 // Hidden navigation panes are not re-rendered when returning to a canvas.
 for(const id of ['dialog-body','details','matches','quick-matches','composition-nav',
   'selection-tools','tip','reading-tabs','groups','filters','revisit','semantic-legend',
   'hidden-range-labels','drawer-label','directory','density-relation-summary']){
   $(id).replaceChildren();
 }
}
function closeLocalSession(){
 window.AtlasWindow?.reset();
 if(!privateSession)return;presentationEpoch++;pendingPresentation=null;pendingPresentationExport=null;cancelPlacement();$('dialog').close();const original=demoBefore||{dataset:'personal',composing:false,layers:['recorded','derived']};
 // Discard private source and all private layout/history state before returning
 // to the original persisted demo. No private content is ever serialized.
 for(const [key,d] of Object.entries(D))if(d.localImport){for(const n of d.nodes)origins.delete(n.id);delete D[key];delete sourceNames[key]}
 privateLayouts={};privateHistory=null;privateCamera=null;historyPast=[];historyFuture=[];historyHead=null;pendingHistory=null;blocks=[];cards.clear();blockedAuto.clear();multi.clear();annotationMulti.clear();pickerChosen.clear();privateSession=false;demoBefore=null;
 map.restore(null);
 clearLocalPanels();
 $('toast').hidden=true;S.depth=original.depth??2;
 setComposition(original.composing);resetScope(original.dataset);S.layers=original.layers;S.expanded=!!original.expanded;restoreLayout();refresh();toast('已清除本地会话，原文件未改动');
}
// Explicit portable layout asset. All normal persist() calls while private
// remain memory-only; these commands are the only file download/load path.
function activePresentation(){return {dataset:S.dataset,composing,expanded:S.expanded,layers:[...S.layers],depth:S.depth}}
async function preparePresentationSave(){
 if(!privateSession||presentationBusy)return;
 if(!Object.values(D).some(d=>d.localImport)){cancelPlacement();persist();previewWorkspaceSave();return}
 presentationBusy=true;const epoch=presentationEpoch;
 try{
  cancelPlacement();persist();
  const file=await AtlasPresentation.create({...D},structuredClone(privateLayouts),activePresentation(),structuredClone(privateCamera));
  if(!privateSession||epoch!==presentationEpoch)return;
  pendingPresentationExport=file;
  modal('保存呈现方案','<p><b>下载布局 JSON</b> 只含记录键、结构校验指纹、坐标、固定与图章成员、画布范围、密度、展开及偏好。不会包含疑问正文、原话、解释、根据全文、源文件名、便签、标记或撤销历史。</p><p>为避免把原文意外带出，自定义图章/范围名称也不保存；恢复时使用编号。记录键与布局仍可能反映私人研究，请自行保管。重开 Atlas 后先导入原快照，再恢复方案。</p><p>本方案 '+file.sources.length+' 个资料源、'+file.workspaces.length+' 个工作区；经典图谱视野重新适应，自由画布镜头保留。</p><p>若需恢复便签、资料和布局，请另存含所有快照原文及便签修订的私人工作区。</p><div class="actions"><button data-act="download-presentation">下载布局 JSON</button><button data-act="preview-workspace">另存私人工作区（含全文）…</button></div>');
 }catch(e){if(privateSession&&epoch===presentationEpoch)toast('未保存：'+String(e.message||'方案编码错误').slice(0,130))}
 finally{presentationBusy=false}
}
let pendingWorkspace=null;
function previewWorkspaceSave(){
 if(!privateSession)return;
 pendingPresentationExport=null;
 const rows=Object.values(D).filter(d=>d.localImport).map(d=>
   '<li>'+E(d.title)+' · '+d.nodes.length+' 个对象</li>').join('');
 modal('另存私人工作区',(!rows?'<p>此明文文件含演示画布的布局、便签、文本和文字修订。重开时点“导入”恢复。</p>':'<p><b>此文件是明文，包含下列所有快照的完整 JSON。</b> 即使是未展示、未选中、隐藏的字段也会一起保存。含所有便签及文字修订历史。请先核对来源，勿上传或公开分享。</p><ul>'+rows+'</ul>')+
  '<p>同时保留画布标记、临时连线及全部修订、布局、图章与范围名称、画布选中项和镜头。不会打包撤销历史或搜索词。重开后用“导入”选择此文件。</p>'+
  '<label><input type="checkbox" id="workspace-consent"> 我确认保存上述完整资料到本机</label>'+
  '<div class="actions"><button data-act="dismiss-local">取消</button><button data-act="download-workspace" disabled>下载私人工作区</button></div>');
 $('workspace-consent').onchange=e=>document.querySelector('[data-act="download-workspace"]').disabled=!e.target.checked;
}
async function saveWorkspace(){
 const consent=$('workspace-consent');
 if(!privateSession||presentationBusy||!consent?.checked)return;
 const epoch=presentationEpoch;
 presentationBusy=true;
 try{
   const view={focus:composing&&!included().has(S.focus)?null:S.focus,reading:readingD,camera:map.camera()};
   const text=await AtlasWorkspace.create({...D},structuredClone(privateLayouts),activePresentation(),privateCamera,view);
   if(epoch!==presentationEpoch||!$('dialog').open||!consent.isConnected||!consent.checked)return;
   downloadJSON(text,'Atlas-私人工作区.atlas.json');
   $('dialog').close();toast('已发起私人工作区下载，请妥善保管');
 }catch(error){
   if(consent.isConnected&&$('dialog').open)modal('未保存工作区','<p>'+E(error.message)+'</p>');
 }finally{presentationBusy=false}
}
async function previewWorkspaceOpen(text,epoch,onOpen){
 if(privateSession)throw Error('请先保存并清除本地会话，或在新的 Atlas 页面导入私人工作区');
 const plan=await AtlasWorkspace.parse(text,D);
 if(epoch!==presentationEpoch||privateSession||$('dialog').open)return;
 pendingWorkspace={epoch,plan,onOpen};
 modal('打开私人工作区','<p>将载入 '+plan.imports.length+' 份完整快照、'+plan.count+' 个对象和 '+
   (plan.layouts.composition?.blocks.length||0)+' 个画布范围，'+(plan.layouts.composition?.notes?.length||0)+' 张便签，'+(plan.layouts.composition?.marks?.length||0)+' 个标记，'+(plan.layouts.composition?.threads?.length||0)+' 条临时连线。仅打开可信文件。文件校验无法证明来源。</p>'+
   '<ul>'+plan.imports.map(d=>'<li>'+E(d.version)+' · '+d.nodes.length+' 个对象</li>').join('')+'</ul>'+
   '<p>原记录保持只读。'+(window.AtlasWindow?'资料在本窗口跨聊天保留，换人前请清除。':'资料仅保留在当前页面内存中。')+'</p>'+
   '<div class="actions"><button data-act="dismiss-local">取消</button><button data-act="apply-workspace">确认打开</button></div>');
}
function openWorkspace(){
 const pending=pendingWorkspace;pendingWorkspace=null;
 if(!pending||pending.epoch!==presentationEpoch||privateSession)return;
 const {imports,layouts,active,view}=pending.plan;
 cancelPlacement();persist();presentationEpoch++;$('dialog').close();
 demoBefore={dataset:S.dataset,composing,layers:[...S.layers],depth:S.depth,expanded:S.expanded};
 privateSession=true;privateLayouts=layouts;privateHistory=null;privateCamera=layouts.composition?.map.camera??null;
 try{
   for(const d of imports){
     D[d.id]=d;sourceNames[d.id]=d.title;
     for(const n of d.nodes)origins.set(n.id,d.id);
     localCounter=Math.max(localCounter,Number(d.id.slice(6)));
   }
   clearLocalPanels();
   restorePresentationWorkspace(active);
   if(view.focus&&V.byId.has(view.focus)){
     S.focus=view.focus;readingD=view.reading;
     if(!composing&&!visible.includes(view.focus)){S.local=true;S.localRoot=view.focus}
     refresh();
   }
   map.resumeCamera(view.camera);persistCamera();
   pending.onOpen?.();toast('工作区已打开 · 原文件未改动');
 }catch{
   closeLocalSession();toast('工作区无法显示，已返回演示');
 }
}
function downloadJSON(text,filename){
 const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');
 a.href=url;a.download=filename;a.hidden=true;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function downloadPresentation(){
 if(!privateSession||!pendingPresentationExport)return;
 const file=pendingPresentationExport;pendingPresentationExport=null;
 downloadJSON(JSON.stringify(file,null,2),'Atlas-呈现方案.json');
 $('dialog').close();toast('已发起本地布局下载；原记录未改动')
}
async function preparePresentationRestore(file){
 if(!privateSession||!file||presentationBusy)return;
 presentationBusy=true;const epoch=presentationEpoch;
 try{
  if(file.size>AtlasPresentation.MAX_BYTES)throw Error('方案文件超过 8 MiB');
  const sourceKeys=Object.keys(D).join('|'),plan=await AtlasPresentation.plan(await AtlasPresentation.parse(await file.text()),D);
  if(!privateSession||epoch!==presentationEpoch||sourceKeys!==Object.keys(D).join('|'))return;
  pendingPresentation={plan,epoch,sourceKeys};const r=plan.report,exact=r.sources.every(s=>s.exact);
  modal(exact?'呈现方案 · 完全结构匹配':'呈现方案 · 部分兼容','<div class="presentation-report"><div class="presentation-stat"><b>'+r.matched+'</b><small>匹配记录键</small></div><div class="presentation-stat"><b>'+r.missing+'</b><small>缺失 / 不兼容</small></div><div class="presentation-stat"><b>'+r.added+'</b><small>新增记录</small></div></div><p>'+r.sources.map(s=>E(sourceNames[s.current]||s.format)+'：'+(s.exact?'结构一致':'匹配 '+s.matched+'、缺失 '+s.missing+'、新增 '+s.added)+(s.conflicts?'（'+s.conflicts+' 个同编号类型/来源不一致，不恢复）':'')).join('<br>')+'</p><p>将恢复 '+r.positions+' 个位置（跨工作区计数）；移除失效图章 '+r.droppedStamps+'、范围 '+r.droppedRanges+'；成员部分恢复图章 '+r.partialStamps+'、范围 '+r.partialRanges+'。新增对象使用正常布局，不自动加入原选编范围。</p><p><b>确认应用后</b>，替换匹配资料源及方案内自由画布的呈现方案，开启新的撤销历史。未包含的独立工作区保留。原记录和原合成浏览器布局不改。可先取消并另存当前方案。</p><div class="actions"><button data-act="apply-presentation">确认应用方案</button></div>');
 }catch(e){pendingPresentation=null;if(privateSession&&epoch===presentationEpoch){modal('未应用呈现方案','<p>'+E(String(e.message||'方案校验失败'))+'</p><p>当前布局、范围、资料源和原始记录未改动。</p><div class="actions"><button data-act="dismiss-local">返回当前画布</button></div>')}}
 finally{presentationBusy=false;$('presentation-file').value=''}
}
function restorePresentationWorkspace(a){
 setComposition(a.composing);resetScope(a.dataset);S.layers=[...a.layers];S.expanded=a.expanded;S.depth=a.depth;
 restoreLayout();refresh()
}
function applyPresentation(){
 const pending=pendingPresentation;pendingPresentation=null;if(!pending||!privateSession)return;
 if(pending.epoch!==presentationEpoch||pending.sourceKeys!==Object.keys(D).join('|')){toast('资料源已改变，请重新选择方案并校验');$('dialog').close();return}
 const {plan}=pending;cancelPlacement();persist();
 // Full validation took place before preview. Keep a reversible in-memory
 // rollback until rendering completes; nothing touches the demonstration store.
 const backup={layouts:privateLayouts,camera:privateCamera,history:privateHistory,active:activePresentation()};
 try{
  if(plan.layouts.composition&&privateLayouts.composition){
    const old=privateLayouts.composition,next=plan.layouts.composition;
    next.notes=structuredClone(old.notes||[]);next.marks=structuredClone(old.marks||[]);
    const ids=new Set(next.blocks.flatMap(b=>b.ids));
    next.threads=structuredClone(old.threads||[]);AtlasThreads.reconcile(next.threads,ids);
    AtlasMarks.detach(next.marks,new Set(next.marks.map(m=>m.anchor).filter(id=>id&&!ids.has(id))),new Map(old.map.locations));
    AtlasNotes.detach(next.notes,new Set(next.notes.map(n=>n.anchor).filter(id=>id&&!ids.has(id))),new Map(old.map.locations));
  }
  privateLayouts={...privateLayouts,...plan.layouts};
  if(Object.hasOwn(plan.layouts,'composition'))privateCamera=plan.layouts.composition.map.camera;
  privateHistory=null;historyHead=null;historyPast=[];historyFuture=[];pendingHistory=null;
  $('dialog').close();restorePresentationWorkspace(plan.active);
  const r=plan.report;toast('方案已应用 · 匹配 '+r.matched+' / 缺失 '+r.missing+' / 新增 '+r.added+' · 原记录未改');
 }catch(e){
  privateLayouts=backup.layouts;privateCamera=backup.camera;privateHistory=backup.history;historyHead=null;historyPast=[];historyFuture=[];pendingHistory=null;
  restorePresentationWorkspace(backup.active);toast('应用未完成，已恢复应用前布局');
 }
}
function toast(text){$('toast').textContent=text;$('toast').hidden=false;clearTimeout(timer);timer=setTimeout(()=>$('toast').hidden=true,3000)}
function act(a){let n=selected();switch(a){
 case 'dismiss-local':$('dialog').close();break;
 case 'inspect-original':if(n)inspectOriginal(n);break;
 case 'edition-ranges':chooseEditionRanges();break;
 case 'edition-all':previewEdition(true);break;
 case 'edition':previewEdition();break;
 case 'connect':editThread(null,[...multi].filter(id=>visible.includes(id)));break;
 case 'preview-workspace':previewWorkspaceSave();break;
 case 'download-workspace':saveWorkspace();break;
 case 'apply-workspace':openWorkspace();break;
 case 'download-presentation':downloadPresentation();break;
 case 'apply-presentation':applyPresentation();break;
 case 'update-file':chooseUpdate();break;
 case 'apply-update':applyUpdate();break;
 case 'confirm-close-local':closeLocalSession();break;
 case 'send-selection':sendToCanvas([...multi],'选编 · '+(S.group||sourceNames[S.dataset]));break;
 case 'send-view':sendToCanvas(visible,S.local?'附近 · '+V.byId.get(S.localRoot).title:S.group||sourceNames[S.dataset]);break;
 case 'add-to-canvas':if(n){const id=n.id,title=n.title;toggleCompose();addBlock([id],title)}break;
 case 'remove-selected':{const ids=new Set(multi.size?[...multi]:n?[n.id]:[]);blocks=blocks.map(b=>({...b,ids:b.ids.filter(id=>!ids.has(id))})) .filter(b=>b.ids.length);pruneComposition();clearSelection();renderBlocks();renderMap();persist();break}
 case 'picker':picker();break;
 case 'pick-check':for(const x of pickResults())pickerChosen.add(x.id);pickRender();break;
 case 'pick-clear':pickerChosen.clear();pickRender();break;
 case 'pick-domain':pickFinish(true);break;
 case 'pick-add':pickFinish(false);break;
 case 'add-single':if(n)addBlock([n.id],n.title);break;
 case 'apply-composition-settings':if($('dynamic-layout'))map.setDynamic($('dynamic-layout').checked);S.layers=[...document.querySelectorAll('[data-layer]:checked')].map(x=>x.dataset.layer);$('dialog').close();refresh();break;
 case 'toggle-card':toggleCard(n?.id);break;case 'hide-auto':if(n){blockedAuto.add(n.id);renderMap();persist()}break;
 case 'read':if(n){readingD=true;renderDetail()}break;
 case 'pin-selected':map.pinMany([...multi],true);renderSelection();break;
 case 'unpin-selected':map.pinMany([...multi],false);renderSelection();break;
 case 'pin':if(n){map.pin(n.id);renderSelection()}break;
 case 'clear-multi':setMultiMode(false);renderSelection();break;
 case 'fold-annotations':{const ns=notes.filter(n=>annotationMulti.has(n.id)),expand=ns.every(n=>n.collapsed);for(const n of ns){if(expand)delete n.collapsed;else n.collapsed=true}showNotes();renderSelection();persist();break}
 case 'delete-annotations':{notes=notes.filter(n=>!annotationMulti.has(n.id));marks=marks.filter(m=>!annotationMulti.has(m.id));annotationMulti.clear();showNotes();renderSelection();persist();break}
 case 'expand-multi':{const ids=[...multi].filter(id=>visible.includes(id));const collapse=ids.every(id=>cards.has(id));for(const id of ids){if(collapse){cards.delete(id);blockedAuto.add(id)}else{cards.add(id);blockedAuto.delete(id)}}renderMap();break}
 case 'lock':modal('组成图章','<p>图章只保存节点之间的空间位置。它不是新的求索关系。</p><label>图章名称<input id="stamp-name" value="问题与理解" maxlength="32"></label><div class="actions"><button data-act="confirm-lock">固定相对位置</button></div>');break;
 case 'confirm-lock':{const name=$('stamp-name').value.trim()||'未命名图章';if(map.lock([...multi],name)){setMultiMode(false);$('dialog').close();toast('图章已固定；拖动任一成员可整体移动')}else toast('请选择未成组的两个以上节点');renderSelection();break}
 case 'select-stamp':{const st=map.stampFor(n.id);if(st){multi=new Set(st.members.filter(id=>visible.includes(id)));multiMode=true;map.setMulti(multi);renderSelection()}break}
 case 'release':{const st=map.stampFor(n.id);if(st){map.release(st.id);toast('图章已解除，节点保留当前位置')}setMultiMode(false);renderSelection();break}
 case 'arrange-overlap':{const ids=map.overlapping(n.id).filter(id=>!map.stampFor(id));if(ids.length>=2&&map.arrange(ids)){renderMap();toast('只调整重叠的未固定组合')}else toast('重叠中含固定图章；请拖动或解除固定后整理');break}
 case 'arrange':{if(map.arrange([...multi])){toast('仅移动已选节点；确认后可固定成图章');renderMap()}break}
 case 'settings':settings();break;case 'local':enterLocal();break;case 'trace':traceFrom=n.id;toast('选择另一项，即可查看关系路径');break;case 'cancel-trace':traceFrom=null;map.trace();renderDetail();break;case 'handoff':modal('求索草稿 · 手动复制','<p>交给 DSH、Codex 或第二读者前可编辑草稿。此处不会发送。</p><label>目标<select id="handoff-target"><option>DSH</option><option>Codex</option><option>第二读者</option></select></label><textarea id="draft">'+E('继续追究：'+n.title+'\n'+n.text+'\n来源：'+(n.source?.title||n.entry)+' · '+(n.source?.loc||'#'+n.seq))+'</textarea><p>选中草稿后可自行复制。此处不会把内容发给 Agent。</p>');break;
 case 'annotation':if(privateSession){toast('本地会话只读：本轮不创建额外编注关系。');break}modal('编注关联 · 不修改原记录','<label>关联另一内容<select id="ann-to">'+V.nodes.filter(x=>x.id!==n.id).slice(0,150).map(x=>'<option value="'+E(x.id)+'">'+E(x.title)+'</option>').join('')+'</select></label><label>编注<textarea id="ann-note" placeholder="说明为什么连接"></textarea></label><button data-act="save-annotation">保存本次演示编注</button>');break;case 'save-annotation':S.extras.push({id:'a'+Date.now(),from:n.id,to:$('ann-to').value,role:'editorial',layer:'editorial',note:$('ann-note').value,seq:S.through});if(!S.layers.includes('editorial'))S.layers.push('editorial');$('dialog').close();refresh();break;
 case 'apply-settings':if($('dynamic-layout'))map.setDynamic($('dynamic-layout').checked);{const key=$('dataset').value;const visibilityOnly=key===S.dataset&&S.expanded!==$('show-all').checked&&S.depth===+$('depth').value&&S.through===+$('through').value&&JSON.stringify(S.layers)===JSON.stringify([...document.querySelectorAll('[data-layer]:checked')].map(x=>x.dataset.layer));S.layers=[...document.querySelectorAll('[data-layer]:checked')].map(x=>x.dataset.layer);S.depth=+$('depth').value;S.expanded=$('show-all').checked;autoPreview=$('auto-preview').checked;map.setAuto(autoPreview);S.through=+$('through').value;$('dialog').close();if(key!==S.dataset)switchDataset(key);else if(visibilityOnly)map.preserveView(refresh);else refresh();break}
 case 'theme':document.body.classList.toggle('dark');break;case 'reset':modal('重置本资料源布局？','<p>释放定点、图章和手动布置，清除展开卡片。不修改内核记录。</p><button data-act=confirm-reset>确认重置</button>');break;case 'confirm-reset':cards.clear();blockedAuto.clear();multi.clear();annotationMulti.clear();readingD=false;map.reset();setMultiMode(false);$('dialog').close();renderMap();break;}}
document.addEventListener('dragover',e=>{if(e.dataTransfer?.types.includes('Files'))e.preventDefault()});document.addEventListener('drop',e=>{if(!e.dataTransfer?.types.includes('Files'))return;e.preventDefault();if(e.dataTransfer.files.length!==1){toast('一次请选择一个 JSON 快照');return}importLocal(e.dataTransfer.files[0])});$('save-presentation').onclick=preparePresentationSave;$('restore-presentation').onclick=()=>$('presentation-file').click();$('presentation-file').onchange=e=>preparePresentationRestore(e.target.files[0]);$('update-file').onchange=e=>previewUpdate(e.target.files[0]);
$('dialog').addEventListener('close',()=>{
 if($('dialog').open)return;
 pendingWorkspace=null;updateRequest=null;updatePreview=null;pendingPresentation=null;pendingPresentationExport=null;
 $('dialog-body').replaceChildren();
});$('import-local').onclick=()=>$('local-file').click();$('local-file').onchange=e=>importLocal(e.target.files[0]);$('close-local').onclick=()=>modal('清除本地会话？','<p>本次导入的所有本地资料、混排布局和编辑历史都将从页面内存清除。'+(window.AtlasWindow?'已保存的 DSH 存档仍保留，可从“存档”重新打开。':'')+'不修改任何原文件。原来的合成演示布局保留。</p><button data-act="confirm-close-local">清除并返回演示</button>');
 $('undo-layout').onclick=()=>historyStep(false);$('redo-layout').onclick=()=>historyStep(true);$('cancel-placement').onclick=cancelPlacement;$('compose').onclick=toggleCompose;$('add-block').onclick=picker;$('select-mode').onclick=()=>setMultiMode(!multiMode);$('nav-toggle').onclick=()=>setNav(!nav);$('close-nav').onclick=()=>setNav(false);$('scope').onclick=()=>{if(S.local){leaveLocal();return}if(!S.focus){toast('先选择一个节点再看局部');return}enterLocal()};$('catalog-back').onclick=()=>{if(S.local){S.local=false;S.localRoot=null;S.focus=null;readingD=false;refresh()}else if(S.sourceId){openTopic(S.group)}else openTopic('')};$('expand').onclick=()=>map.preserveView(()=>{S.expanded=!S.expanded;renderMap()});$('layers').onclick=settings;$('fit').onclick=()=>{map.fit();persistCamera()};$('plus').onclick=()=>map.zoom(1.25);$('minus').onclick=()=>map.zoom(.8);$('close').onclick=closeDetail;$('back').onclick=()=>{const last=backstack.pop();if(last){S.focus=last;renderMap();renderDetail()}};$('pin-read').onclick=()=>{if(S.focus&&!tabs.includes(S.focus)){tabs.push(S.focus);renderTabs()}else toast('已保留在阅读标签')};$('dialog-close').onclick=()=>$('dialog').close();
$('help').onclick=()=>modal('Atlas · 空间编排','<h3>写便签和文本</h3><p>点击底部的便签或文本，再双击自由画布空白处。按 Enter 可在中央新建。Esc 取消，Ctrl + Enter 保存。列表中可查阅和关联记录。关闭前另存私人工作区以保留文字。</p><h3>高亮与圈画</h3><p>点底部“标记”，选择样式和颜色。按住拖动画出范围，或点节点让标记跟随它。拖动边缘可移动，点击边缘或从列表中编辑、定位和恢复旧版。标记仅保存在私人工作区或 DSH 存档里。</p><h3>浏览与内容</h3><p>点击节点显示少量上下文操作。直接点击小节点或按空格，文字从其原位置展开；卡片和节点参与连续力导向；标题在下方，不作为碰撞实体。拖动卡片边缘或四角调整大小，+/− 改文字与类型图标，正文可滚动。WASD / 方向键或中键拖动画布，左键拖空白框选、左键拖节点（不自动固定）。固定工具也可直接框选批量固定或解除。</p><h3>语义缩放</h3><p>缩远或独立概览时，已登记分类、真实来源地标和代表问法按空间逐级显现；分类轮廓不代表语义边。点击地标可聚焦或打开原记录，靠近后具体对象逐级出现，细看可恢复原位摘录。近距离可选自动预览焦点，默认关闭。卡片是节点的展开形态，新增、展开、缩放卡片或解除固定时启动连续力导向，逐帧自然收敛；已有范围、固定点与图章保留。遇到固定对象相叠，可解除固定或手动移动；在设置里可关闭动态排布。</p><h3>空间图章</h3><p>左键框选多个节点，Shift+框选追加，或打开多选；可先局部排布，再组成图章。左键拖动任一成员，所有成员同步平移。选中图章后可解除，解除后保留当前位置，邻近内容可重新排布。图章仅是布局，虚线轮廓不是内核关系。</p><h3>保存与范围</h3><p>自由画布支持撤销/重做（Ctrl+Z / Ctrl+Shift+Z）；视野平移与缩放不占编辑历史。' + (window.AtlasWindow?'切换聊天时，本窗口仍保留导入资料。用底部 Agent 核对请求，确认后才会发送本次预览。可在底栏审核署名提案，关闭前请存档或下载私人工作区。':'合成演示布局保存在本机浏览器，私人快照和布局仅在本页内存。') + '导入后可下载仅含布局的呈现方案。另存私人工作区会保存所有快照的完整正文和未展示字段。请妥善保管，重开时通过“导入”恢复。两者均不自动写盘。候选线索默认关闭。可在图谱设置重置当前布局。</p>');
function query(input){S.query=input.value;const other=input===$('search')?$('quick-search'):$('search');other.value=S.query;renderSearch()}
$('search').oninput=e=>query(e.target);$('quick-search').oninput=e=>query(e.target);
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.revealLines&&composing){
 const edge=allEdges.find(e=>e.id===b.dataset.revealLines&&e.fromLine&&e.toLine);
 if(edge)addBlock([edge.from,edge.to],'原理解线 · '+relName(edge));
}else if(b.dataset.blockSize){toggleBlockSize(b.dataset.blockSize)}else if(b.dataset.blockFocus){const block=blocks.find(r=>r.id===b.dataset.blockFocus);if(block){map.fit(block.ids);persistCamera()}}else if(b.dataset.blockRemove){removeBlock(b.dataset.blockRemove)}else if(b.dataset.directoryTopic!==undefined){openTopic(b.dataset.directoryTopic)}else if(b.dataset.source){openSource(b.dataset.source)}else if(b.dataset.group!==undefined){openTopic(b.dataset.group);if(innerWidth<=800)setNav(false)}else if(b.dataset.open)open(b.dataset.open);else if(b.dataset.tabClose){tabs=tabs.filter(x=>x!==b.dataset.tabClose);if(S.focus===b.dataset.tabClose){S.focus=tabs.at(-1)||null;renderMap();renderDetail()}renderTabs()}else if(b.dataset.act)act(b.dataset.act)});
document.addEventListener('change',e=>{if(e.target.id==='picker-source'){pickDomains();pickRender();return}if(e.target.id==='picker-domain'){pickRender();return}if(e.target.matches('[data-pick-id]')){if(e.target.checked)pickerChosen.add(e.target.dataset.pickId);else pickerChosen.delete(e.target.dataset.pickId);pickCounts();return}if(e.target.id==='nav-dataset')switchDataset(e.target.value);if(e.target.id==='status-filter'){S.status=e.target.value;S.page=0;S.local=false;S.localRoot=null;refresh()}});
document.addEventListener('input',e=>{if(e.target.id==='picker-query')pickRender();if(e.target.id==='through')$('range-out').value=e.target.value});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('dialog').open){if(!$('placement-banner').hidden){cancelPlacement();return}if(!$('float-search').hidden){$('float-search').hidden=true;return}if(!$('drawer').hidden){closeDetail();return}if(composing&&map.clearSemanticFocus())return;if(multi.size||multiMode){setMultiMode(false);return}if(S.focus){clearSelection();return}if(nav)setNav(false)}if(e.target.matches('input,textarea,select,[contenteditable=true]')||$('dialog').open)return;if(composing&&(e.ctrlKey||e.metaKey)&&!e.altKey&&['z','y'].includes(e.key.toLowerCase())){e.preventDefault();historyStep(e.key.toLowerCase()==='y'||e.shiftKey);return}if(e.key==='/'){e.preventDefault();if(S.layout==='a'){setNav(true);$('search').focus()}else{$('float-search').hidden=false;$('quick-search').focus()}}if(e.key==='0'){map.fit();persistCamera()}});
for(const input of [$('search'),$('quick-search')])input.addEventListener('keydown',e=>{if(e.key==='Enter'){let match=M.search(V,{query:S.query})[0];if(match)open(match.id)}});
function startAtlas(){
 let active=false;
 try{active=localStorage.getItem('atlas-composer-active')==='1'}catch{}
 setComposition(active);setNav(innerWidth>800);data();restoreLayout();renderNav();renderMap();
}
// In the DSH build the host decides between an initial view and a saved one.
if(/*ATLAS_STANDALONE*/true)startAtlas();
