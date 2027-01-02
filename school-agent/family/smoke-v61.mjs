import {strict as a} from 'node:assert';
import {handle} from './school-agent/family/assistant.mjs';
import {chinaDay,lookupTask} from './school-agent/profile/model.mjs';
import {units} from './school-agent/transfer.mjs';
import {readFileSync} from 'node:fs';
const ask=q=>handle({op:'focus',subject:'数学',grade:9,...q});
for(const [subject,topic,id] of [
 ['数学','我每次都把顶点当答案','s05'],['数学','顶点不在范围里怎么办','s05'],['物理','平方厘米怎么换成平方米','s11'],['英语','我词猜对了但老忘记加s','h09'],['语文','为什么这个词不能删','h03'],['化学','降温会析出多少克','s23'],
 ['物理','我总把末温当作温升','s25'],['数学','两次不放回的概率怎么算','s12'],['语文','作文一写就跑题','h06'],['化学','水少一半降温还能结晶吗','s23']]){
 a.equal((await ask({subject,topic})).skill,'f-'+id,topic);
}
a.ok(!(await ask({topic:'顶点式怎么写'})).skill);
a.ok(!(await ask({topic:'语篇填词',subject:'英语'})).skill);
const extra=JSON.parse(readFileSync('school-agent/family/extra61.json'));
for(const u of units){
 const skill='f-'+u.id,call=(mode,opt={})=>ask({mode,skill,subject:u.subject,...opt});
 const levels=await Promise.all([1,2,3].map(level=>call('提示',{level})));
 a.equal(new Set(levels.map(x=>x.hint)).size,3);
 const history=[{day:chinaDay(),result:'独立完成',hints:0,cued:false,task:skill+'-a'}];
 a.ok(!(await call('复测',{history})).task);
 a.equal((await call('复测',{history,intent:'再练'})).task.id,skill+'-b');
 const hand=await call('交接',{history,consent:true,shareProgress:true});
 const next=await call('复测',hand);
 a.equal(next.independent,0);a.equal(next.task.id,skill+'-c');
 a.ok(!hand.day&&!hand.history);
 a.ok(!(await call('复测',{intent:'暂停'})).task);
 if(extra[u.id]){
  const id=skill+'-d';
  a.equal((await call('复测',{seen:['a','b','c'].map(x=>skill+'-'+x)})).task.id,id);
  a.equal(lookupTask(skill,id).prompt,extra[u.id][0]);
  a.equal((await call('核对',{task:id})).reference,extra[u.id][1]);
 }
}
console.log('6.1 OK');
