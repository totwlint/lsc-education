import {strict as a} from 'node:assert';
import {readFileSync} from 'node:fs';
import {handle} from './school-agent/family/assistant.mjs';
const read=k=>readFileSync('资料/'+k+'.jsonl','utf8').trim().split(/\r?\n/).map(JSON.parse);
const ask=(mode,args)=>handle({op:'teacher',subject:'数学',grade:9,mode,...args});
const bank=read('开放练习'),books=read('开放课本'),papers=read('开放测验');
a.equal(bank.length,7589);
a.equal(bank.filter(r=>r.explanation.length>1800).length,15);
a.ok(!bank.some(r=>r.id==='h5-cnc-j100-q4'));
a.ok(bank.find(r=>r.id==='s5-k8aa9517d1c264a288ea75a44537655da').explanation.endsWith('为直径的圆上．'));
a.equal(new Set(bank.map(r=>r.subject)).size,11);
a.equal(new Set(books.map(r=>r.volume)).size,6);
a.equal(papers.length,3);
for(const r of bank){
  const req={subject:r.subject,id:r.id,grade:r.grade||9};
  const front=(await ask('选题',req)).rows[0];
  a.equal(front.question,r.question);a.deepEqual(front.options,r.options);
  for(const f of ['answer','explanation','solution','key'])a.ok(!Object.hasOwn(front,f));
  const back=(await ask('验题',req)).rows[0];
  a.equal(back.answer,r.answer);a.equal(back.explanation,r.explanation);
  a.ok(back.credit&&back.source&&back.licenseUrl&&back.answer);
  if(req.grade>7)a.equal((await ask('选题',{...req,grade:req.grade-1})).rows.length,0);
}
for(const [mode,set] of [['教材',books],['卷源',papers]])for(const r of set){
  const row=(await ask(mode,{id:r.id})).rows[0];
  a.equal(row.text,r.text);a.ok(row.source&&row.credit&&row.licenseUrl);
  if(mode==='卷源')a.ok(row.credit.includes('Access for free at https://openstax.org/'));
}
for(const [mode,topic] of [['选题','反比例函数'],['教材','有理数'],['卷源','多项式']]){
  const r=(await ask(mode,{topic})).rows[0];
  a.ok(r.id);a.notEqual((await ask(mode,{topic,seen:[r.id]})).rows[0]?.id,r.id);
}
a.equal((await ask('卷源',{topic:'多项式',region:'广州'})).rows.length,0);
a.equal((await ask('验题',{id:bank[0].id,subject:'体育'})).rows.length,0);
await a.rejects(ask('验题',{topic:'正数'}));
await a.rejects(ask('选题',{topic:'姓名和电话'}));
a.doesNotMatch(readFileSync('AGENTS.md','utf8'),/原文没有随包|候选题不随包/);
console.log(JSON.stringify({questions:bank.length,books:books.length,papers:papers.length}));
