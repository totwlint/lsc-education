import {strict as a} from 'node:assert';
import {readFileSync} from 'node:fs';
import {handle} from './school-agent/family/assistant.mjs';
const read=k=>readFileSync('资料/'+k+'.jsonl','utf8').trim().split(/\r?\n/).map(JSON.parse);
const ask=(req,mode)=>handle({...req,op:'teacher',mode});
const cards=read('解题方法'),gaps=read('主题追问');
for(const r of cards){
  const {subject,grade,id,topic}=r;
  const query={subject,grade,id};
  a.equal((await ask({subject,grade,topic},'选法')).result.id,id);
  for(const [mode,k] of [['追问','ask'],['例题','demoPrompt'],['迁移','transfer'],['判读','key']]){
    const {result}=await ask(query,mode);
    a.equal(result.content,r[k]);
    a.ok(!Object.hasOwn(result,'key')&&!Object.hasOwn(result,'solution'));
  }
  a.equal((await ask(query,'讲解')).result.solution,r.solution);
  if(grade>7)a.equal((await ask({...query,grade:grade-1},'追问')).total,0);
}
for(const r of gaps){
  const {subject,grade,topic}=r;
  a.equal((await ask({subject,grade,topic},'补缺')).result.guide,r.guide);
}
const q={subject:'数学',grade:9,topic:'二次函数'};
a.equal((await ask(q,'概念')).available,false);
for(const extra of [{grade:6},{raw:'test'},{topic:'../'},{id:'../../'}])await a.rejects(ask({...q,...extra},'选法'));
await a.rejects(ask(q,'判读'));
console.log(JSON.stringify({methods:cards.length,gaps:gaps.length}));
