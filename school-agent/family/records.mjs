import {report,planFrom,validate,skillsIndex} from '../profile/model.mjs';
import {subjectOf,subjects,focusOf} from './knowledge.mjs';
import {plan} from '../plan.mjs';

const catalogue=skillsIndex();
const badge=id=>catalogue.find(x=>x.id===id)?.label;
const namedSkill=(subject,label)=>{
  const match=focusOf(label);
  if(match?.subject===subject&&label.match(match.pattern)?.[0]===label)return match;
  return catalogue.find(x=>x.subject===subject&&x.label===label);
};
const lossText=e=>e?.losses?.map(x=>badge(x.skill)+'扣'+x.points+'分').join('、');
const chronology=(a,b)=>a.day.localeCompare(b.day)||Number(a.id.slice(9))-Number(b.id.slice(9));
// Use only the latest paper per subject. Never pool marks from different comparison groups.
function familyPlan(rows,opts,today){
  const latest=new Map();
  for(const e of rows.filter(x=>x.kind==='exam'&&x.day<=today&&x.subject!=='总分').sort(chronology))
    latest.set(e.subject,e);
  const active=[...latest.values()].filter(e=>e.comparable&&e.losses?.length).sort(chronology);
  const series=opts.series??active.at(-1)?.series;
  const scope=rows.filter(e=>e.kind!=='exam'||latest.get(e.subject)===e);
  return planFrom(scope,{...opts,series},today);
}

