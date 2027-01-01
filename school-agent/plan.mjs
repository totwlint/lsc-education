// Estimates only. Call with task categories, never with names or copied notices.
const kinds = ['作业','预习','订正','背诵','朗读','听说','作文','复习','整理书包','阅读','练习','项目'];
const subjects = ['数学','语文','英语','物理','化学','历史','道德与法治','体育与健康','地理','生物学','信息科技','艺术','劳动','综合实践','其他'];
const validMinutes = n => Number.isSafeInteger(n) && n>0 && n<=360;

export function plan(minutes, tasks, {work=20, rest=3}={}) {
  if(!validMinutes(minutes)||!validMinutes(work)||!validMinutes(rest)||
       !Array.isArray(tasks)||tasks.length>30) throw new RangeError('请核对可用分钟数和任务数量。');
  const remaining = tasks.map((t,i)=>{
    if(!t || !subjects.includes(t.subject) || !kinds.includes(t.kind) || !validMinutes(t.minutes) ||
      ![t.done,t.urgent,t.whole].every(f=>f===undefined || typeof f==='boolean'))
      throw new RangeError('请只提供学科、任务类别、预计分钟数和可选标记。');
    return {id:i+1,subject:t.subject,kind:t.kind,minutes:t.minutes,
      urgent:!!t.urgent,whole:!!t.whole,done:!!t.done};
  }).filter(t=>!t.done).sort((a,b)=>Number(b.urgent)-Number(a.urgent));
  const steps=[];
  let cursor=0, continuous=0;
  while(cursor<minutes) {
    const gap=continuous===work?rest:0;
    let free=Math.min(minutes-cursor-gap, gap?work:work-continuous);
    if(free<=0)break;
    let next=remaining.find(t=>t.minutes>0 && (!t.whole||t.minutes<=free));
    let takeBreak=gap;
    if(!next && continuous>0 && !gap) {
      // Allow an early break if the next unsplittable task needs a fresh block.
      takeBreak=rest;
      free=Math.min(work,minutes-cursor-rest);
      next=remaining.find(t=>t.minutes>0 && t.minutes<=free);
    }
    if(!next)break;
    if(takeBreak) {
      steps.push({kind:'休息',start:cursor,end:cursor+rest});
      cursor+=rest;
      continuous=0;
    }
    const duration=Math.min(next.minutes,free);
    steps.push({id:next.id,subject:next.subject,kind:next.kind,start:cursor,end:cursor+duration});
    next.minutes-=duration;
    cursor+=duration;
    continuous+=duration;
  }
  const unfinished=remaining.filter(t=>t.minutes>0);
  return {minutes,used:cursor,unused:minutes-cursor,steps,unfinished,
    notice:unfinished.some(t=>t.urgent)?'有临近截止的任务还没排完，需要先确认可拆部分或协调期限。':''};
}

if(import.meta.main) {
  let input='';
  process.stdin.setEncoding('utf8');
  for await(const chunk of process.stdin) {
    input+=chunk;
    if(input.length>8192)break;
  }
  try{
    if(input.length>8192)throw new Error();
    const {minutes,tasks,options}=JSON.parse(input);
    console.log(JSON.stringify(plan(minutes,tasks,options)));
  } catch {
    console.log(JSON.stringify({error:'请核对学科、任务类别和分钟数。不要输入个人信息。'}));
    process.exitCode=2;
  }
}
