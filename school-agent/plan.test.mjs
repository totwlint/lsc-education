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
