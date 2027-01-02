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
  // Preserve the normal input order whenever it already works. A short task
  // filling the first block can otherwise strand a longer one at the end.
  const first=greedy(remaining.map(t=>({...t})),minutes,work,rest);
  if(!first.unfinished.length)return first;
  const all=fitAll(remaining,minutes,work,rest);
  if(all)return greedy([],minutes,work,rest,all);
  // If the entire list is impossible, still protect a feasible deadline tier.
  if(first.notice&&remaining.some(t=>!t.urgent)){
    const deadlines=fitAll(remaining.filter(t=>t.urgent),minutes,work,rest);
    if(deadlines)return greedy(remaining.filter(t=>!t.urgent),minutes,work,rest,deadlines);
  }
  return first;
}

function greedy(remaining,minutes,work,rest,steps=[]) {
  let cursor=steps.at(-1)?.end??0;
  let continuous=cursor-(steps.findLast(s=>s.kind==='休息')?.end??0);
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
    notice:(unfinished.some(t=>t.urgent)?'有临近截止的任务还没排完，需要先确认可拆部分或协调期限。':'')+
      (unfinished.some(t=>t.whole&&t.minutes>work)?'当前每段最多连续'+work+'分钟。整项需要更久，未拆分。可以确认延长单段或另约时间。':'')};
}

// Search only for a complete replacement. Never commit a failed branch or use
// a non-urgent task to jump a deadline. For indivisible jobs, trying orders and
// placing each as early as possible includes every feasible within-tier order.
// Limit work for difficult 30-task inputs. Exhaustion retains the valid plan.
function fitAll(tasks,minutes,work,rest) {
  if(tasks.some(t=>t.whole&&t.minutes>work))return null;
  const left=tasks.map(t=>t.minutes),steps=[],best=new Map();
  // Long whole jobs have the fewest possible placements. Try those first,
  // then smaller whole jobs and finally flexible minutes to fill the gaps.
  const width=t=>t.whole?t.minutes:0;
  const order=tasks.map((_,i)=>i).sort((a,b)=>width(tasks[b])-width(tasks[a]));
  const total=left.reduce((a,b)=>a+b,0);
  let attempts=20000;
  function visit(start,run,remaining){
    if(!remaining)return true;
    const pauses=Math.floor((run+remaining-1)/work);
    if(start+remaining+pauses*rest>minutes||attempts--<=0)return false;
    const key=run+':'+left.join(',');
    if(best.get(key)<=start)return false;
    best.set(key,start);
    const urgent=tasks.some((t,i)=>t.urgent&&left[i]);
    // If any same-tier job fits in the current gap, an early break is
    // unnecessary: moving that job here can only free space in later blocks.
    const canFit=run<work&&tasks.some((t,i)=>left[i]&&t.urgent===urgent&&run+width(t)<=work);
    const seen=new Set();
    for(const i of order){
      if(attempts<=0)break;
      const t=tasks[i],n=left[i];
      if(!n||t.urgent!==urgent)continue;
      // Equal-sized whole tasks and divisible minutes are interchangeable.
      const size=t.whole?n:0;
      if(seen.has(size)||(canFit&&run+size>work))continue;
      seen.add(size);
      const pause=run===work||run+size>work;
      const at=start+(pause?rest:0),block=pause?0:run;
      const amount=Math.min(n,work-block);
      const checkpoint=steps.length;
      if(pause)steps.push({kind:'休息',start,end:at});
      steps.push({id:t.id,subject:t.subject,kind:t.kind,start:at,end:at+amount});
      left[i]-=amount;
      if(visit(at+amount,block+amount,remaining-amount))return true;
      left[i]=n;
      steps.length=checkpoint;
    }
    return false;
  }
  return visit(0,0,total)?steps:null;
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
