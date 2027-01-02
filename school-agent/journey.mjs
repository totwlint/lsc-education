// Stateless bridge for the tutor. A child's words, images and identity never enter this API.
// Numeric task numbers refer to distinct personal exercises within this conversation only.
import { recommend,compareMarks } from './adaptive.mjs';
import { skills,criterion,selectTask } from './transfer.mjs';
import { studyContext } from './evidence/context.mjs';
import { runMemory } from './memory.mjs';

const index=new Map(skills(3).map(s=>[s.id,s]));
const causes=['前提','概念','审题','建模','运算','依据','时间'];
const statuses=['跳过','待辨','听懂','提示完成','自行订正','独立完成',...causes];
const valid=(ok)=>{if(!ok)throw new RangeError('只接收匿名目标、题序、证据类别、有效日期和可用时长。')};
function fields(row,allowed){
  valid(row&&typeof row==='object'&&!Array.isArray(row)&&Object.keys(row).every(k=>allowed.includes(k)));
}
function date(value) {
  valid(typeof value==='string'&&/^20\d\d-\d\d-\d\d$/.test(value)&&Number.isFinite(Date.parse(value))&&
    new Date(value).toISOString().slice(0,10)===value);
  return value;
}
const todayChina=()=>new Date(Date.now()+8*3600000).toISOString().slice(0,10);
function trackInfo(track,today) {
  fields(track,['skill','history','seen','aim','minutes','loss','urgent','prerequisite','required','marks']);
  const {skill,history=[],seen=[],aim='独立运用',marks,...ranking}=track;
  const spec=index.get(skill);
  valid(spec&&Array.isArray(history)&&history.length<=100&&Array.isArray(seen)&&seen.length<=4);
  const seenSet=new Set(seen);
  for(const id of seenSet)valid(criterion(id).skill===skill);
  const ids=new Map(),proof=[];
  let lastDay, recent, lastIndependentDay;
  const evidence=history.map((ev,i)=>{
    fields(ev,['task','day','form','result','hints','cued']);
    const {task,day,form,hints=0,cued=false}=ev;
    valid(typeof cued==='boolean');
    let result=ev.result;
    valid(statuses.includes(result)&&Number.isInteger(hints)&&hints>=0&&hints<=100);
    if(day!==undefined){
      valid(date(day)<=today&&(!lastDay||lastDay<=day));
      lastDay=day;
    }
    const internal=typeof task==='string';
    if(internal) valid(criterion(task).skill===skill);
    else valid(Number.isInteger(task)&&task>=1&&task<=10000);
    valid(form===undefined||['原题','订正','新题','迁移'].includes(form));
    const duplicate=ids.has(task)||seenSet.has(task)||form==='订正';
    if(!ids.has(task))ids.set(task,i+1);
    if(internal)seenSet.add(task);
    const kind=duplicate?'订正':internal?criterion(task).form:(form??'原题');
    if(result==='独立完成'&&(hints||cued))result='提示完成';
    if(result==='独立完成'&&duplicate)result='自行订正';
    const independent=result==='独立完成';
    const retention=!!(independent&&day&&lastIndependentDay&&day>lastIndependentDay&&kind!=='原题');
    // A second success today keeps the earlier proof. It does not count as a second review day.
    const carriesReview=retention||!!(independent&&day&&recent?.retention&&recent.day===day);
    if(result!=='跳过'){
      recent={day,result,kind,retention:carriesReview,hints};
      if(independent)lastIndependentDay=day;
      else lastIndependentDay=undefined; // Unresolved work interrupts a retention claim, not prior credit.
    }
    if(independent)proof.push({transfer:kind==='迁移',retention});
    return {item:ids.get(task),form:carriesReview&&aim==='保持'?'隔次新题':kind,result};
  });
  const revisit=!!(recent?.day&&recent.day<today&&recent.result==='独立完成'&&!recent.retention);
  const goal={subject:spec.subject,aim,evidence,revisit,...ranking};
  const summary={skill,goal:spec.goal,latest:recent?.result??'待验证',independent:proof.length,
    transfer:proof.filter(v=>v.transfer).length,laterIndependent:proof.filter(v=>v.retention).length,
    ...(marks===undefined?{}:{marks:compareMarks(marks)})};
  return {goal,summary,spec,seen:[...seenSet],recent};
}

