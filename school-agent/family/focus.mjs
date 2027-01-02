import {units,criterion,selectTask} from '../transfer.mjs';
import {ensure,only,analyze,chinaDay,causes} from '../profile/model.mjs';
import {canonicalSubject} from '../evidence/retrieve.mjs';
import {match,help} from './dialog.mjs';
export function focus(q){
 only(q,['op','mode','subject','grade','topic','skill','task','steps','history','seen','consent','intent','evidence','level','shareProgress','resume']);
 const {mode='诊断',subject,grade,topic,skill,task,steps=[],history=[],seen=[],intent='学习'}=q;
 ensure([7,8,9].includes(grade)&&typeof subject==='string'&&['学习','再练','暂停','只核对','倾诉'].includes(intent));
 if(['暂停','倾诉'].includes(intent)||intent==='只核对'&&mode!=='核对')return {notice:'只回应当前意愿，不另派题。'};
 ensure(topic===undefined||typeof topic==='string'&&topic.length<=40);
 ensure(skill===undefined||typeof skill==='string'&&/^f-[sho]\d\d$/.test(skill));
 const pool=units.filter(r=>r.grade<=grade&&(r.subject===subject||r.subject===canonicalSubject(subject))&&(!skill||skill==='f-'+r.id));
 const rows=match(pool,topic);
 const choices=rows.map(r=>({skill:'f-'+r.id,goal:r.goal,probe:r.probe}));
 if(rows.length!==1||!skill&&!topic)return {choices,notice:!choices.length?'有原题就直接接着讲。否则请孩子指出卡住的一步，不要求报术语。':choices.length===2?'只问一个能区分两个目标的问题。':'根据原答缩小范围，不向学生展示菜单。'};
 const r=rows[0],key='f-'+r.id,base=choices[0];
 if(r.id==='s11'&&/平方厘米|cm[²2]/i.test(topic??''))base.probe='1米等于100厘米。把正方形的长和宽都换成厘米，面积要乘几次100？';
 ensure(Array.isArray(steps)&&steps.length<=15&&steps.every(s=>[...causes,'通过','待辨'].includes(s)));
 const bad=steps.findIndex(x=>x!=='通过');
 if(mode==='诊断'){
   const cause=bad<0?'待验证':steps[bad];
   const move=({前提:'先核对所需的前置知识。',概念:'用一个反例检查能否分清条件。',审题:'复述漏掉的条件，它会改变哪一步？',建模:'先标出对象和对应关系，暂不计算。',运算:'保留思路，只代回或估算出错的一步。',依据:'为这一步补一条题中证据。',时间:'定位耗时最长的一步，先不限时验证。'})[cause]??r.probe;
   return {...base,first:bad<0?null:bad+1,cause,move,notice:'只核实第一处缺依据的步骤，后续连带错误不重复计错。'};
 }
 if(mode==='提示'){ensure(q.level===undefined||[1,2,3].includes(q.level));return help(r,q.level??1)}
 if(mode==='讲解')return {method:r.rule,goal:r.goal};
 if(mode==='核对'){const c=criterion(task);ensure(c.skill===key);return {method:r.rule,reference:c.example}}
 if(mode==='验选'){
   const e=q.evidence;
   only(e,['necessary','complete','solved','inScope','assessable']);
   const missing=['necessary','complete','solved','inScope','assessable'].filter(k=>e[k]!==true);
   if(task&&criterion(task).skill!==key)missing.push('skill');
   const ready=!missing.length;
   return {eligible:ready,missing,goal:r.goal,notice:ready?'可作为候选，仍须核实实际作答。':'不能计入该能力独立验证，补材料或另换题。'};
 }
 ensure(Array.isArray(history)&&history.length<=100&&Array.isArray(seen)&&seen.every(t=>criterion(t).skill===key));
 const used=new Set(seen);
 let last='';
 const events=history.map((x,i)=>{
   only(x,['task','result','day','hints','cued']);
   const c=criterion(x.task);
   ensure(c.skill===key&&[...causes,'独立完成','待辨','跳过','听懂','自行订正','提示完成'].includes(x.result)&&Number.isInteger(x.hints)&&x.hints>=0&&x.hints<=20&&typeof x.cued==='boolean');
   ensure(typeof x.day==='string'&&/^20\d\d-\d\d-\d\d$/.test(x.day)&&x.day<=chinaDay()&&x.day>=last&&new Date(x.day).toISOString().startsWith(x.day));
   last=x.day;
   const form=used.has(x.task)?'订正':c.form;used.add(x.task);
   return {...x,kind:'work',skill:key,id:x.day.replaceAll('-','')+'-'+(100+i),form};
 });
 const g=analyze(events)[0],success=g?.last?.result==='独立完成';
 const states=['曾借助提示','曾独立完成','仍待核实'];
 if(mode==='交接'){
   ensure(q.consent===true);
   const share={skill:key,seen:[...used]};
   if(q.shareProgress===true&&g?.last)share.resume=success?states[1]:g.last.result==='提示完成'?states[0]:states[2];
   return share;
 }
 ensure(mode==='复测');
 ensure(q.resume===undefined||states.includes(q.resume)&&seen.length>0);
 const verified=success&&g.last.form==='迁移'&&g.last.retained&&g.successDays>=2;
 const status=verified?'已有隔日独立迁移证据':success?'独立完成，待隔日迁移':g?.last?.result??'待验证';
 const out={skill:key,goal:r.goal,status,independent:g?.independent??0,assisted:g?.assisted??0,review:g?.review};
 if(['音乐','美术','舞蹈','影视','戏剧','体育与健康','劳动','艺术'].includes(subject)||r.id==='h10')out.scope='仅反映书面任务，听辨、口语及实际表现待单独验证。';
 if(q.resume&&!history.length)out.context='自愿转述，'+q.resume+'。仅用于选题，不计入独立次数。';
 if(verified&&intent!=='再练')return {...out,notice:'本轮收尾，按期复查。'};
 const today=success&&last===chinaDay();
 if(today&&intent!=='再练')return {...out,notice:'可以收尾。想继续可再练一道，隔天再验证。'};
 if(today)out.notice='同日加练，不计为隔日保持。';
 const next=selectTask({skill:key,seen:[...used],transfer:!!(success&&!today&&!verified||!history.length&&q.resume===states[1])});
 if(!next.id)next.instruction+=' 必须检验“'+r.goal+'”。改变素材，先验解再发题。方法边界供教师核对：'+r.rule;
 return {...out,task:next.id?{...next,form:criterion(next.id).form}:next};
}
