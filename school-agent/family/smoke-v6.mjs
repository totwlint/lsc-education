import {strict as a} from 'node:assert';
import {handle} from './school-agent/family/assistant.mjs';
import {units} from './school-agent/transfer.mjs';
import {assessment,validate,lookupTask} from './school-agent/profile/model.mjs';
import {prepare} from './school-agent/family/bridge.mjs';
a.equal(units.length,70);
let count=0;
for(const r of units){
 const skill='f-'+r.id;
 const ask=(mode,extra={})=>handle({op:'focus',grade:r.grade,subject:r.subject,skill,mode,...extra});
 a.equal((await ask('诊断',{steps:['通过','运算','审题']})).first,2);
 const evidence={necessary:true,complete:true,solved:true,inScope:true,assessable:true};
 a.ok((await ask('验选',{evidence})).eligible);
 for(const k in evidence)a.ok(!(await ask('验选',{evidence:{...evidence,[k]:false}})).eligible);
 const history=[];
 const ids=new Set();
 for(const [i,[prompt,solution]] of r.items.entries()){
   const {task}=await ask('复测',{history});
   a.equal(task.prompt,prompt);a.ok(!task.reference&&!task.solution&&!task.answer);
   a.equal((await ask('核对',{task:task.id})).reference,solution);
   a.equal(lookupTask(skill,task.id).prompt,prompt);
   const e={task:task.id,day:'2025-01-0'+(i+1),result:'独立完成',hints:i===0?1:0,cued:false};
   const cmd=prepare('study',{op:'record',skill,id:e.day.replaceAll('-','')+'-12345',task:e.task,result:e.result,hints:e.hints,form:task.form},e.day);
   a.equal(cmd.apply({commit:xs=>xs[0].result}),i===0?'提示完成':'独立完成');
   history.push(e);ids.add(task.id);count++;
 }
 a.equal(ids.size,3);
 const end=await ask('复测',{history});
 a.equal(end.assisted,1);a.equal(end.independent,2);a.match(end.status,/隔日独立迁移/);
 a.equal((await ask('复测',{history:[history[1],history[1]]})).independent,1);
 await a.rejects(ask('交接',{history}));
 const share=await ask('交接',{consent:true,history:history.slice(0,1)});
 a.deepEqual(Object.keys(share),['skill','seen']);
 a.notEqual((await ask('复测',share)).task.id,history[0].task);
 a.ok(!(await ask('复测',{intent:'暂停'})).task);
}
const before={kind:'exam',id:'20250101-001',day:'2025-01-01',subject:'数学',series:1,outOf:100,score:75,comparable:true,losses:[{skill:'f-s01',points:8}]};
const after={...before,id:'20250102-001',day:'2025-01-02',score:79,losses:[{skill:'f-s01',points:5}]};
const result=assessment([validate(before),validate(after)]).results[0];
a.equal(result.change,4);a.equal(result.lossChanges[0].recovered,3);
for(const delta of [{comparable:false},{outOf:120},{series:2}]){
 a.ok(assessment([before,{...after,...delta}]).results.every(x=>x.change===undefined&&!x.lossChanges));
}
const req={op:'plan',minutes:24,tasks:[{subject:'艺术',kind:'项目',minutes:21,whole:true}]};
a.match((await handle(req)).notice,/20分钟/);a.equal((await handle({...req,block:25})).used,21);
console.log(JSON.stringify({units:units.length,items:count}));
