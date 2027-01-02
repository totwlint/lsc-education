import {strict as a} from 'node:assert';
import {readFileSync} from 'node:fs';
import {handle} from './school-agent/family/assistant.mjs';
const rows=name=>readFileSync('资料/'+name+'.jsonl','utf8').trim().split(/\r?\n/).map(JSON.parse);
const ask=req=>handle({op:'course',...req});
const cards=rows('分层练习'),topics=rows('学习主题'),books=rows('出版书目');
const q=new Set();
for(const r of cards){
  const {id,subject,grade}=r;
  a.ok(!('verify' in r));
  for(const [mode,k] of [['诊断','prompt'],['提示','hint'],['降阶','retry'],['迁移','transfer']]){
    const response=await ask({id,subject,grade,mode});
    a.equal(response.result.content,r[k]);
    a.ok(!('hint' in response.result||'error' in response.result||'retry' in response.result));
    if(mode!=='提示')q.add(r[k]);
  }
  a.equal((await ask({subject,grade,mode:'诊断',topic:r.topic})).result.topic,r.topic);
  a.equal((await ask({id,subject,grade,mode:'诊断',seen:[id]})).total,0);
}
a.equal(q.size,3*cards.length);
for(const {subject,grade,id} of topics)a.equal((await ask({subject,grade,id})).rows[0].id,id);
for(const {subject,grade,isbn} of books)a.equal((await ask({subject,grade,mode:'书目',isbn})).rows[0].isbn,isbn);
const math={subject:'数学',grade:7,mode:'诊断'};
a.equal((await ask({...math,topic:'去括号'})).result.id,'math-03');
a.equal((await ask({...math,topic:'二次函数'})).total,0);
a.equal((await ask({...math,topic:'二次函数',grade:9})).result.id,'math-12');
a.equal((await ask({...math,grade:9,subject:'地理'})).total,0);
a.ok((await ask({...math,grade:9,subject:'地理',review:true})).total>0);
a.equal((await ask({...math,subject:'美术',topic:'音乐'})).total,0);
const exam={...math,grade:9,mode:'试卷索引',category:'中考',year:2025};
a.equal((await ask(exam)).rows[0].city,'广州');
a.equal((await ask({...exam,region:'广州市'})).rows[0].files,3);
a.equal((await ask({...exam,region:'北京'})).rows[0].province,'北京');
for(const r of rows('跨区选题')){
  const got=await ask({mode:'跨区选题',subject:r.subject,grade:9,region:r.region,year:r.year,id:r.id});
  a.equal(got.rows[0].url,r.url);
}
for(const extra of [{grade:6},{mode:'答案'},{raw:'x'},{topic:'../'},{mode:'提示'}])await a.rejects(ask({...math,...extra}));
console.log(JSON.stringify({groups:cards.length,distinct:q.size,topics:topics.length,books:books.length}));
