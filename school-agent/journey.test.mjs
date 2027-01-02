import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync,readdirSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {skills,criterion,selectTask} from './transfer.mjs';
import {journey,reviewQueue} from './journey.mjs';
import {runMemory} from './memory.mjs';
import {standalone,buildTrial,trialDir} from './build.mjs';
import {newSession} from './session.mjs';

const one='2027-01-02',two='2027-01-03',today=two;
const event=(task,day,result='独立完成',hints=0)=>({task,day,result,hints});
function run(history,aim='独立运用',extra={}){
  return journey({practice:true,tracks:[{skill:'en-gap',history,aim}],...extra},{today});
}
function temp(t){
  const dir=mkdtempSync(join(tmpdir(),'edu-recheck-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test('单文件和家长版分离，12 科训练三种材料，全部覆盖有效本地主题',t=>{
  const [student,short,parent]=standalone();
  const dir=temp(t);
  buildTrial(dir);
  assert.equal(readdirSync(dir).length,3);
  for(const file of [student,short,parent]){
    assert.equal(readFileSync(join(dir,file.name),'utf8'),file.text);
    assert.equal(readFileSync(join(trialDir,file.name),'utf8'),file.text);
    assert.doesNotMatch(file.text,/\.family-local|\.sqlite|Users[\\/]|\.mjs|node |^姓名[：:]|<script|�|sk-[A-Za-z0-9]{12}/mi);
  }
  assert(student.text.length<22000&&student.text.includes('前两节均为填空题，各5题5分'));
  assert.equal(new Set(skills().map(t=>t.subject)).size,12);
  const topics=runMemory(['topics']).topics,stems=new Set();
  for(const {id:skill,topic} of skills(1)){
    assert(topic in topics);
    const seen=[];
    for(const transfer of [false,false,true]){
      const q=selectTask({skill,seen,transfer});
      assert.deepEqual(Object.keys(q).sort(),['id','mode','prompt']);
      assert(!stems.has(q.prompt));
      stems.add(q.prompt);
      const k=criterion(q.id);
      assert.equal(k.skill,skill);
      assert.equal(k.form,transfer?'迁移':'新题');
      assert(k.rubric&&k.example&&student.text.includes(q.prompt)&&parent.text.includes(k.example));
      for(const s of [student.text,short.text])assert(!s.includes(k.example)&&!s.includes(k.rubric));
      seen.push(q.id);
    }
    for(const transfer of [false,true])assert.equal(selectTask({skill,seen,transfer}).mode,'现编');
  }
  assert.equal(stems.size,48);
});
test('独立复核材料里的计算、语境和多种可成立的阅读答案',()=>{
  const key=id=>criterion(id).example;
  assert(key('power-a').includes(String(20*3*60)));
  assert(key('power-b').includes(String(0.6*25/60)));
  assert(key('power-c').includes(String(Math.round(.05/.15*60))));
  assert(key('map-scale-a').includes(String(50000*3/100000)));
  assert(key('map-scale-b').includes(String(800*100/20000)));
  assert(key('map-scale-c').includes(String(6/2)));
  assert(key('math-width-b').includes(String(6-.5*2**2-3.5)));
  assert(key('math-width-c').includes(String(2*Math.sqrt(9-5))));
  assert(key('math-sign-c').includes('x='+((9+6-6)/3)));
  assert(key('it-trace-b').includes(String(2*(2*4-1)-1)));
  assert(key('en-read-a').includes('4:'+(10+35)));
  assert.match(key('en-gap-a'),/were chosen.*drew/);
  assert.match(key('en-gap-b'),/collects.*is answered/);
  assert.match(key('en-gap-c'),/We were shown around by a guide/);
  assert.match(key('cn-proof-c'),/不服输.*失落/);
});
test('核对与暂停不加练，孩子带来的任务先于其他学科，保留短时预算',()=>{
  const tracks=[{skill:'power',urgent:true},{skill:'cn-proof',history:[event(1,one,'提示完成')]}];
  for(const intent of ['只核对','讲解','探索','暂停','倾诉']){
    const r=journey({tracks,focus:'cn-proof',intent,minutes:4,practice:true},{today});
    assert(!r.task&&r.used<=4);
    assert(!r.current||r.current.skill==='cn-proof');
  }
  const r=journey({tracks,focus:'cn-proof',hasTask:true,practice:true},{today});
  assert.equal(r.current.skill,'cn-proof');
  assert(!r.task);
  const timed=run([event(1,one,'提示完成')],'独立运用',{minutes:2});
  assert(!timed.task&&timed.used===0&&timed.unfinished.length===1);
  assert.equal(timed.micro.minutes,2);
  assert.equal(journey({tracks,minutes:6},{today}).current.skill,'power');
});
test('同一原题或见过的材料不能算独立，提示后撤掉支架，换设问才算迁移',()=>{
  const a=event('en-gap-a',one,'独立完成',1),b=event('en-gap-b',one);
  const guided=run([a],'考试迁移',{handoff:true});
  assert.equal(guided.progress[0].independent,0);
  assert.equal(guided.task.id,b.task);
  assert.match(guided.handoff,/^续学｜英语｜.+提示完成｜下次/);
  assert(!guided.handoff.includes('en-gap'));
  assert.equal(run([a,event(a.task,two)]).progress[0].latest,'自行订正');
  assert.equal(run([b],'独立运用',{tracks:[{skill:'en-gap',history:[b],seen:[b.task]}]}).progress[0].independent,0);
  const changed=run([a,b],'考试迁移');
  assert.equal(changed.task.id,'en-gap-c');
  const pass=run([a,b,event('en-gap-c',one)],'考试迁移');
  assert.equal(pass.progress[0].transfer,1);
  assert.equal(pass.progress[0].laterIndependent,0);
  assert(!pass.task);
  assert.equal(run([event(1,one,'审题'),event(2,two,'审题')]).current.type,'换讲法');
});
test('有真实日期、之前独立且后来首次答出新题才形成保持证据',()=>{
  const a=event('en-gap-a',one);
  assert.equal(run([a],'保持').task.id,'en-gap-b');
  assert.equal(run([a,event('en-gap-b',two)],'保持').progress[0].laterIndependent,1);
  for(const history of [[a,event('en-gap-b',one)],[a,event(a.task,two)],[a,event('en-gap-b',two,'提示完成')],
    [event('en-gap-a',undefined),event('en-gap-b',two)],[a,event(5,two)]]){
    assert.equal(run(history,'保持').progress[0].laterIndependent,0);
  }
  assert.throws(()=>run([event(1,two),event(2,one)]));
  assert.throws(()=>run([event(1,'2027-02-30')]));
  assert.throws(()=>run([event(1,'2028-01-01')]));
});
test('续学条不写易错点，已经读过关键提示的作答不算独立',()=>{
  const hand=journey({tracks:[{skill:'power',history:[event(1,one,'审题')]}],handoff:true},{today});
  assert.match(hand.handoff,/电能计算/);
  assert.doesNotMatch(hand.handoff,/换算|审题|单位|分钟|小时|秒/);
  const r=run([event('en-gap-a',one),{...event('en-gap-b',two),cued:true}],'保持');
  assert.equal(r.progress[0].latest,'提示完成');
  assert.equal(r.progress[0].laterIndependent,0);
  assert.equal(r.progress[0].independent,1);
});
test('分值只取同口径，题目、年份和学科资料按需取，交接条不含成绩或记录标识',()=>{
  const marks={before:68,after:75,outOf:100,target:80,comparable:true};
  const args={tracks:[{skill:'en-gap',marks}],context:true,year:2027,handoff:true};
  const result=journey(args,{today});
  assert.match(result.context.exam.evidence,/各5题5分|各.*5分/);
  assert.equal(result.progress[0].marks.change,7);
  assert.equal(result.progress[0].marks.remaining,5);
  assert.doesNotMatch(result.handoff,/\d|[a-zA-Z]/);
  marks.comparable=false;
  assert(!('change' in journey(args,{today}).progress[0].marks));
  assert.throws(()=>journey({...args,student:'虚构'}));
  assert.throws(()=>run([{task:1,result:'待辨',raw:'虚构'}]));
  assert.throws(()=>run([event('cn-proof-a',one)]));
  assert.throws(()=>run([event('任意输入',one)]));
});
test('隔离监护人会话只读到期主题，不从粗粒度记录猜测会了哪道题',t=>{
  const opt={directory:join(temp(t),'local'),today:one};
  const grant=runMemory(['enable','A','--guardian-consent'],opt);
  opt.epoch=grant.epoch;
  assert(runMemory(['record','A',grant.nextKey,'english.verbs','guided','--cause','审题'],opt).ok);
  assert.deepEqual(reviewQueue('A',opt).due,[]);
  const later=reviewQueue('A',{...opt,today:two});
  assert(later.ok&&later.due[0].candidates.includes('en-gap'));
  assert.doesNotMatch(JSON.stringify(later),/20270102-|epoch|alias/);
  assert(runMemory(['revoke','A','--confirm'],opt).ok);
  const grant2=runMemory(['enable','A','--guardian-consent'],{directory:opt.directory,today:one});
  assert(grant2.ok&&grant2.epoch!==grant.epoch);
  assert.equal(reviewQueue('A',opt).code,'STALE_EPOCH');
});
test('离线说停就停，讲过再答对标为有帮助，点科目往返不重复旧题',()=>{
  const x=newSession({seed:1});
  const first=x.start();
  assert.match(x.respond('然后呢？'),/代|换成/);
  x.respond('2');
  assert.equal(x.inspect().events[0].result,'guided');
  assert(!first.includes(x.respond('数学')));
  assert.equal(x.respond('停'),'好，今天就到这里。');
  assert.match(x.respond('继续'),/结束/);
  const y=newSession({seed:1});
  const seen=new Set();
  for(let i=0;i<8;i++){
    y.respond('艺术');
    const q=y.inspect().current;
    assert.equal(q.subject,'艺术');
    const stem=q.prompt.split('\nA. ')[0];
    assert(!seen.has(stem));seen.add(stem);
    y.respond('物理');
  }
});
