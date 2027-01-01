import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {recommend,practiceFor,compareMarks} from './adaptive.mjs';
import {checkAnswer,createQuestion} from './practice.mjs';

const event=(result,item=1,form='原题')=>({item,form,result});
const goal=(result,opts={})=>({subject:'数学',evidence:[event(result)],...opts});
const run=(result,opts)=>recommend({goals:[goal(result,opts)]});
const type=(...args)=>run(...args).actions[0].type;

test('同题不同证据改变下一步，原题提示或订正不能冒充独立完成新题',()=>{
  for(const cause of ['运算','依据','建模','时间','概念','审题','前提'])assert.equal(type(cause),cause);
  assert.equal(type('待辨'),'辨因');
  assert.equal(type('跳过'),'暂停');
  assert.equal(type('听懂'),'复述');
  assert.equal(type('提示完成'),'独立验证');
  assert.equal(type('自行订正'),'独立验证');
  assert.equal(type('独立完成'),'收尾');
  const history=[event('建模'),event('提示完成',1,'订正'),event('独立完成',1,'新题')];
  assert.equal(type(null,{evidence:history}),'独立验证');
  history.push(event('独立完成',2,'新题'));
  assert.equal(type(null,{evidence:history}),'收尾');
  assert.equal(type(null,{evidence:history,aim:'考试迁移'}),'迁移验证');
  history.push(event('独立完成',3,'迁移'));
  assert.equal(type(null,{evidence:history,aim:'考试迁移'}),'收尾');
  history.push(event('审题',4,'迁移'));
  assert.equal(type(null,{evidence:history,aim:'考试迁移'}),'审题');
});
test('复现与额外练习由时机和意愿决定，已有证据允许零题结束',()=>{
  assert.equal(type('独立完成',{aim:'保持'}),'留待复查');
  assert.equal(type('独立完成',{aim:'保持',revisit:true}),'独立验证');
  assert.equal(type(null,{aim:'保持',evidence:[event('独立完成',5,'隔次新题')]}),'收尾');
  assert.equal(type('建模',{intent:'只核对'}),'核对');
  assert.equal(type('建模',{intent:'讲解'}),'讲解');
  assert.equal(type('建模',{intent:'倾诉'}),'倾听');
  assert.equal(type('独立完成',{intent:'再练'}),'独立验证');
  assert.equal(type('待辨',{intent:'探索'}),'探索');
  for(const input of [{minutes:0},{paused:true}])assert.equal(recommend({...input,goals:[goal('提示完成')]}).used,0);
  assert.equal(run('独立完成').steps.length,0);
  assert.equal(practiceFor(run('独立完成')),null);
});
test('同一题再错会换讲法，但跨题重复失误才提高排序，已达标不刷题',()=>{
  const history=[event('依据'),event('依据',1,'订正')];
  const trial=()=>recommend({minutes:5,goals:[goal('运算'),goal(null,{subject:'语文',evidence:history}),goal('独立完成',{urgent:true})]});
  let r=trial();
  assert.equal(r.actions[1].type,'换讲法');
  assert.equal(r.actions[1].repeated,false);
  assert.equal(r.steps[0].id,1);
  history.push(event('依据',2,'新题'));
  r=trial();
  assert.equal(r.actions[1].repeated,true);
  assert.deepEqual(r.steps.map(s=>s.id),[2]);
  assert.equal(r.unfinished[0].id,1);
});
test('同口径历史扣分仅作同优先级排序，截止、等级、时间和信息缺失均影响计划',()=>{
  const a=goal('建模',{loss:4,minutes:8}), b=goal('依据',{subject:'英语',loss:2,minutes:2});
  const order=(first,second)=>recommend({goals:[first,second],minutes:10}).steps.map(s=>s.id);
  assert.deepEqual(order(a,b),[2,1]);
  assert.deepEqual(order({...a,required:true},b),[1,2]);
  assert.deepEqual(order({...a,urgent:true},{...b,required:true}),[1,2]);
  assert.deepEqual(order({...a,loss:undefined},b),[1,2]);
  assert.deepEqual(recommend({goals:[a,b]}).steps.map(s=>s.id),[2]);
  assert.equal(recommend({minutes:1,goals:[a,b]}).used,0);
  for(let minutes=1;minutes<=60;minutes++){
    const r=recommend({minutes,goals:[a,b,a,b,a,b]});
    assert(r.used<=minutes);
    assert.equal(r.used,r.steps.reduce((sum,s)=>sum+s.end-s.start,0));
    assert.equal(r.unfinished.length+r.steps.filter(s=>s.id).length,6);
  }
});
test('目标差距用实测分，缺复测、不同口径与离谱得分不报涨幅',()=>{
  assert.equal(compareMarks({before:94,after:100,comparable:false}).change,undefined);
  const base={before:94,outOf:120,target:100,comparable:true};
  assert.equal(compareMarks(base).remaining,6);
  assert.equal(compareMarks(base).change,undefined);
  assert.equal(compareMarks({...base,after:101}).remaining,0);
  assert.equal(compareMarks({...base,after:92.5}).change,-1.5);
  assert.throws(()=>compareMarks({...base,after:130}));
});
test('新题与本机核验联动，只为指定技能出题，换数字不能冒充考试迁移',()=>{
  const target={grade:9,topic:'quadratic',difficulty:1,seed:1,seen:[1]};
  const result=run('提示完成');
  const {question}=practiceFor(result,target);
  assert.notEqual(question.prompt,createQuestion({...target,subject:'数学'}).prompt);
  assert(!('answer' in question));
  assert.equal(checkAnswer(question,'-3').status,'correct');
  assert.equal(practiceFor(result).mode,'按目标选材');
  assert.equal(practiceFor(run('独立完成',{aim:'考试迁移'}),target).mode,'按目标选材');
  assert.throws(()=>practiceFor(result,{...target,topic:'ohm'}));
  assert.equal(practiceFor(recommend({goals:[goal('提示完成')],minutes:2}),target),null);
});
test('结构化命令拒绝多余字段、身份材料和私密文本，不回显原文',()=>{
  const g=goal('依据');
  assert.throws(()=>recommend({goals:[{...g,school:'不应存储'}]}));
  assert.throws(()=>recommend({goals:[{...g,subject:'未定义'}]}));
  assert.throws(()=>recommend({goals:[goal('猜测')]}));
  const cli=input=>spawnSync(process.execPath,[fileURLToPath(new URL('./adaptive.mjs',import.meta.url))],
    {encoding:'utf8',input:JSON.stringify(input)});
  const failure=cli({goals:[g],name:'不应回显'});
  assert.equal(failure.status,2);
  assert(!failure.stdout.includes('不应回显'));
  assert.equal(JSON.parse(cli({goals:[g]}).stdout).actions[0].type,'依据');
});
