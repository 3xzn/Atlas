// Deterministic synthetic graph shared by loading and motion measurements.
module.exports=function graph(topology='chain'){
const large={version:1,sample:true,questions:[],grounds:[],relations:[]};
for(let i=0;i<300;i++){
 const lines=[];
 for(let j=0;j<8;j++){
   const id='g'+i+'-'+j;
   large.grounds.push({id,text:'合成根据 '+i+' 第 '+j+' 项',source:'示例',status:'active'});
 }
 lines.push({id:'l'+i,answer:'a'+i,status:'open',reason:'合成推理',result:'合成结论',open:'',grounds:large.grounds.slice(-8).map(g=>({id:g.id,note:'',role:'basis'}))});
 large.questions.push({id:'q'+i,text:'第 '+i+' 问 · 对象的适用范围如何划定？',tags:['主题'+i%12],source:'unknown',lines});
 if(i)large.relations.push({from:'q'+(topology==='tree'?Math.floor((i-1)/3):i-1),to:'q'+i,kind:'dependsOn'});
 if(topology==='mesh')for(const step of [3,11,37])if(i>=step)
   large.relations.push({from:'q'+(i-step),to:'q'+i,kind:'dependsOn'});
}
return large;
};
