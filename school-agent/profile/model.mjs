// Anonymous, strictly typed observations. No learner names, pictures, raw work or free-text fields.
import {readFileSync} from 'node:fs';
import {runMemory} from '../memory.mjs';
import {createQuestion,questionStem} from '../practice.mjs';
import {skills,criterion,selectTask,wordCheck,taskPrompt} from '../transfer.mjs';
import {recommend,compareMarks} from '../adaptive.mjs';

export const chinaDay=()=>new Date(Date.now()+28800000).toISOString().slice(0,10);
const dateAfter=(s,d)=>new Date(Date.parse(s)+86400000*d).toISOString().slice(0,10);
const subjects={math:'数学',chinese:'语文',english:'英语',physics:'物理',chemistry:'化学',history:'历史',
  civics:'道德与法治',geography:'地理',biology:'生物学',it:'信息科技',art:'艺术',pe:'体育与健康'};
const more={'science.physics':'物理','science.biology':'生物学','science.chemistry':'化学'};
const topics=runMemory(['topics']).topics; // Static dictionary only. Never opens a family store.
const fine=new Map(skills(3).map(s=>[s.id,s]));
const catalog=new Map(Object.entries(topics).map(([id,label])=>[id,{id,label,topic:id,
  subject:more[id]??subjects[id.split('.')[0]]??'其他'}]));
for(const [id,obj] of fine)catalog.set(id,obj);
const gzp=new Map(readFileSync(new URL('../evidence/exercises.jsonl',import.meta.url),'utf8').trim()
  .split(/\r?\n/).map(s=>{const {id,prompt,subject}=JSON.parse(s);return [id,{subject,prompt}]}));
