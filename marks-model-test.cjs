'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./src/marks.js');
const {validate,detach,MAX_MARKS,MAX_REVISIONS}=globalThis.AtlasMarks;

const ids=new Set(['node-a','node-b','node-c']);
const rev=over=>({by:'local',at:0,kind:'highlight',color:'amber',x:1.5,y:-2,w:10,h:4,...over});
const mark=over=>({id:'mark-a',anchor:null,lost:null,revisions:[rev()],...over});
const without=(object,key)=>{const copy={...object};delete copy[key];return copy};
const isChineseError=error=>error instanceof Error&&/[\u4e00-\u9fff]/.test(error.message);
const ok=(list,set=ids)=>assert.equal(validate(list,set),list);
const bad=(list,set=ids)=>assert.throws(()=>validate(list,set),isChineseError);

test('exposes the API and accepts valid boundary values',()=>{
 assert.deepEqual(Object.keys(globalThis.AtlasMarks).sort(),['MAX_MARKS','MAX_REVISIONS','detach','validate']);
 assert.equal(MAX_MARKS,200);
 assert.equal(MAX_REVISIONS,100);
 const longId='mark-'+'a'.repeat(195),longAnchor='n'.repeat(200),longLost='l'.repeat(200);
 assert.equal(longId.length,200);
 const boundaryIds=new Set([...ids,longAnchor]);
 const list=[
   mark({id:'mark-a1',anchor:'node-a',revisions:[
     rev({at:8640000000000000,kind:'circle',color:'rose',x:-1e8,y:1e8,w:1e8,h:1e8}),
     rev({at:0,kind:'highlight',color:'blue',x:1e8,y:-1e8,w:1e-6,h:1e-6}),
     rev({at:0,kind:'highlight',color:'mint',x:0,y:0,w:0.5,h:2})
   ]}),
   mark({id:longId,anchor:longAnchor}),
   mark({id:'mark-detached',anchor:null,lost:longLost}),
   mark({id:'mark-old',anchor:null,lost:'node-old'})
 ];
 const snapshot=structuredClone(list);
 ok(list,boundaryIds);
 assert.deepEqual(list,snapshot);
 const full=Array.from({length:MAX_MARKS},(_,i)=>mark({id:`mark-${i}`}));
 ok(full);
 const many=[mark({revisions:Array.from({length:MAX_REVISIONS},(_,i)=>rev({at:i}))})];
 ok(many);
 const empty=[];
 ok(empty);
});

test('rejects bad lists, duplicate ids, invalid ids and mark fields',()=>{
 bad(null);
 bad({});
 bad('marks');
 bad([],{});
 bad(Array.from({length:MAX_MARKS+1},(_,i)=>mark({id:`mark-${i}`})));
 const twice=mark();
 bad([twice,twice]);
 for(const id of ['mark-','mark-A','mark-a_b','mark-a b','note-a','mark-é',7,''])bad([mark({id})]);
 bad([mark({id:'mark-'+'a'.repeat(196)})]);
 bad([without(mark(),'lost')]);
 bad([mark({extra:1})]);
 bad([mark({anchor:'node-missing'})]);
 bad([mark({anchor:7})],new Set([7]));
 bad([mark({anchor:'n'.repeat(201)})],new Set(['n'.repeat(201)]));
 bad([mark({anchor:'node-a',lost:'node-a'})]);
 for(const lost of ['',42])bad([mark({lost})]);
 bad([mark({lost:'l'.repeat(201)})]);
 bad([mark({revisions:null})]);
 bad([mark({revisions:[null]})]);
});

test('rejects invalid revision structure and metadata',()=>{
 bad([mark({revisions:[]})]);
 bad([mark({revisions:Array.from({length:MAX_REVISIONS+1},(_,i)=>rev({at:i}))})]);
 bad([mark({revisions:[without(rev(),'by')]})]);
 bad([mark({revisions:[rev({extra:true})]})]);
 for(const by of ['agent',null,'LOCAL'])bad([mark({revisions:[rev({by})]})]);
 for(const at of [-1,8640000000000001,Number.MAX_SAFE_INTEGER,1.5,NaN,Infinity,'0',null])bad([mark({revisions:[rev({at})]})]);
 for(const kind of ['underline','',null])bad([mark({revisions:[rev({kind})]})]);
 for(const color of ['red','AMBER','violet',null])bad([mark({revisions:[rev({color})]})]);
});

