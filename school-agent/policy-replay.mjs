// Replay the unmodified 0.3.0 acceptance criteria. Never point the temporary
// module at the old output directory. Run from any cwd with Node >=24.
import {readFileSync,writeFileSync,unlinkSync,mkdirSync} from 'node:fs';
import {strict as assert} from 'node:assert';
import {askPolicy} from './policy.mjs';

const suite=new URL('./audit/wide-policy.mjs',import.meta.url);
const out=new URL('../output/大版本验收/policy/',import.meta.url);
const base=new URL('../output/全方位复测-0.3.0/',import.meta.url);
const legacy=new URL('../output/迭代验收/',import.meta.url);
const rows=path=>readFileSync(path,'utf8').trim().split(/\r?\n/).map(JSON.parse);
const previous=rows(new URL('policy.jsonl',base));
const oldTarget='../../output/全方位复测-0.3.0/';
const raw=readFileSync(suite,'utf8');
assert.equal(raw.split(oldTarget).length,2);
assert.equal(raw.split("'../policy.mjs'").length,2);
const tmp=new URL('replay-copy-'+process.pid+'.mjs',out);
const script=raw.replace(oldTarget,'../../output/大版本验收/policy/')
  .replaceAll('import.meta.url',JSON.stringify(suite.href))
  .replace("'../policy.mjs'",JSON.stringify(new URL('./policy.mjs',import.meta.url).href));
assert(!script.includes(oldTarget));
mkdirSync(out,{recursive:true});
writeFileSync(tmp,script,{flag:'wx'});
try{await import(tmp.href);}finally{unlinkSync(tmp);}
const current=rows(new URL('policy.jsonl',out));
assert.equal(current.length,previous.length);
const changed=[],regressions=[];
for(const [i,row] of current.entries()){
  const before=previous[i];
  for(const field of ['id','group','input','expected'])assert.deepEqual(row[field],before[field]);
  if(row.ok&&!before.ok)changed.push(row.id);
  if(!row.ok&&before.ok)regressions.push(row.id);
}
const direct=current.filter(row=>/实验室操作也算地理分|数学选择跟填空哪部分占得多/.test(row.input.question));
assert.equal(direct.length,2);
for(const row of direct){
  if(row.input.question.includes('地理'))assert.match(row.actual.answer,/地理是参考科目.*未另设地理实验操作分/);
  else assert.match(row.actual.answer,/单选占分更多.*相差16分.*86分/);
}
const archived=['review','novel','edge'].flatMap(n=>rows(new URL('policy-'+n+'.jsonl',legacy)));
const rechecked=archived.map(row=>{
  const input={question:row.question,role:'parent',on:'2027-01-01'};
  const r=askPolicy(input.question,input);
  const actual=[r.answer,r.followUp].filter(Boolean).join('\n');
  const statusEqual=row.status===r.status;
  // The only accepted editorial change is making 听说's subject explicit.
  const sameContent=actual.replace('英语听说安排在5月','听说安排在5月')===row.actual.replace('英语听说安排在5月','听说安排在5月');
  const patternOK=!row.expectedPattern||new RegExp(row.expectedPattern).test(actual);
  return {id:row.id,input,expected:row.actual,actual,ok:statusEqual&&sameContent&&patternOK,
    identical:row.actual===actual,status:r.status};
});
writeFileSync(new URL('legacy-policy.jsonl',out),rechecked.map(row=>JSON.stringify(row)).join('\n')+'\n');
const path=new URL('policy-summary.json',out);
const summary=JSON.parse(readFileSync(path,'utf8'));
delete summary.review; // The embedded 0.3.0 findings describe the previous run.
summary.version='大版本验收';
summary.command='node school-agent/policy-replay.mjs';
summary.baseline={version:'0.3.0',count:previous.length,failed:previous.filter(x=>!x.ok).length,
  unchangedCases:current.length,resolved:changed.length,regressions};
summary.direct=direct.map(row=>({id:row.id,answer:row.actual.answer}));
summary.legacy={count:rechecked.length,identical:rechecked.filter(x=>x.identical).length,
  failed:rechecked.filter(x=>!x.ok).map(x=>x.id),criterion:'状态保持，逐字相同或只在听说考期前补足科目名，原有正则继续满足。原先需要当届公告或个人核实的提问不因本检查而变为可直接判断。'};
summary.limits=['只检验本地 askPolicy 本次单条输入中的更正和分组，不跨会话读取成绩。','简称、非广州地名和纠错词有覆盖范围，未穷尽方言和所有地域。','这组固定样本用于回归，不是独立准确率评估。'];
writeFileSync(path,JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({count:summary.count,failed:summary.failed,baseline:summary.baseline,legacy:summary.legacy}));
if(summary.failed||summary.legacy.failed.length||regressions.length)process.exitCode=1;

