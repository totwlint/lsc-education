import test from 'node:test';
import assert from 'node:assert/strict';
import {plan} from './plan.mjs';

const tasks=[
  {subject:'英语',kind:'朗读',minutes:10},
  {subject:'数学',kind:'订正',minutes:15,urgent:true},
  {subject:'语文',kind:'作文',minutes:22,urgent:true},
  {subject:'其他',kind:'整理书包',minutes:5,done:true}
];

test('硬截止优先，计入休息，已完成项消失，明确未排完的分钟数',()=>{
  const p=plan(35,tasks);
  assert.deepEqual(p.steps.map(s=>s.kind),['订正','作文','休息','作文']);
  assert.deepEqual(p.unfinished.map(s=>[s.subject,s.minutes]),[['语文',5],['英语',10]]);
  assert(p.notice);
  assert.equal(p.used,35);
});
test('不可拆任务不切片，不为超预算整项硬排，不在结尾插休息',()=>{
  const a=plan(21,[{...tasks[0],minutes:20},{...tasks[1],urgent:false,whole:true}]);
  assert.equal(a.steps.length,1);
  assert.equal(a.unused,1);
  const b=plan(35,[{...tasks[0],minutes:15},{...tasks[1],urgent:false,whole:true}]);
  assert.equal(b.used,33);
  assert.equal(b.steps[1].kind,'休息');
  assert.equal(b.unfinished.length,0);
});
test('有界预算、连续时间、任务总量逐分钟校验',()=>{
  for(let minutes=1;minutes<=180;minutes++){
    const p=plan(minutes,tasks);
    assert(p.used<=minutes);
    assert.equal(p.unused+p.used,minutes);
    let end=0,sum=0,work=0;
    for(const step of p.steps){
      assert.equal(step.start,end);
      assert(step.end>step.start);
      if(step.kind==='休息')work=0;
      else {sum+=step.end-step.start;work+=step.end-step.start;}
      assert(work<=20);
      end=step.end;
    }
    assert.equal(end,p.used);
    assert.equal(sum+p.unfinished.reduce((s,t)=>s+t.minutes,0),47);
  }
});
test('拒绝无法解释的时长和自由文本，不转发多余字段',()=>{
  assert.throws(()=>plan(-5,tasks));
  assert.throws(()=>plan(5,[{subject:'班级群全文',kind:'数学',minutes:1}]));
  const data=plan(5,[{...tasks[0],note:'随手输入的无关内容'}]);
  assert(!JSON.stringify(data).includes('无关内容'));
});

const wholeJobs=durations=>durations.map(minutes=>({subject:'数学',kind:'订正',minutes,whole:true}));
function checkSchedule(result,jobs,work,rest){
  const left=jobs.map(t=>t.done?0:t.minutes);
  let end=0,run=0;
  for(const step of result.steps){
    assert.equal(step.start,end);
    end=step.end;
    const n=end-step.start;
    assert(n>0&&end<=result.minutes);
    if(step.kind==='休息'){
      assert.equal(n,rest);
      assert(run>0);
      run=0;
    }else{
      const i=step.id-1;
      if(jobs[i].whole)assert.equal(n,jobs[i].minutes);
      if(!jobs[i].urgent)assert(!left.some((v,k)=>v&&jobs[k].urgent&&(!jobs[k].whole||v<=Math.min(work-run,result.minutes-step.start))));
      left[i]-=n;
      run+=n;
      assert(left[i]>=0&&run<=work);
    }
  }
  assert.notEqual(result.steps.at(-1)?.kind,'休息');
  assert.equal(end,result.used);
  assert.equal(end+result.unused,result.minutes);
  const pending=new Map(result.unfinished.map(t=>[t.id,t.minutes]));
  assert.deepEqual(left,left.map((_,i)=>pending.get(i+1)??0));
}

test('换序能填满连续时段，保留原任务编号、已完成项和临期顺序',()=>{
  const jobs=wholeJobs([12,23,5,4,25,16]).map((t,i)=>({...t,urgent:i!==4,done:i===2}));
  const copy=structuredClone(jobs);
  const r=plan(84,jobs,{work:30,rest:2});
  checkSchedule(r,jobs,30,2);
  assert.deepEqual(jobs,copy);
  assert.equal(r.unfinished.length,0);
  assert.equal(r.used,84);
  assert.equal(r.steps.at(-1).id,5);
  assert.equal(r.notice,'');
  const shorter=plan(83,jobs,{work:30,rest:2});
  checkSchedule(shorter,jobs,30,2);
  assert(shorter.unfinished.length>0);
});

test('总量超时但临期可做完时，先保护临期整段，余下任务照实保留',()=>{
  const jobs=wholeJobs([5,12,12]);
  jobs[0].urgent=jobs[1].urgent=true;
  jobs[2].whole=false;
  const r=plan(19,jobs,{work:15,rest:2});
  checkSchedule(r,jobs,15,2);
  assert.equal(r.notice,'');
  assert.deepEqual(r.unfinished.map(t=>[t.id,t.minutes]),[[3,12]]);
  const ok=wholeJobs([2,3,5]);
  assert.deepEqual(plan(10,ok).steps.map(t=>t.id),[1,2,3]);
});

test('重复长度的三十项整段作业在紧预算下稳定排完',()=>{
  const jobs=wholeJobs([15,14,8,6,9,3,17,5,13,13,16,13,5,9,7,1,11,4,5,10,10,8,3,12,9,9,2,15,3,15]);
  const r=plan(298,jobs,{work:18,rest:2});
  checkSchedule(r,jobs,18,2);
  assert.equal(r.unfinished.length,0);
  assert.deepEqual(plan(298,jobs,{work:18,rest:2}),r);
});

test('长任务优先仍放不下时能撤销原分支改选两项短任务',()=>{
  const jobs=wholeJobs([6,5,3,2,2,2]);
  const r=plan(22,jobs,{work:10,rest:2});
  checkSchedule(r,jobs,10,2);
  assert.equal(r.unfinished.length,0);
  assert.equal(r.steps.filter(s=>s.kind==='休息').length,1);
});

test('所有四项短任务能两两配对时，任意输入顺序都可用一次休息完成',()=>{
  for(const work of [5,8,11])for(let a=1;a<work;a++)for(let b=1;b<work;b++){
    for(const values of [[a,b,work-a,work-b],[b,work-a,a,work-b],[a,work-a,b,work-b]]){
      const jobs=wholeJobs(values);
      const r=plan(2*work+2,jobs,{work,rest:2});
      checkSchedule(r,jobs,work,2);
      assert.equal(r.unfinished.length,0);
      assert.equal(r.steps.filter(s=>s.kind==='休息').length,1);
    }
  }
});