const links=[
  ['math.quadratic','math-width'],['math.geometry'],['math.equations','math.word'],['math.algebra'],
  ['chinese.reading','cn-proof'],['chinese.reading'],['chinese.writing'],
  ['english.reading','en-read','en-write'],['english.verbs','en-gap'],['english.oral'],
  ['science.physics','power'],['science.physics'],['science.physics'],['science.chemistry'],
  ['science.chemistry'],['science.chemistry'],['history.general'],['history.timeline','history-source'],
  ['civics.participation','civic-evidence'],['civics.general'],['pe.general'],['geography.scale','map-scale'],
  ['biology.ecology'],['it.algorithm','it-trace'],['art.composition','art-intent'],['art.general']
];
export const exerciseSkill=id=>gzp.has(id)?links[Number(id.slice(3))-1]?.[0]:undefined;
catalog.set('english.oral',{id:'english.oral',topic:'english.oral',subject:'英语',label:'英语听说'});
export const skillsIndex=()=>Array.from(catalog.values(),s=>({...s}));
export const causes=['前提','概念','审题','建模','运算','依据','时间'];
export const methods=['画图','列表','类比','反例','示范','代回','复述','分步','朗读','独练','讲解','其他'];
export function ensure(ok,msg='只接受经同意的匿名字段，请检查日期、编号和分类。'){
  if(!ok)throw new RangeError(msg);
}
export function only(v,allowed){
  ensure(v&&Object.getPrototypeOf(v)===Object.prototype&&Object.keys(v).every(k=>allowed.includes(k)));
}
const int=(n,lo,hi)=>Number.isSafeInteger(n)&&lo<=n&&n<=hi;
const value=(x,max=2000)=>Number.isFinite(x)&&x>=0&&x<=max;
const pick=(x,choices)=>typeof x==='string'&&choices.includes(x);
export function day(s){
  ensure(typeof s==='string'&&/^20\d\d-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&dateAfter(s,0)===s);
  return s;
}
const marksSubjects=[...Object.values(subjects),'总分','其他'];
const validSubject=s=>marksSubjects.includes(s);
const results=['待辨','跳过','听懂','提示完成','自行订正','独立完成',...causes];
const forms=['原题','订正','新题','迁移'];
const common=['id','kind','day'];
export const config={
  basic:['grade','year','minutes','targetSchool','targetTotal','totalScale'],
  course:['subject','edition','volume','chapter','section'],
  goal:['subject','series','target','outOf','deadline','minLevel'],
  exam:['subject','series','score','outOf','comparable','level','losses'],
  work:['skill','task','form','result','hints','cued','method','minutes','cause','reference','source']
};
export function lookupTask(skill,task){
  const spec=catalog.get(skill);ensure(spec);
  if(int(task,1,999999))return {source:'自留题号',number:task};
  ensure(typeof task==='string'&&task.length<=65);
  if(gzp.has(task)){
    const x=gzp.get(task);ensure(spec.subject===x.subject&&links[Number(task.slice(3))-1]?.includes(skill));
    return {source:'随身题',prompt:x.prompt};
  }
  if(/^p[12]:/.test(task)){
    const [,grade,topic,difficulty,seed]=task.split(':');
    const q=createQuestion({id:task,grade,topic,difficulty,seed});
    ensure(q.id===task&&q.memoryTopic===spec.topic);
    return {source:'封闭题',prompt:q.prompt};
  }
  const c=criterion(task);ensure(skill===c.skill);
  return {source:'材料题',prompt:taskPrompt(task),form:c.form};
}
export function validate(e,today=chinaDay()){
  ensure(e&&Object.hasOwn(config,e.kind)&&typeof e.kind==='string');
  only(e,[...common,...config[e.kind]]);
  ensure(typeof e.id==='string'&&/^20\d{6}-(?:\d{3}|[1-9]\d{3,4})$/.test(e.id)&&day(e.day)<=day(today)
    &&e.id.split('-')[0]===e.day.replaceAll('-',''));
  const has=k=>Object.hasOwn(e,k);
  if(e.kind==='basic'){
    ensure(int(e.grade,1,9)&&(!has('year')||int(e.year,2000,2099))&&(!has('minutes')||int(e.minutes,1,360)));
    if(has('targetSchool'))ensure(int(e.targetSchool,1,30)); // local shortlist position, never school name
    if(has('targetTotal')||has('totalScale'))ensure(value(e.totalScale)&&e.totalScale>0&&value(e.targetTotal,e.totalScale));
  }else if(e.kind==='work'){
    const q=lookupTask(e.skill,e.task);
    ensure(pick(e.result,results)&&pick(e.form,forms));
    if(q.form)ensure(q.form===e.form||e.form==='订正');
    if(has('source'))ensure(pick(e.source,['当面核对','家长核对','仅自述','旧库','本机判题']));
    if(e.source==='本机判题')ensure(q.source==='封闭题'||(q.source==='材料题'&&wordCheck(e.task,0)?.needsReason===false));
    if(has('cause'))ensure(causes.includes(e.cause)&&['提示完成','自行订正','待辨',...causes].includes(e.result)&&
      (!causes.includes(e.result)||e.result===e.cause));
    if(has('hints'))ensure(int(e.hints,0,100));
    if(has('cued'))ensure(typeof e.cued==='boolean');
    if(has('method'))ensure(methods.includes(e.method));
    if(has('minutes'))ensure(int(e.minutes,1,360));
    if(has('reference')){
      ensure(Number.isInteger(e.task));
      only(e.reference,['book','page','number']);
      ensure(int(e.reference.book,1,99)&&int(e.reference.page,1,3000)&&int(e.reference.number,1,500));
    }
  }else{
    ensure(validSubject(e.subject));
    if(e.kind==='course'){
      ensure(e.subject!=='总分'&&pick(e.edition,['人教','统编','沪教','北师大','粤教','沪粤','外研','苏教','其他','待核'])&&
        pick(e.volume,['上','下','全','待核'])&&int(e.chapter,1,200)&&(!has('section')||int(e.section,1,100)));
    }else{
      ensure(int(e.series,1,999)); // a vetted comparison group, not a title
      if(has('deadline'))day(e.deadline);
      if(has('level')||has('minLevel')){
        ensure(pick(e.level??e.minLevel,['A','B','C','D','E'])&&!['outOf','score','target','losses','comparable'].some(has));
      }else{
        ensure(value(e.outOf)&&e.outOf>0&&value(e.kind==='exam'?e.score:e.target,e.outOf));
        if(e.kind==='exam'){
          ensure(typeof e.comparable==='boolean');
          if(has('losses')){
            ensure(Array.isArray(e.losses)&&e.losses.length<=30);
            const used=new Set();let lost=0;
            for(const v of e.losses){
              only(v,['skill','points']);ensure(catalog.has(v.skill)&&!used.has(v.skill)&&value(v.points,e.outOf)
                &&(e.subject==='总分'||catalog.get(v.skill).subject===e.subject));
              used.add(v.skill);lost+=v.points;
            }
            ensure(lost<=e.outOf-e.score+1e-8,'请核对扣分分配，避免重复计算。');
          }
        }
      }
    }
  }
  return e;
}
const sorted=events=>[...events].sort((a,b)=>a.day.localeCompare(b.day)||Number(a.id.slice(9))-Number(b.id.slice(9)));
export function assessment(events){
  const exams=new Map(),goals=new Map(),courses=new Map();
  let basics=null;
  for(const e of sorted(events)){
    if(e.kind==='basic')basics=e;
    if(e.kind==='course')courses.set(e.subject,e);
    if(!['goal','exam'].includes(e.kind))continue;
    const key=[e.subject,e.series,e.outOf??'等级'].join('/');
    if(e.kind==='goal')goals.set(key,e);
    else{if(!exams.has(key))exams.set(key,[]);exams.get(key).push(e)}
  }
  const results=[];
  for(const key of new Set([...exams.keys(),...goals.keys()])){
    const all=exams.get(key)??[],goal=goals.get(key),latest=all.at(-1),previous=all.at(-2);
    const ref=latest??goal;
    const row={subject:ref.subject,series:ref.series,count:all.length,latest,previous,goal};
    if(!latest)row.status='待实测';
    else if(latest.level)row.status=goal?(latest.level<=goal.minLevel?'达到自定等级目标':'尚未达到自定等级目标'):'仅记录等级';
    else{
      const both=latest.comparable&&(!previous||previous.comparable);
      const result=compareMarks({before:previous?.score??latest.score,after:previous?latest.score:undefined,
        target:goal?.target,outOf:latest.outOf,comparable:both});
      Object.assign(row,result);
      if(previous&&both){
        row.lossChanges=(latest.losses??[]).flatMap(x=>{
          const old=previous.losses?.find(v=>v.skill===x.skill);
          return old?[{skill:x.skill,label:catalog.get(x.skill)?.label,recovered:Number((old.points-x.points).toFixed(4))}]:[];
        });
      }
      if(!previous&&both)row.status='只有一次实测，不报涨幅';
    }
    results.push(row);
  }
  const total=sorted(events.filter(e=>e.kind==='exam'&&e.subject==='总分')).at(-1);
  const overall=basics?.targetTotal===undefined?undefined:
    total?.comparable&&total.outOf===basics.totalScale&&total.day>=basics.day
      ?{day:total.day,series:total.series,score:total.score,target:basics.targetTotal,
        remaining:Math.max(0,Number((basics.targetTotal-total.score).toFixed(4)))}
      :{status:'待核对目标设定后的同口径总分'};
  return {basics,courses:[...courses.values()],results,overall};
}
function taskKey(e){
  if(e.source==='旧库')return '旧库/'+e.id;
  if(e.reference){
    const {book,page,number}=e.reference;
    return '自留/'+book+'/'+page+'/'+number;
  }
  if(typeof e.task==='string'&&/^p[12]:/.test(e.task))return '题干/'+questionStem(lookupTask(e.skill,e.task));
  return e.task;
}
export function analyze(events,today=chinaDay()){
  day(today);
  const groups=new Map(),numbers=new Set(),attempted=new Set();
  for(const e of sorted(events)){
    if(e.kind!=='work'||e.day>today)continue;
    const info=catalog.get(e.skill);
    if(!groups.has(e.skill))groups.set(e.skill,{skill:e.skill,subject:info.subject,label:info.label,independent:0,
      assisted:0,corrections:0,moved:0,retained:0,skipped:0,unverified:0,repeats:0,attempts:0,minutes:0,timed:0,
      help:{},causes:{},seen:new Set(),review:null,successDays:0,trail:[],mistakes:[]});
    const g=groups.get(e.skill);
    const key=taskKey(e),num=e.skill+'/'+e.task;
    const repeated=g.seen.has(key)||e.form==='订正'||(!e.reference&&numbers.has(num));
    if(e.source!=='旧库'&&typeof e.task==='number')numbers.add(num);
    g.seen.add(key);
    if(e.source==='仅自述'||e.source==='旧库'){g.unverified++;continue}
    if(e.result==='跳过'){g.skipped++;continue}
    let result=e.result;
    if(result==='独立完成'&&(e.hints||e.cued))result='提示完成';
    const retry=result==='独立完成'&&repeated&&e.form!=='订正'&&!attempted.has(e.skill+'/'+key);
    if(result==='独立完成'&&repeated)result='自行订正';
    if(retry)g.repeats++;
    attempted.add(e.skill+'/'+key);
    const correct=result==='独立完成';
    const later=!!(correct&&e.form!=='原题'&&g.last?.result==='独立完成'&&e.day>g.last.day);
    const prior=g.last;
    if(correct){
      g.independent++;
      if(e.form==='迁移')g.moved++;
      if(later)g.retained++;
      if(prior?.result!=='独立完成'||e.day!==prior?.day)g.successDays++;
      for(let i=g.mistakes.length-1;i>=0&&!g.mistakes[i].rechecked;i--)g.mistakes[i].rechecked=e.day;
    }else{
      g.successDays=0;
      if(result==='提示完成')g.assisted++;
      if(result==='自行订正')g.corrections++;
    }
    const cause=e.cause??(causes.includes(result)?result:null);
    if(cause)g.causes[cause]=(g.causes[cause]??0)+1;
    if(cause||['提示完成','听懂','待辨'].includes(result))g.mistakes.push({id:e.id,task:e.task,day:e.day,cause,result,reference:e.reference});
    if(e.method){
      const m=g.help[e.method]??={observed:0,independent:0,assisted:0};
      m.observed++;if(correct)m.independent++;if(result==='提示完成')m.assisted++;
    }
    if(e.minutes){g.timed++;g.minutes+=e.minutes}
    g.attempts++;
    const retained=later||!!(correct&&prior?.retained&&prior.day===e.day);
    g.last={id:e.id,day:e.day,result,retained,task:e.task,form:e.form,method:e.method,
      observed:retry?'重做已见题':result};
    g.changeMethod=!!(e.method&&e.method===prior?.method&&cause&&prior.result===cause);
    g.review=dateAfter(e.day,[1,2,4,7][Math.min(g.successDays,3)]);
    g.trail.push({task:key,day:e.day,result,form:repeated?'订正':e.form,minutes:e.minutes,retention:later});
  }
  return [...groups.values()].map(g=>({...g,due:!!g.review&&g.review<=today}));
}
export function report(events,today=chinaDay()){
  const groups=analyze(events,today);
  const weekly=[0,7].map(offset=>{
    const from=dateAfter(today,-offset-6),to=dateAfter(today,-offset);
    const rows=groups.flatMap(g=>g.trail.filter(e=>e.day>=from&&e.day<=to));
    const count=type=>rows.filter(x=>x.result===type).length;
    return {from,to,days:new Set(rows.map(x=>x.day)).size,attempts:rows.length,independent:count('独立完成'),
      assisted:count('提示完成'),retained:rows.filter(e=>e.retention).length,
      timed:rows.filter(e=>e.minutes).length,minutes:rows.reduce((s,x)=>s+(x.minutes??0),0)};
  });
  return {...assessment(events.filter(e=>e.day<=today)),weekly,skills:groups.map(({seen,trail,mistakes,...g})=>({
    ...g,distinct:seen.size,mistakes:mistakes.slice(-5),mistakeCount:mistakes.length,
    pendingReview:mistakes.filter(x=>!x.rechecked).length
  })),notice:'按可核对的表现统计。方法使用频次不代表效果，练习进步不能换算成涨分。'};
}

