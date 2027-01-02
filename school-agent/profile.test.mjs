import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {enroll,guardian,readStudent,restore} from './profile/store.mjs';
import {validate,report,planFrom,skillsIndex,lookupTask,analyze} from './profile/model.mjs';
import {createQuestion} from './practice.mjs';
import {runMemory} from './memory.mjs';
import {journey} from './journey.mjs';

function setup(t){
  const dir=mkdtempSync(join(tmpdir(),'school-v1-fixture-'));
  const handles=[];
  t.after(()=>{for(const h of handles)h.close();rmSync(dir,{recursive:true,force:true})});
  t.guardian=options=>{const h=guardian(options);handles.push(h);return h};
  return {directory:join(dir,'test'),alias:'A',secret:randomUUID(),studentSecret:randomUUID(),today:'2028-03-01',
    guardianConsent:true,studentAgrees:true};
}
const first='2028-02-28',second='2028-02-29',now='2028-03-01';
const ev=(d,n,data)=>({day:d,id:d.replaceAll('-','')+'-'+String(n).padStart(3,'0'),...data});
const work=(d,n,task,extra={})=>ev(d,n,{kind:'work',skill:'power',task,form:'新题',result:'独立完成',...extra});
const exam=(d,n,score,extra={})=>ev(d,n,{kind:'exam',subject:'英语',series:1,outOf:140,score,comparable:true,...extra});
test('两分钟对准真实优先项，隔日达标不会在同日再次成功后失效',()=>{
  const history=[{task:1,result:'提示完成'}];
  const r=journey({tracks:[{skill:'power',history},{skill:'en-gap',history,urgent:true}],practice:true,handoff:true,minutes:2});
  assert.equal(r.micro.skill,'en-gap');assert.match(r.handoff,/英语/);
  const a=[work(first,1,'power-a'),work(second,1,'power-b'),work(second,2,'power-c',{form:'迁移'})]
    .map(({kind,id,skill,...e})=>e);
  const p=journey({tracks:[{skill:'power',history:a,aim:'保持'}],practice:true},{today:now});
  assert.equal(p.actions[0].type,'收尾');assert.equal(p.progress[0].laterIndependent,1);
  a.push({day:now,task:2,result:'建模',form:'新题'});
  assert.equal(journey({tracks:[{skill:'power',history:a,aim:'保持'}]},{today:now}).actions[0].type,'建模');
});
test('未同意、学生不同意、同口令不得开档，默认没有数据库',t=>{
  const o=setup(t);
  for(const extra of [{guardianConsent:false},{studentAgrees:false},{studentSecret:o.secret},{alias:'AA'},{secret:'bad'}])
    assert.throws(()=>enroll({...o,...extra}));
  assert(!existsSync(o.directory));
});
test('授权后跨程序重开、读写隔离、版本冲突、更正、撤回与加密迁移',t=>{
  const o=setup(t);enroll(o);
  const a=t.guardian(o),b=t.guardian(o);
  const base=[work(first,1,'power-a',{result:'提示完成',hints:1,cause:'时间',minutes:8,method:'画图'}),
    work(second,1,'power-b'),exam(first,2,87),exam(second,2,95),
    ev(first,3,{kind:'goal',series:1,subject:'英语',target:110,outOf:140}),
    ev(first,4,{kind:'basic',grade:9,year:2028,targetSchool:2,minutes:15,targetTotal:700,totalScale:810}),
    ev(first,5,{kind:'course',subject:'物理',edition:'人教',volume:'全',chapter:12})];
  assert.equal(a.commit(base).saved,base.length);
  assert.equal(a.commit(base).duplicates,base.length);
  assert.throws(()=>b.report(),/版本/);
  assert.throws(()=>guardian({...o,secret:o.studentSecret}));
  assert.throws(()=>readStudent(o));
  const student=readStudent({...o,secret:o.studentSecret});
  assert.equal(student.reviews[0].subject,'物理');
  assert.doesNotMatch(JSON.stringify(student),/target|time|英语|时间|画图|power|95|score|id"/);
  const report=a.report();assert.equal(report.courses.length,1);
  assert.equal(report.results[0].change,8);assert.equal(report.results[0].remaining,15);
  assert.equal(report.skills[0].help.画图.assisted,1);
  assert.equal(report.skills[0].causes.时间,1);
  assert.equal(a.mistakes('power')[0].question.source,'材料题');
  assert.throws(()=>a.commit([work(now,1,4),exam(first,2,95)]));
  assert.equal(a.history().length,base.length);
  assert.throws(()=>a.commit([exam(second,2,99)],{replace:true}));
  assert.equal(a.commit([exam(second,2,99)],{replace:true,confirm:true}).saved,1);
  assert.equal(a.report().results[0].change,12);
  const backup=a.backup(true);
  for(const v of [backup,...readdirSync(o.directory).map(s=>readFileSync(join(o.directory,s)))])
    for(const x of ['power-a','人教','20280228-001',o.secret,o.studentSecret,'targetTotal'])assert(!v.includes(x));
  const o2={...o,alias:'B',secret:randomUUID(),backupSecret:o.secret,confirm:true};
  const bytes=Buffer.from(backup);bytes[bytes.length-18]^=1;
  assert.throws(()=>restore(bytes,o2));
  assert.throws(()=>restore(backup,{...o2,confirm:false}));
  assert.equal(restore(backup,o2).imported,base.length);
  assert.throws(()=>restore(backup,o2));
  const dest=t.guardian(o2);
  assert.deepEqual(dest.report(),a.report());
  assert.throws(()=>a.undo(base[1].id,false));
  a.undo(base[1].id,true);
  assert.equal(a.report().skills[0].independent,0);
  a.revoke(true);assert.throws(()=>guardian(o));
  enroll(o);
  assert.throws(()=>b.commit([work(now,3,99)]));
  assert.equal(dest.history().length,base.length);
});
test('个体计划随提示、失误、本人意愿、真实时间和真实测验切换，不把听懂当提分',()=>{
  const w=[work(first,1,'power-a',{result:'提示完成'}),work(first,2,'en-gap-a',{skill:'en-gap',result:'提示完成'})];
  const opts={practice:true,urgent:['en-gap']};
  const plan=planFrom(w,opts,now);
  assert.equal(plan.task.id,'en-gap-b');assert.match(plan.handoff,/英语/);
  assert.equal(planFrom(w,{...opts,minutes:1},now).micro.skill,'en-gap');
  assert(!planFrom(w,{...opts,focus:'power',hasTask:true},now).task);
  assert(!planFrom(w,{...opts,intent:'暂停'},now).task);
  assert(!planFrom(w,{...opts,intent:'只核对'},now).task);
  const updated=[...w,work(second,1,'power-b'),work(now,1,'power-c',{form:'迁移'})];
  assert.equal(report(updated,now).skills[0].retained,1);
  assert(!planFrom(updated,{focus:'power',aim:'保持',practice:true},now).task);
  const r=report([exam(first,1,96),exam(second,1,80,{series:2}),exam(now,1,110,{comparable:false})],now);
  assert.equal(r.results.length,2);assert(r.results.every(s=>s.change===undefined));
  const target=ev(first,1,{kind:'goal',series:1,subject:'地理',minLevel:'B'});
  const grade=ev(second,1,{kind:'exam',series:1,subject:'地理',level:'C'});
  assert.match(report([validate(target,now),validate(grade,now)],now).results[0].status,/尚未/);
});
test('纠正后相同题干或自述不能算独立，原题只按题号重建，不接收隐私原话',()=>{
  const p=createQuestion({grade:9,topic:'ohm',seed:1});
  assert.equal(lookupTask('physics.ohm',p.id).prompt,p.prompt);
  assert.match(lookupTask('science.chemistry','GZP014').prompt,/催化剂/);
  const e=work(first,1,21,{reference:{book:3,page:15,number:2},result:'审题'});
  assert.equal(validate(e,now).id,e.id);
  const rows=[e,work(second,1,21),work(second,2,22,{source:'仅自述'}),work(now,1,23,{cued:true})];
  const g=analyze(rows,now)[0];
  assert.equal(g.independent,0);assert.equal(g.assisted,1);assert.equal(g.corrections,1);assert.equal(g.unverified,1);
  for(const bad of [{...e,name:'虚构示例'},{...e,task:'任意原话'},{...e,method:'身份描述'},{...e,day:'2028-02-30'},
    {...e,task:'en-gap-a'},exam(first,2,141),exam(now,1,139,{losses:[{skill:'en-gap',points:3}]})])
    assert.throws(()=>validate(bad,now));
  assert(skillsIndex().length>=60);
  assert.throws(()=>lookupTask('math-sign','GZP001'));
  assert.equal(lookupTask('math-width','GZP001').source,'随身题');
  const ext=[1,2,2].map((book,i)=>work([first,second,now][i],1,i===2?22:21,
    {reference:{book,page:5,number:3}}));
  assert.equal(report(ext,now).skills[0].independent,2);
  assert.equal(report(ext,now).skills[0].corrections,1);
  assert.equal(report([...ext,exam(now,9,92)],first).skills[0].independent,1);
  assert(!report([...ext,exam(now,9,92)],first).results.length);
});
test('旧版练习只能按正确批次和明确许可导入，不能当作精确独立证据',t=>{
  const o=setup(t),old={directory:join(o.directory,'v0'),today:now,alias:o.alias};
  enroll(o);
  const a=t.guardian(o);
  const grant=runMemory(['enable','A','--guardian-consent'],old);
  old.epoch=grant.epoch;
  assert(runMemory(['record','A',grant.nextKey,'math.signed','independent'],old).ok);
  assert.throws(()=>a.importPractice(old,false));
  assert.equal(a.importPractice(old,true).saved,1);
  assert.equal(a.importPractice(old,true).duplicates,1);
  assert.equal(a.report().skills[0].independent,0);
  assert.equal(a.report().skills[0].unverified,1);
});

test('跨设备档案只接收同一份档案的后续版本，传播更正和撤销，拒绝回滚与冲突',t=>{
  const o=setup(t);enroll(o);
  const a=t.guardian(o),w=work(first,1,'power-a');
  a.commit([w,exam(first,2,91)]);
  const initial=a.backup(true);
  const dest={...o,alias:'B',secret:randomUUID(),backupSecret:o.secret,confirm:true};
  restore(initial,dest);
  const b=t.guardian(dest);
  assert.equal(b.commit([Object.fromEntries(Object.entries(w).reverse())]).duplicates,1);
  a.undo(w.id,true);
  a.commit([exam(first,2,92)],{replace:true,confirm:true});
  a.commit([work(second,1,'power-b')]);
  const next=a.backup(true),options={confirm:true,backupSecret:o.secret};
  assert.throws(()=>b.sync(next,{}));
  assert.throws(()=>b.sync(next,{confirm:true}));
  assert.equal(b.sync(next,options).changed,true);
  assert.equal(b.sync(next,options).changed,false);
  assert.deepEqual(b.report(),a.report());
  assert.equal(b.history().length,2);
  assert.equal(b.history({kind:'exam'})[0].score,92);
  assert.throws(()=>b.sync(initial,options),/未覆盖/);
  const other={...o,alias:'C'};enroll(other);
  assert.throws(()=>b.sync(t.guardian(other).backup(true),options),/未覆盖/);
  b.commit([work(now,3,100)]);
  a.commit([work(now,4,110)]);
  assert.throws(()=>b.sync(a.backup(true),options),/未覆盖/);
  assert.equal(b.history({from:now})[0].task,100);
});
test('学周分段、总分目标、重复方法、已复核题和跨卷扣分均可解释',()=>{
  const basic=ev(first,1,{kind:'basic',grade:9,targetTotal:720,totalScale:810});
  const marks=[exam(first,2,80,{outOf:100,losses:[{skill:'en-gap',points:18}]}),
    exam(second,1,128,{outOf:150,losses:[{skill:'en-gap',points:4}]}),exam(second,2,702,{subject:'总分',outOf:810})];
  const wrong=[1,2].map(n=>work('2028-02-18',n,n,{method:'画图',result:'建模',minutes:3}));
  const events=[basic,...marks,...wrong];
  assert.match(planFrom(events,{focus:'power'},now).methodAdvice,/画图/);
  assert.equal(planFrom(events,{series:1,focus:'en-gap'},now).actions[0].loss,4);
  events.push(work(now,1,'en-gap-a',{skill:'en-gap'}),work(now,2,3));
  const r=report(events,now);
  assert.equal(r.overall.remaining,18);
  assert.deepEqual(r.weekly.map(x=>[x.independent,x.minutes]),[[2,0],[0,6]]);
  assert.equal(r.skills[0].pendingReview,0);
  assert.equal(r.skills[0].mistakes[0].rechecked,now);
  assert.equal(planFrom(events,{series:1},now).steps.length,0);
  assert.equal(planFrom(events,{series:1,hasTask:true},now).steps.length,0);
});

test('主动开启本机练习后通过普通问答累积记录，再次进入时避开原题，退出时安静',async t=>{
  const {linkedPractice}=await import('./profile/study.mjs');
  const o=setup(t);enroll(o);
  const a=t.guardian(o);
  const start=linkedPractice(a,{seed:137,today:second});
  const first=start.respond('我想练物理').reply;
  assert.match(first,/物理/);
  start.respond('给个提示');
  assert.equal(start.respond('停').reply,'好，今天就到这里。');
  assert.equal(a.history()[0].result,'待辨');
  assert.equal(a.history()[0].hints,1);
  const resumed=linkedPractice(a,{seed:137,today:now});
  assert.match(resumed.intro,/物理/);
  const next=resumed.respond('继续').reply;
  assert.match(next,/物理/);assert.notEqual(next,first);
  resumed.respond('停');assert.equal(a.history()[1].result,'跳过');
  a.commit([work(now,4,20,{skill:'study.method',result:'时间'})]);
  assert.doesNotThrow(()=>linkedPractice(a,{seed:137,today:now}));
});

test('点科练习答对后先停留，同科继续或全科轮换均由孩子选择',async()=>{
  const {newSession}=await import('./session.mjs');
  const {checkSpokenAnswer}=await import('./practice.mjs');
  const s=newSession({seed:104,focused:true});
  s.respond('英语');
  const q=s.inspect().current;
  const option=['A','B','C'].find(x=>checkSpokenAnswer(q,x).status==='correct');
  const next=s.respond('我选'+option);
  assert.doesNotMatch(next,/数学/);
  assert.equal(s.inspect().current,null);
  assert.equal(s.inspect().events.length,1);
  assert.match(s.respond('继续'),/英语/);
  assert.equal(s.inspect().current.subject,'英语');
  s.respond('停');assert.equal(s.inspect().events.length,1);
  const all=newSession({seed:104,focused:true});
  assert.match(all.respond('全科体验'),/数学/);
});
