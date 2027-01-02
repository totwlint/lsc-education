import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {guardian,enroll} from './profile/store.mjs';
import {prepare,serve,ask} from './family/bridge.mjs';
import {handle} from './family/assistant.mjs';
import {journey} from './journey.mjs';
import {recommend} from './adaptive.mjs';
const day='2027-01-02';
const work={op:'record',id:'20270102-10032',task:'en-context-a',skill:'en-context',form:'新题',result:'独立完成',hints:1};
const ready=(t)=>{
 const dir=mkdtempSync(join(tmpdir(),'gz-private-test-'));
 const access={directory:dir,alias:'Z',secret:randomUUID(),today:day};
 enroll({...access,guardianConsent:true,studentAgrees:true});
 const book=guardian(access);
 t.after(()=>{book.close();rmSync(dir,{recursive:true,force:true})});
 return {book,access,dir};
};
test('无权限提升，审批前零写入，无凭据或原文请求',async t=>{
 const {book}=ready(t);
 for(const req of [{op:'week'},{...work,alias:'Z'},{...work,raw:'sample'},{...work,task:'en-gap-a'},{...work,hints:-1},{...work,id:'20270101-10032'},{...work,form:'订正',secret:'no'},{...work,task:0},{op:'next',minutes:-1},{op:'export'}]){
   assert.throws(()=>prepare('study',req,day));
 }
 assert.throws(()=>prepare('parent',work,day));
 prepare('study',work,day);assert.equal(book.history().length,0);
 await assert.rejects(handle({op:'search',kind:'../../',topic:'test'}));
 await assert.rejects(handle({op:'plan',minutes:10,tasks:[{subject:'数学',kind:'阅读',minutes:2,raw:'bad'}]}));
});
test('提示完成不记独立，转述重复不加次数，家长重开后可见，孩子不见成绩，撤销后停止',t=>{
 const {book,access}=ready(t);
 const first=prepare('study',work,day);
 assert.match(first.note,/提示完成/);
 assert.equal(first.apply(book).saved,1);assert.equal(first.apply(book).duplicates,1);
 assert.throws(()=>prepare('study',{...work,hints:0},day).apply(book));
 book.commit([{kind:'exam',subject:'英语',score:92,outOf:140,series:1,comparable:true,day,id:'20270102-201',losses:[{skill:'en-context',points:4}]}]);
 book.close();
 const tomorrow={...access,today:'2027-01-03'};
 const parent=guardian(tomorrow);
 try{
  const report=prepare('parent',{op:'week'},tomorrow.today).apply(parent);
  assert.match(report.text,/92\/140/);assert.match(report.text,/独立完成 0 次/);
  const student=prepare('study',{op:'next',minutes:8},tomorrow.today).apply(parent);
  assert.doesNotMatch(JSON.stringify(student),/92\/140|第1组|扣4分/);
  assert.equal(student.task.id,'en-context-b');
  parent.revoke(true);
  assert.throws(()=>first.apply(parent));assert.throws(()=>guardian(tomorrow));
 }finally{parent.close()}
});
test('命名管道先确认、可拒绝、确认后写一次、跨日失效、关窗后离线',async t=>{
 const {book,dir}=ready(t);
 const key=process.platform==='win32'?'\\\\.\\pipe\\test-gz-'+randomUUID():join(dir,'test.sock');
 let ok=false,now=day,prompts=0;
 const h=serve(key,'study',book,async note=>{prompts++;assert.match(note,/当面核对/);return ok},{day,clock:()=>now,ttl:20000});
 try{
   await once(h.server,'listening');
   assert.equal((await ask(key,{op:'week'},2000)).ok,false);
   assert.equal(prompts,0);
   assert.equal((await ask(key,work,2000)).ok,false);assert.equal(book.history().length,0);
   ok=true;
   assert.equal((await ask(key,work,2000)).result.saved,1);
   assert.equal((await ask(key,work,2000)).result.duplicates,1);
   now='2027-01-03';assert.equal((await ask(key,work,2000)).ok,false);
   assert.equal(prompts,3);
 }finally{h.close()}
 assert.equal((await ask(key,work,2000)).ok,false);
});
test('待核中断保持证据，紧急任务放不下时保留原任务',()=>{
 const g=journey({tracks:[{skill:'power',history:['独立完成','待辨','独立完成'].map((result,i)=>({task:i+1,day:'2027-01-0'+(i+1),form:'新题',result}))}]},{today:'2027-01-03'});
 assert.equal(g.progress[0].independent,2);assert.equal(g.progress[0].laterIndependent,0);
 const p=recommend({minutes:1,goals:[{subject:'数学',urgent:true},{subject:'英语',evidence:[{item:1,result:'听懂',form:'新题'}]}]});
 assert.equal(p.micro.id,1);assert.equal(p.steps.length,0);assert.equal(p.unfinished.length,2);
});