// No access to prior conversation is needed. Restrict the planning window, not the history of seen tasks.
export function planFrom(events,options={},today=chinaDay()){
  only(options,['focus','urgent','minutes','intent','practice','hasTask','aim','series']);
  const {focus,urgent=[],minutes,intent='学习',practice=false,hasTask=false,aim='独立运用',series}=options;
  ensure((focus===undefined||catalog.has(focus))&&Array.isArray(urgent)&&urgent.every(id=>catalog.has(id))&&
    [practice,hasTask].every(x=>typeof x==='boolean')&&(series===undefined||int(series,1,999))&&
    pick(aim,['理解','保持','独立运用','考试迁移'])&&pick(intent,['学习','暂停','倾诉','只核对','讲解','再练','探索']));
  if(intent==='暂停'||intent==='倾诉'||minutes===0)return {used:0,steps:[],notice:intent==='倾诉'?'先听你说。':'好，先停。'};
  const byId=new Map(analyze(events,today).map(g=>[g.skill,g]));
  const {results,basics}=assessment(events.filter(e=>e.day<=today));
  const losses=new Map(),lastExam=new Map();
  // Pick the latest paper even if it has no attributable losses or was not comparable.
  const exams=sorted(results.filter(s=>s.latest&&s.series===series).map(s=>s.latest));
  for(const exam of exams)lastExam.set(exam.subject,exam);
  for(const exam of sorted(lastExam.values())){
    if(!exam.comparable)continue;
    for(const l of exam.losses??[]){
      if(!(l.points>0))continue;
      const last=byId.get(l.skill)?.last;
      if(last?.result==='独立完成'&&sorted([last,exam])[1]===last)continue;
      losses.set(l.skill,l.points);
    }
  }
  if(hasTask&&!focus)return {used:0,steps:[],notice:'先看手边这道题，确认具体卡点后再调对应的记录。'};
  const pending=[...byId.values()].filter(g=>g.due).sort((a,b)=>a.review.localeCompare(b.review));
  const pool=focus?[focus]:[...new Set([...urgent,...pending.map(x=>x.skill),...losses.keys()])];
  if(pool.length===0)return {used:0,steps:[],notice:'没有到期复习。直接接今天的问题，或休息。'};
  const chosen=pool.slice(0,hasTask||intent!=='学习'?1:30);
  const goals=chosen.map(id=>{
    const g=byId.get(id);
    const refs=new Map();
    const evidence=(g?.trail??[]).slice(-100).map(x=>{
      if(!refs.has(x.task))refs.set(x.task,refs.size+1);
      return {item:refs.get(x.task),form:x.form,result:x.result};
    });
    const last=g?.last;
    const needsNew=!!(g?.due||urgent.includes(id)||losses.has(id))&&last?.result==='独立完成';
    if(last?.retained&&!needsNew&&aim==='保持'&&evidence.length)evidence.at(-1).form='隔次新题';
    const goal={subject:catalog.get(id).subject,intent:needsNew&&intent==='学习'?'再练':intent,aim,
      evidence,urgent:urgent.includes(id),loss:losses.get(id),revisit:!!g?.due};
    return goal;
  });
  const decision=recommend({goals,minutes:minutes??basics?.minutes});
  const step=decision.steps.find(e=>e.id),pendingId=step?.id??decision.unfinished?.[0]?.id??1;
  const id=chosen[pendingId-1],action=decision.actions[pendingId-1],g=byId.get(id),spec=catalog.get(id);
  const eligible=['迁移验证','独立验证'].includes(action.type);
  const output={...decision,skill:id,subject:spec.subject,label:spec.label,queue:chosen,
    deferred:pool.length-chosen.length,action:action.type,reason:action.description,
    handoff:['续学',spec.subject,spec.label,causes.includes(g?.last?.result)?'仍需再试':g?.last?.observed??'待核实',
      eligible?'下次换题先不提示':action.type==='收尾'||action.type==='留待复查'?'下次到期再复查':'先接着上次卡住的一步'].join('｜')};
  if(action.type==='换讲法'&&g?.changeMethod)
    output.methodAdvice='前两次用“'+g.last.method+'”后仍卡在同一步，这次换一种讲法，试完再判断。';
  if(!step&&action.minutes>0)output.micro={skill:id,minutes:Math.min(2,minutes??basics?.minutes??1),action:'只取一个最小步骤，不记整题过关'};
  if(step&&eligible&&!hasTask&&(practice||intent==='再练')){
    const saved=[...(g?.seen??[])].filter(x=>typeof x==='string'&&x.startsWith(id+'-'));
    output.task=fine.has(id)?selectTask({skill:id,seen:saved,transfer:action.type==='迁移验证'}):
      {mode:'按目标选材',subject:spec.subject,goal:spec.label,instruction:'先核对具体卡点，优先学生手上的未做题，再按同一判据另选材料并验解。'};
  }
  return output;
}
export function childView(events,today){
  const groups=analyze(events,today);
  return {asOf:today,reviews:groups.filter(x=>x.review).map(g=>({
    subject:g.subject,label:g.label,day:g.review,
    progress:g.last.retained?'隔日独立完成':causes.includes(g.last.result)?'仍需再试':g.last.observed
  })).sort((a,b)=>a.day.localeCompare(b.day))};
}