test('rejects non-finite and out-of-range coordinates',()=>{
 for(const key of ['x','y'])
  for(const value of [-1e8-1,1e8+1,Infinity,-Infinity,NaN,'0',null])
   bad([mark({revisions:[rev({[key]:value})]})]);
 for(const key of ['w','h'])
  for(const value of [0,-1,1e8+1,Infinity,-Infinity,NaN,'1',null])
   bad([mark({revisions:[rev({[key]:value})]})]);
});

test('detach mutates marks in place, records lost, and translates all revisions',()=>{
 const list=[
   mark({id:'mark-one',anchor:'node-a',revisions:[rev({x:10,y:-5}),rev({x:-2.5,y:8,kind:'circle',color:'rose'})]}),
   mark({id:'mark-two',anchor:'node-b',revisions:[rev({x:1,y:2})]}),
   mark({id:'mark-three',anchor:'node-c',revisions:[rev({x:3,y:4})]}),
   mark({id:'mark-old',anchor:null,lost:'node-old',revisions:[rev({x:7,y:8})]}),
   mark({id:'mark-five',anchor:'node-a',revisions:[rev({x:0,y:0,color:'blue'})]})
 ];
 const original=structuredClone(list),first=list[0],firstRev=list[0].revisions[0];
 const count=detach(list,new Set(['node-a','node-b','node-z']),new Map([
   ['node-a',{x:100,y:200}],['node-b',{x:-10.5,y:0.5}]
 ]));
 assert.equal(count,3);
 assert.equal(list[0],first);
 assert.equal(list[0].revisions[0],firstRev);
 assert.deepEqual(list[0],{...original[0],anchor:null,lost:'node-a',revisions:[
   {...original[0].revisions[0],x:110,y:195},
   {...original[0].revisions[1],x:97.5,y:208}
 ]});
 assert.deepEqual(list[1],{...original[1],anchor:null,lost:'node-b',revisions:[
   {...original[1].revisions[0],x:-9.5,y:2.5}
 ]});
 assert.deepEqual(list[2],original[2]);
 assert.deepEqual(list[3],original[3]);
 assert.deepEqual(list[4],{...original[4],anchor:null,lost:'node-a',revisions:[
   {...original[4].revisions[0],x:100,y:200}
 ]});
 ok(list);
});

test('detach keeps coordinates when the node position is missing',()=>{
 const list=[mark({id:'mark-gone',anchor:'node-a',revisions:[rev({x:5,y:6}),rev({x:-1,y:2})]})];
 assert.equal(detach(list,new Set(['node-a']),new Map()),1);
 assert.deepEqual(list[0],{...mark(),id:'mark-gone',anchor:null,lost:'node-a',revisions:[
   {...rev({x:5,y:6})},{...rev({x:-1,y:2})}
 ]});
});

test('detach ignores unaffected marks and is idempotent',()=>{
 const list=[
   mark({id:'mark-one',anchor:'node-a',revisions:[rev({x:1,y:2})]}),
   mark({id:'mark-two',anchor:'node-b',revisions:[rev({x:3,y:4})]})
 ];
 const before=structuredClone(list);
 assert.equal(detach(list,new Set(['node-z']),new Map([['node-a',{x:50,y:60}]])),0);
 assert.deepEqual(list,before);
 const removed=new Set(['node-a']),positions=new Map([['node-a',{x:10,y:20}]]);
 assert.equal(detach(list,removed,positions),1);
 const after=structuredClone(list);
 assert.equal(detach(list,removed,positions),0);
 assert.deepEqual(list,after);
 assert.equal(detach(list,removed,new Map([['node-a',{x:999,y:999}]])),0);
 assert.deepEqual(list,after);
 assert.equal(list[0].lost,'node-a');
 assert.deepEqual(list[1],before[1]);
});
