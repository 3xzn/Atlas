'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./src/threads.js');
const {validate,reconcile,MAX_THREADS,MAX_REVISIONS}=globalThis.AtlasThreads;

const ids=new Set(['node-a','node-b','node-c']);
const rev=over=>({by:'local',at:0,text:'相关',...over});
const thread=over=>({id:'thread-a',from:'node-a',to:'node-b',lost:[],revisions:[rev()],...over});
const without=(object,key)=>{const copy={...object};delete copy[key];return copy};
const isChineseError=error=>error instanceof Error&&/[\u4e00-\u9fff]/.test(error.message);
const ok=(list,set=ids)=>assert.equal(validate(list,set),list);
const bad=(list,set=ids)=>assert.throws(()=>validate(list,set),isChineseError);

test('exposes the API and accepts valid boundary values',()=>{
 assert.deepEqual(Object.keys(globalThis.AtlasThreads).sort(),['MAX_REVISIONS','MAX_THREADS','reconcile','validate']);
 assert.equal(MAX_THREADS,200);
 assert.equal(MAX_REVISIONS,100);
 const longId='thread-'+'a'.repeat(193),longNode='n'.repeat(200);
 assert.equal(longId.length,200);
 const many=Array.from({length:100},(_,i)=>rev({at:i,text:'v'+i}));
 const list=[
  thread({id:longId,from:'node-a',to:longNode,revisions:many}),
  thread({id:'thread-b',from:longNode,to:'node-c',lost:[longNode]}),
  thread({id:'thread-0',from:'node-a',to:'node-x',lost:['node-x'],revisions:[rev({at:8640000000000000,text:' '.repeat(299)+'x'})]}),
  thread({id:'thread-c',from:'node-x',to:'node-y',lost:['node-y','node-x'],revisions:[rev({at:0,text:'\t\n'+'字'.repeat(298)})]}),
 ];
 ok(list,new Set([...ids,longNode]));
 ok([]);
});

test('rejects malformed lists and ids',()=>{
 bad(null);bad({});bad('x');
 bad(Array.from({length:201},(_,i)=>thread({id:'thread-'+i})));
 bad([],null);bad([],{});ok([],new Set());
 ok([thread()],new Set(['node-a','node-b']));
});

test('rejects malformed threads',()=>{
 bad([null]);bad([[]]);bad(['thread']);
 bad([without(thread(),'lost')]);
 bad([{...thread(),extra:1}]);
 bad([thread({id:''})]);
 bad([thread({id:'Thread'})]);
 bad([thread({id:'thread-'})]);
 bad([thread({id:'mark-a'})]);
 bad([thread({id:'thread-A'})]);
 bad([thread({id:'thread-'+'a'.repeat(194)})]);
 bad([thread({id:1})]);
 bad([thread({from:''})]);
 bad([thread({to:''})]);
 bad([thread({from:'n'.repeat(201),lost:['n'.repeat(201)]})]);
 bad([thread({to:undefined})]);
 bad([thread({from:'node-b'})]);
 bad([thread({from:'node-x'})]);
 bad([thread({to:'node-y'})]);
 bad([thread(),thread()]);
});

test('rejects malformed lost',()=>{
 bad([thread({lost:null})]);
 bad([thread({lost:'node-a'})]);
 bad([thread({lost:['node-c']})]);
 bad([thread({lost:['node-x']})]);
 bad([thread({from:'node-x',to:'node-y',lost:['node-x','node-x']})]);
 bad([thread({from:'node-x',to:'node-b',lost:['node-x'],lost2:1})]);
 ok([{...thread({from:'node-x',to:'node-b',lost:['node-x']}),lost:['node-x','node-b']}]);
});

test('rejects malformed revisions',()=>{
 bad([thread({revisions:[]})]);
 bad([thread({revisions:null})]);
 bad([thread({revisions:Array.from({length:101},()=>rev())})]);
 bad([thread({revisions:[rev(),null]})]);
 bad([thread({revisions:[rev(),{...rev(),extra:1}]})]);
 bad([thread({revisions:[without(rev(),'text')]})]);
 bad([thread({revisions:[rev({by:'remote'})]})]);
 bad([thread({revisions:[rev({at:-1})]})]);
 bad([thread({revisions:[rev({at:1.5})]})]);
 bad([thread({revisions:[rev({at:8640000000000001})]})]);
 bad([thread({revisions:[rev({at:'0'})]})]);
 bad([thread({revisions:[rev({text:''})]})]);
 bad([thread({revisions:[rev({text:'   \n\t'})]})]);
 bad([thread({revisions:[rev({text:'x'.repeat(301)})]})]);
 bad([thread({revisions:[rev({text:5})]})]);
 ok([thread({revisions:[rev({at:0,text:'a'.repeat(300)})]})]);
});

test('reconcile records removed endpoints in place and counts affected threads',()=>{
 const list=[
  thread({id:'thread-1'}),
  thread({id:'thread-2',from:'node-a',to:'node-c',lost:['node-c']}),
  thread({id:'thread-3',from:'node-a',to:'node-b'}),
  thread({id:'thread-4',from:'node-x',to:'node-c',lost:['node-x']}),
 ];
 const before=JSON.stringify(list);
 assert.equal(reconcile(list,ids),0);
 assert.equal(JSON.stringify(list),before);

 assert.equal(reconcile(list,new Set(['node-b'])),4);
 assert.deepEqual(list.map(t=>t.lost),[['node-a'],['node-c','node-a'],['node-a'],['node-x','node-c']]);
 assert.deepEqual(list[3].lost,['node-x','node-c']);
 assert.equal(list[3].from,'node-x');
 assert.equal(list[3].to,'node-c');
 ok(list,new Set(['node-b']));

 assert.equal(reconcile(list,new Set(['node-b'])),0);
 assert.deepEqual(list[2].lost,['node-a']);

 assert.equal(reconcile(list,new Set()),2);
 assert.deepEqual(list[0].lost,['node-a','node-b']);
 assert.deepEqual(list[2].lost,['node-a','node-b']);

 assert.equal(reconcile(list,new Set(['node-a','node-b','node-c'])),0);
 assert.deepEqual(list[0].lost,['node-a','node-b']);
 assert.equal(reconcile([],ids),0);
});