// One sequence allocator for all kinds of events in this local session.
// The archive's existing revision check catches concurrent writers. Never retry on a new session automatically.
export function ledger(archive,today){
  const transient=[];
  const history=()=>archive?archive.history():transient.slice();
  const prefix=today.replaceAll('-','')+'-';
  let high=history().reduce((n,e)=>e.day===today?Math.max(n,Number(e.id.slice(9))):n,0);
  function commit(batch){
    const events=batch.map(e=>validate({...e,day:today,id:prefix+String(++high).padStart(3,'0')},today));
    if(archive)return archive.commit(events);
    transient.push(...events);
    return {saved:events.length};
  }
  return {history,commit,report:()=>archive?archive.report():report(transient,today),
    plan:opts=>familyPlan(history(),opts,today)};
}
export function schoolResult(q){
  if(!/^(?:请|帮我)?(?:记下|记录|录入|登记|设置|设定|更新)/.test(q))return;
  const parts=q.split(/[，、]/);
  const split=parts.findIndex(s=>/扣|失分|丢/.test(s));
  const details=split<0?[]:parts.slice(split);
  if(split>=0)q=parts.slice(0,split).join('，');
  q=q.replace(/^(?:请|帮我)?(?:记下|记录|录入|登记|设置|设定|更新)(?:孩子)?(?:这次)?/,'记录')
    .replace(/(?:考了|考到|得了|这次考了|目标是|目标定为)/,m=>m.startsWith('目标')?'目标':'')
    .replace('，总分','，满分');
  if(!/(?:第|组别)\d+组/.test(q))q=q.replace(/，?(同口径|可比|不同口径|不可比|待核)?$/,(_,mark)=>'第1组'+(mark??''));
  const goals=/目标/.test(q),kind=goals?'goal':'exam';
  const exact=q.match(/(\d{1,4}(?:\.\d{1,2})?)分?(?:\/|，?满分)(\d{1,4}(?:\.\d{1,2})?)分?/);
  const group=q.match(/(?:第|组别)([1-9]\d{0,2})组/);
  const subject=q.includes('总分')?'总分':subjectOf(q);
  const uncertain=/不确定|不同口径|不可比|待核/.test(q);
  const comparable=!uncertain&&/同口径|可比/.test(q);
  const pattern=/^(?:请|帮我)?(?:记录|录入|记下|登记|设置|设定|更新)(?:语文|数学|英语|物理|化学|历史|道德与法治|道法|体育与健康|体育|生物学?|地理|信息科技|艺术|总分)(?:成绩|目标分?|考试成绩)?\d{1,4}(?:\.\d{1,2})?分?(?:\/|，?满分)\d{1,4}(?:\.\d{1,2})?分?，?(?:第|组别)[1-9]\d{0,2}组，?(?:同口径|可比|不同口径|不可比|待核)?[。！]?$/;
  if(!pattern.test(q)||!subject||!exact||!group||+exact[1]>+exact[2]||+exact[2]<=0||+exact[2]>2000)
    return {message:'请一次只说一科、得分和满分，以及同类试卷的组号。例如“记录英语92/140第1组同口径”，或“设置英语目标110/140第1组”。不同范围或评分标准请分组。'};
  const event={kind,subject,series:+group[1],outOf:+exact[2],...(goals?{target:+exact[1]}:{score:+exact[1],comparable})};
  if(details.length){
    if(goals||subject==='总分')return {message:'请把扣分记在对应的单科实测里，目标和总分不拆分。'};
    const losses=[];
    for(const detail of details){
      const m=detail.match(/^(.+?)(?:扣了?|失分|丢了?)(\d{1,4}(?:\.\d{1,2})?)分?$/);
      const skill=m&&namedSkill(subject,m[1]);
      if(!skill||!(+m[2]>0))return {message:'没有准确匹配这科的扣分项，整条未记录。可以说“记录英语92/140同口径，语篇填词扣4分”。'};
      if(losses.some(x=>x.skill===skill.id||x.skill===skill.topic||catalogue.find(t=>t.id===x.skill)?.topic===skill.id))
        return {message:'有重复或包含关系的扣分项，先合并后再说一次。整条未记录。'};
      losses.push({skill:skill.id,points:+m[2]});
    }
    if(losses.length>30||losses.reduce((n,x)=>n+x.points,0)>event.outOf-event.score+1e-8)
      return {message:'扣分分配超过卷面失分或项目上限，整条未记录。请核对。'};
    event.losses=losses;
  }
  return {event,message:'将记录'+subject+(goals?'目标':'实测')+exact[1]+'/'+exact[2]+'，第'+group[1]+'组'+
    (event.losses?'，'+lossText(event)+(comparable?'，用于选择复查题':'，仅作记录'):'')+
    (goals?'':comparable?'，已确认同口径':'，暂不作分差比较')+'。只回复“确认”才保存，其他回复会取消。'};
}
export function recap(record,parent){
  const r=record.report(),w=r.weekly[0];
  const messages=[(parent?'近七天':'学习进度')+'有 '+w.attempts+' 次练习尝试，独立完成 '+w.independent+' 次，提示或反馈后完成 '+w.assisted+' 次。'];
  const due=r.skills.filter(g=>g.due).sort((x,y)=>x.review.localeCompare(y.review));
  const latest=r.skills.filter(g=>g.last).sort((x,y)=>chronology(y.last,x.last))[0];
  const title=g=>g.label.startsWith(g.subject)?g.label:g.subject+' · '+g.label;
  if(due.length)messages.push('可以先复查'+title(due[0])+'，换一道新题。');
  else if(latest)messages.push('最近一次练了'+title(latest)+'，下次复查日期 '+latest.review+'。');
  if(parent){
    for(const item of r.results.slice(-8)){
      const e=item.latest;
      messages.push(item.subject+'第'+item.series+'组　'+(e?.level??(e?e.score+'/'+e.outOf:'暂无实测'))+
        (item.goal?'，目标 '+(item.goal.target??item.goal.minLevel):'')+
        (item.change!==undefined?'，同口径较上次 '+(item.change>0?'+':'')+item.change+' 分':'，'+item.status)+
        (item.remaining!==undefined?'，距目标还差 '+item.remaining+' 分':'')+
          (item.lossChanges?.length?'。两次均标注的扣分变化　'+item.lossChanges.map(x=>x.label+(x.recovered>0?'少扣':x.recovered<0?'多扣':'持平')+(x.recovered?Math.abs(x.recovered)+'分':'')).join('、')+'。不能据此归因':'')+
        (e?.losses?.length?'。卷面记录　'+lossText(e):''));
    }
    if(latest?.last?.result==='待辨')messages.push('最近一题还需要核对。先请孩子讲第一步，确认卡点后再决定要不要加练。');
    if(latest?.last?.result==='提示完成')messages.push('最近一次有提示或反馈。下一次先让孩子独立做一道未见过的同类题。');
    if(!r.results.length)messages.push('还没有实测成绩，不能判断实际涨分。');
    messages.push('独立完成次数与实测分数分开看。');
  }
  return messages.join('\n');
}
// Preserve the learner's task label while mapping it to an existing planning category.
const taskAliases={
  听力:'听说',口语:'听说',听写:'练习',默写:'练习',错题:'订正',错题订正:'订正',改错:'订正',
  实验报告:'作业',实验:'复习',读图:'练习',材料题:'练习',单词:'背诵',刷题:'练习',试卷:'练习'
};
const kinds=['作业','订正','预习','复习','背诵','朗读','听说','阅读','练习','作文','项目',...Object.keys(taskAliases)];
const taskPattern=new RegExp('('+[...subjects,'道法','体育','生物','政治','音乐','美术'].join('|')+')('+kinds.join('|')+')(\\d+)分钟(明天交|急)?','g');
const numericMinutes=q=>q.replace(/[零一二两三四五六七八九十百]+(?=分钟)/g,s=>{
  if(s==='零')return '0';
  if(/百[一二两三四五六七八九]$/.test(s))return s; // Ambiguous spoken hundreds.
  const parts=s.replaceAll('两','二').match(/^(?:([一二三])百零?)?(?:([一二三四五六七八九]?)十)?([一二三四五六七八九]?)$/);
  if(!parts)return s;
  const digit=x=>x?'零一二三四五六七八九'.indexOf(x):0;
  return String(digit(parts[1])*100+(parts[2]===undefined?0:digit(parts[2])||1)*10+digit(parts[3]));
});
export function schedule(q,record,nowSubject){
  q=numericMinutes(q);
  const budget=q.match(/(?:只有|还有|剩下?|总共|总计|今晚|今天|用|可用|有|给我|安排|计划|^)(\d+)分钟/)?.[1];
  if(!budget||+budget>360)return '今天能用多少分钟？例如“今晚有25分钟，数学订正10分钟，英语背诵12分钟”。';
  if(!+budget)return '今天先停，不加练。';
  const tasks=[],names=[];
  for(const m of q.matchAll(taskPattern)){
    if(!+m[3]||+m[3]>360||tasks.length===30)return '请核对每项作业的分钟数。';
    names.push(m[1]+m[2]);
    const deadline=/(?:^|[，、])(?:明天交|急)(?:的)?$/.test(q.slice(0,m.index));
    tasks.push({subject:subjectOf(m[1]),kind:taskAliases[m[2]]??m[2],minutes:+m[3],urgent:!!m[4]||deadline});
  }
  // A partial parse must not look like a complete plan. Ask about the missing part.
  const unparsed=q.replace(taskPattern,'');
  if((unparsed.match(/分钟/g)?.length??0)!==1||tasks.length&&subjectOf(unparsed))
    return (names.length?'已识别'+names.join('、')+'。':'')+'还有任务或时长没识别，先不排。请确认一下总时间和每项的学科、内容、分钟数。';
  if(tasks.length){
    const r=plan(+budget,tasks);
    const items=r.steps.map(s=>s.start+'–'+s.end+' 分钟　'+(names[s.id-1]??s.kind));
    if(r.unfinished.length)items.push('放不下的部分　'+r.unfinished.map(t=>names[t.id-1]+t.minutes+'分钟').join('、'));
    return [...items,r.notice].filter(Boolean).join('\n');
  }
  const p=record.plan({minutes:+budget});
  if(p.skill){
    const labels=new Map(catalogue.map(g=>[g.id,g.label]));
    if(p.micro)return '时间短，先用 '+p.micro.minutes+' 分钟看'+p.subject+'的'+p.label+'，只做一步，整题留到下次。';
    const steps=p.steps.map(s=>s.kind==='休息'?'休息 '+(s.end-s.start)+' 分钟':
      (s.end-s.start)+' 分钟　'+s.subject+' · '+(labels.get(p.queue[s.id-1])??s.kind)+'，'+p.actions[s.id-1].description);
    const why=p.actions.some(a=>a.loss>0)?'结合最近试卷记下的扣分点，先核实哪一步卡住了。':'按到期复习和已核实的表现来排。';
    return [why,...steps,p.unfinished?.length?'其余内容留待下次。':''].filter(Boolean).join('\n');
  }
  const sub=subjectOf(q)??nowSubject;
  return !sub?'没有到期复习。今天最想先解决哪一科的一个问题？':
    +budget<5?'用 '+budget+' 分钟只看'+sub+'最卡的一步，不要求整题做完。':
    '先用 2 分钟找出'+sub+'第一处卡点，再用 '+Math.min(6,budget-2)+' 分钟独立试一道。做完看情况再排。';
}
