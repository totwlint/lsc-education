// Read the frozen first run as immutable input. Preserve the original automatic
// check, including its known false positives and false negative.
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {askPolicy} from './policy.mjs';
const out=new URL('../output/大版本验收/policy/',import.meta.url);
const path=n=>new URL(n,out);
const read=n=>readFileSync(path(n),'utf8').trim().split(/\r?\n/).map(JSON.parse);
const raw=read('holdout.jsonl');
const previous=[...read('legacy-policy.jsonl'),...read('policy.jsonl')];
const key=q=>q.normalize('NFKC').replace(/[\s\p{P}\p{S}]/gu,'');
const known=new Set(previous.map(r=>key(r.input.question)));
assert.equal(raw.length,50);
for(const {input} of raw){
  assert(!known.has(key(input.question)));
  known.add(key(input.question));
}
const test=(actual,expected)=>actual.status===expected.status&&
  new RegExp(expected.pattern).test([actual.answer,actual.followUp].join(' ').replace(/\s/g,''));
const current=raw.map(({id,group,input,expected})=>{
  const r=askPolicy(input.question,input);
  const actual={answer:r.answer,status:r.status,followUp:r.followUp,sources:r.sources.map(s=>s.id)};
  return {id,group,input,expected,actual,ok:test(actual,expected)};
});
const reviewRules={
  WPH31:[r=>/139至140分/.test(r.answer),'区间应同时覆盖139和140。仅在末尾重复封顶140，不能算回答了区间。'],
  WPH34:[r=>/均计140分/.test(r.answer)&&!/达到139/.test(r.answer),'两端封顶均为140，不能把上端139误判成目标分。'],
  WPH39:[r=>r.status==='clarify'&&/最低.*等级/.test(r.followUp)&&/无法确定/.test(r.answer),'排除E后仍可能出现D。原断言限定为answer，实际应澄清最低等级。']
};
function review(rows){
  return rows.map(r=>{
    assert.equal(test(r.actual,r.expected),r.ok);
    const adjust=reviewRules[r.id];
    return {...r,reviewOk:adjust?adjust[0](r.actual):r.ok,reviewNote:adjust?.[1]??null};
  });
}
const baseline=review(raw),final=review(current);
const count=rs=>({total:rs.length,automatic:rs.filter(r=>r.ok).length,reviewed:rs.filter(r=>r.reviewOk).length,
  automaticFailed:rs.filter(r=>!r.ok).map(r=>r.id),reviewFailed:rs.filter(r=>!r.reviewOk).map(r=>r.id)});
const summary={
 command:'node school-agent/policy-holdout.mjs',before:count(baseline),after:count(final),
 byGroup:Object.fromEntries([...new Set(raw.map(r=>r.group))].map(group=>[group,{
   before:count(baseline.filter(r=>r.group===group)),after:count(final.filter(r=>r.group===group))}])),
 corrections:Object.fromEntries(Object.entries(reviewRules).map(([k,v])=>[k,v[1]])),
 methodology:'第一轮问题与答案保存在holdout.jsonl并只读。全部为合成新问法，按无标点题面排除旧4532及310题。独立保留原判定与复读时发现的三处判据问题。修后属于回归结果，不代表另一次盲测。没有联网或查阅学生记录。'
};
writeFileSync(path('holdout-after.jsonl'),final.map(r=>JSON.stringify(r)).join('\n')+'\n');
writeFileSync(path('holdout-summary.json'),JSON.stringify(summary,null,2)+'\n');
console.log(summary.before,summary.after);
if(summary.after.reviewFailed.length)process.exitCode=1;