function lineFor({spec,recent},action){
  const condition=!recent?'未验证':recent.retention?'隔日新题独立完成':
    recent.kind==='迁移'&&recent.result==='独立完成'?'换情境独立完成':
    causes.includes(recent.result)?'仍需再试':recent.result;
  const next=action.type==='迁移验证'?'换情境独立试一次':
    action.type==='收尾'||action.type==='留待复查'?'隔天有机会再独立试新题':
    action.type==='独立验证'?'换一道未做题，先不提示':'先看上次卡住的一步';
  return ['续学',spec.subject,spec.label,condition,'下次'+next].join('｜');
}

export function journey(input,{today=todayChina()}={}) {
  fields(input,['tracks','minutes','intent','focus','handoff','year','hasTask','practice','context']);
  const {tracks=[],minutes,intent='学习',focus,handoff=false,year,hasTask=false,practice=false,context=false}=input;
  valid(Array.isArray(tracks)&&tracks.length<=30&&[handoff,hasTask,practice,context].every(v=>typeof v==='boolean'));
  valid(year===undefined||Number.isInteger(year)&&year>=2000&&year<=2099);
  valid(['学习','暂停','倾诉','只核对','讲解','探索','再练'].includes(intent));
  if(intent==='暂停'||minutes===0)return recommend({paused:true});
  if(intent==='倾诉')return {steps:[],actions:[],used:0,notice:'先听你说，暂时不安排练习。'};
  date(today);
  const states=tracks.map(t=>trackInfo(t,today));
  const active=focus===undefined?states[0]:states.find(t=>t.spec.id===focus);
  if(focus!==undefined)valid(active);
  const selected=focus!==undefined||intent!=='学习'||hasTask?(active?[active]:[]):states;
  const plan=recommend({minutes,goals:selected.map(t=>({...t.goal,intent}))});
  if(!selected.length)return {...plan,notice:'先接着眼前的问题。没有题时，说一个关键词就可以。'};
  const first=plan.steps.find(s=>s.id);
  const action=plan.actions.find(a=>a.id===first?.id);
  const pending=action??plan.actions.find(a=>a.id===plan.unfinished?.[0]?.id)??plan.actions[0];
  const current=selected[pending.id-1];
  const response={...plan,progress:selected.map(t=>t.summary)};
  if(handoff)response.handoff=lineFor(current,pending);
  if(!action) {
    if(['讲解','只核对','探索'].includes(intent)&&minutes>0)
      response.notice='先回应当前问题，只说最关键的一步。';
    if(minutes>0&&plan.unfinished?.length&&(intent==='再练'||practice)&&!hasTask&&
        ['独立验证','迁移验证'].includes(pending.type)){
      response.micro={skill:current.spec.id,goal:current.spec.goal,minutes:Math.min(2,minutes),
        instruction:'完整任务暂缓。只取一个能在剩余时间完成的步骤，独立核验。不能据此把整题记为通过。'};
    }
    return response;
  }
  response.current={skill:current.spec.id,goal:current.spec.goal,type:action.type,minutes:action.minutes};
  if(context)response.context=studyContext({subject:current.spec.subject,year:year??''});
  if(!hasTask&&(practice||intent==='再练')&&['迁移验证','独立验证'].includes(action.type))
    response.task=selectTask({skill:current.spec.id,seen:current.seen,transfer:action.type==='迁移验证'});
  return response;
}

// Only a separate trusted guardian host may invoke this. No implicit enable/status or write.
// A broad topic cannot establish that a specific skill was learned or that a task is unseen.
export function reviewQueue(alias,options) {
  const result=runMemory(['due',alias],options);
  if(!result.ok)return {ok:false,code:result.error.code};
  return {ok:true,due:result.due.map(({topic,label,nextAction,lastEvidence})=>({
    label,nextAction,observation:lastEvidence?.result,
    candidates:skills().filter(s=>s.topic===topic).map(s=>s.id)
  })),nextReview:result.nextReview,notice:'先核对具体卡点和是否做过，再选新题。没有匹配就用手边材料。'};
}

if(import.meta.main) {
  let data='';
  try {
    process.stdin.setEncoding('utf8');
    for await(const chunk of process.stdin){data+=chunk;valid(data.length<=32768)}
    console.log(JSON.stringify(journey(JSON.parse(data))));
  } catch {
    console.error('请检查匿名分类，勿传原话或个人资料。');
    process.exitCode=2;
  }
}
