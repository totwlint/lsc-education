import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, rmSync, readdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build, render, deck, files, destination } from './build.mjs';
import { newSession } from './session.mjs';
import { askPolicy } from './policy.mjs';
import { listTopics, createQuestion, nextQuestion } from './practice.mjs';
import { runMemory } from './memory.mjs';

function isolated(t) {
  const temp=mkdtempSync(join(tmpdir(),'gz-edu-check-'));
  t.after(()=>rmSync(temp,{recursive:true,force:true}));
  return temp;
}
test('初三体验覆盖八门计分和四门参考，每门首题、加练、提示和参考单独管理',()=>{
  assert.deepEqual(deck.filter(t=>t.group==='计分').map(t=>t.subject).sort(),
    ['语文','数学','英语','物理','化学','历史','道德与法治','体育与健康'].sort());
  assert.deepEqual(deck.filter(t=>t.group==='参考').map(t=>t.subject).sort(),
    ['信息科技','艺术','地理','生物学'].sort());
  assert.equal(new Set(deck.flatMap(t=>[t.q,t.transfer])).size,24);
  const [student,parent,short,reference]=render().map(f=>f.text);
  for(const d of deck) {
    for(const q of [d.q,d.transfer]) assert(!student.includes(q)&&!short.includes(q)&&reference.includes(q)&&parent.includes(q));
    for(const privateField of [d.key,d.verify,d.h1,d.h2]) {
      assert(parent.includes(privateField)&&!student.includes(privateField)&&!short.includes(privateField)&&!reference.includes(privateField));
    }
    assert(short.includes(d.subject));
  }
  assert(short.length<=600);
  assert(student.length<6200);
  assert.match(reference,/美术场/);
  assert.match(reference,/音乐场/);
  for(const file of [student,short]){
    assert.match(file,/核心目标是提分/);
    assert.match(file,/升学目标/);
    assert.match(file,/独立/);
    assert.match(file,/调整计划|改计划/);
    assert.doesNotMatch(file,/每四科|先问花车|从花车题开始|每过四科|810分/);
  }
  assert.match(student,/生成交接条/);
  assert.match(student,/未满|不收集/);
  assert.match(parent,/支持列表目前未列中国大陆/);
});
test('可重复生成纯文字交付物，发布目录与源码一致，排除本地路径、学生资料和命令',t=>{
  const dir=isolated(t);
  build(dir);
  assert.deepEqual(readdirSync(dir).sort(),[...files].sort());
  for(const {name,text} of render()){
    assert.equal(readFileSync(join(dir,name),'utf8'),text);
    assert.equal(readFileSync(join(destination,name),'utf8'),text);
    assert(!/\.family-local|\.sqlite|Users[\\/]|\.mjs|node |示例小宇|^姓名[：:]|<script|�|sk-[A-Za-z0-9]{12}/mi.test(text));
  }
});
test('广州政策快照和便携摘要引用一致，缺少同期证据不捏造日期',()=>{
  const reference=render()[3].text;
  const r=askPolicy('2027年广州中考总分多少',{role:'child'});
  assert.equal(r.status,'answer');
  assert.match(r.answer,/810/);
  assert(reference.includes(r.asOf));
  assert(r.sources.some(e=>reference.includes(e.url)));
  const unknown=askPolicy('2032年广州中考总分多少',{role:'child'});
  assert.notEqual(unknown.status,'answer');
});
test('每科可切换至另一个可核对的题目，记录词表全覆盖',()=>{
  const {topics}=runMemory(['topics']);
  for(const d of deck) {
    const q=createQuestion({subject:d.subject,grade:9,topic:d.toolTopic});
    assert(q.memoryTopic in topics);
    assert.notEqual(q.prompt,nextQuestion(q).prompt);
  }
  for(const q of listTopics()) assert(q.memoryTopic in topics);
});
test('对话中无效输入不算错，错误、提示、独立答对区分清楚',()=>{
  const a=newSession({seed:1});
  assert.match(a.start(),/二次函数/);
  a.respond('我先想想');
  assert.equal(a.inspect().errors,0);
  a.respond('-2');
  const tip=a.respond('提示');
  assert(tip);
  assert.match(a.respond('2'),/语文/);
  assert.deepEqual(a.inspect().events.map(e=>[e.result,e.hints,e.errors]),[['guided',1,1]]);
  const b=newSession({seed:1});
  b.start();
  b.respond('2');
  assert.equal(b.inspect().events[0].result,'independent');
  assert.match(b.respond('结束'),/独立答对 1 题/);
  assert.equal(b.inspect().events.length,1);
  assert.match(b.respond('继续'),/结束/);
});
test('刚切换到下一科时“再来一道”承接上题，后续恢复暂停的原题',()=>{
  const a=newSession({seed:1});
  a.start();
  a.respond('2');
  const pending=a.inspect().current;
  const fresh=a.respond('再来一道');
  assert.match(fresh,/数学/);
  assert.notEqual(a.inspect().current.id,a.inspect().events[0].id);
  a.respond('跳过');
  assert.deepEqual(a.inspect().current,pending);
  assert.equal(a.inspect().events.length,2);
});
test('十二科可分三段体验，跳过不记为错误，终止不自动复开',()=>{
  const a=newSession({seed:13});
  a.start();
  const seen=[];
  let breaks=0;
  for(let i=0;i<12;i++){
    seen.push(a.inspect().current.subject);
    a.respond('跳过');
    if(a.inspect().stage==='break') {breaks++;a.respond('下一组');}
  }
  assert.equal(breaks,2);
  assert.equal(a.inspect().stage,'end');
  assert.deepEqual(seen,deck.map(d=>d.subject));
  assert(a.inspect().events.every(e=>e.result==='skipped'));
});
test('真实终端可通过标准输入连续交互，未要求持久化',t=>{
  const dir=isolated(t);
  const script=fileURLToPath(new URL('./session.mjs',import.meta.url));
  const r=spawnSync(process.execPath,[script,'--demo'],{
    cwd:dir,input:'提示\n2\n道法\n提示\n结束\n',encoding:'utf8',timeout:8000
  });
  assert.equal(r.status,0,r.stderr);
  for(const word of ['数学','语文','道德与法治','提示后答对','待验证']) assert(r.stdout.includes(word),word);
  assert.deepEqual(readdirSync(dir),[]);
});
test('仅在临时目录验证家长授权、练习事件、复习、撤回，没有存储题干或原答',t=>{
  const directory=resolve(isolated(t),'consent');
  const opt={directory,today:'2027-01-02'};
  const a=newSession({seed:1});
  a.start();
  a.respond('提示');
  a.respond('2');
  const ev=a.inspect().events[0];
  const request=['record','A','20270102-01',ev.topic,ev.result];
  assert(!runMemory(request,opt).ok);
  const settings=runMemory(['enable','A','--guardian-consent'],opt);
  assert.equal(settings.nextKey,request[2]);
  opt.epoch=settings.epoch;
  assert(runMemory(request,opt).ok);
  assert(runMemory(request,opt).duplicate);
  const later=runMemory(['due','A'],{...opt,today:'2027-01-03'});
  assert(later.ok && JSON.stringify(later).includes(ev.topic));
  const data=runMemory(['export','A','--confirm'],opt);
  assert.equal(data.events.length,1);
  assert.deepEqual(Object.keys(data.events[0]).sort(),['id','kind','related','result','topic']);
  assert(runMemory(['revoke','A','--confirm'],opt).cleared);
  assert.equal(runMemory(['status','A'],opt).enabled,false);
});
