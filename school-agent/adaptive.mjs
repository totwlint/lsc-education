// One call per turn. Only anonymous categories, no transcript or persistent state.
import { plan } from './plan.mjs';
import { createQuestion,questionStem } from './practice.mjs';

function requireValid(ok) {
  if (!ok) throw new RangeError('请核对匿名目标、证据类别和时间。');
}
function fields(record, allowed) {
  requireValid(record && typeof record==='object' && !Array.isArray(record)
    && Object.keys(record).every(k=>allowed.includes(k)));
}
const integer=(n,min,max)=>Number.isSafeInteger(n)&&n>=min&&n<=max;
const mark=n=>Number.isFinite(n)&&n>=0&&n<=2000;

// Use raw marks only where scale, task demand and scoring basis are comparable.
export function compareMarks(record) {
  fields(record,['before','after','outOf','target','comparable']);
  const {before,after,outOf,target,comparable}=record;
  if(comparable!==true) return {status:'口径待核，暂不计算差值'};
  requireValid(mark(outOf)&&outOf>0&&mark(before)&&before<=outOf&&
    [after,target].every(x=>x===undefined||mark(x)&&x<=outOf));
  const diff=(a,b)=>Number((a-b).toFixed(4));
  return {
    status:after===undefined?'尚待复测':'可比实测差值，不能据此归因或推算录取',
    ...(after!==undefined?{change:diff(after,before)}:{}),
    ...(target!==undefined?{remaining:Math.max(0,diff(target,after??before))}:{})
  };
}

const remedies=new Map([
  ['前提','退回缺的一个前置关系，弄清后回原题。'],
  ['概念','用一对容易混淆的例子分清条件。'],
  ['审题','只圈出遗漏的限定，先说它改变了哪一步。'],
  ['建模','标出图中对象和数量关系，先不计算。'],
  ['运算','保留原思路，用估算或代回核对出错的一步。'],
  ['依据','保留正确结论，只补一处题目要求的依据。'],
  ['时间','对照实际用时找出停顿处，先比较两种可行做法。']
]);
const outcomes=['待辨','跳过','听懂','提示完成','自行订正','独立完成',...remedies.keys()];
const forms=['原题','订正','新题','迁移','隔次新题'];
const aims=['理解','独立运用','考试迁移','保持'];
const intents=['学习','只核对','讲解','再练','暂停','倾诉','探索'];
const action=(type,description,minutes=0,kind='复习')=>({type,description,minutes,kind});
const fresh=()=>action('独立验证','找一道未做过、判据相同的题，撤去提示，只检验这个动作。',4,'练习');
const transfer=()=>action('迁移验证','换情境或问法，保持目标考试的推理和作答要求，按同一依据核对。',6,'练习');
const stop=()=>action('收尾','本次已有独立表现，停止同类加练。正式分数变化另看可比测验。');

function decide({intent='学习',aim='独立运用',evidence=[],revisit=false}) {
  requireValid(intents.includes(intent)&&aims.includes(aim)&&Array.isArray(evidence)&&evidence.length<=100);
  for(const e of evidence){
    fields(e,['item','form','result']);
    requireValid(integer(e.item,1,10000)&&forms.includes(e.form)&&outcomes.includes(e.result));
  }
  const last=evidence.at(-1);
  if(intent==='暂停'||last?.result==='跳过'&&intent==='学习')return action('暂停','保留位置，不追加任务，不计错。');
  if(intent==='倾诉')return action('倾听','先听孩子说，不测验。');
  if(intent==='只核对')return action('核对','按实际作答要求核对，只反馈可确认的地方。',1,'订正');
  if(intent==='讲解')return action('讲解','沿用已学方法示范卡住的一步，先不加题。',3);
  if(intent==='探索')return action('探索','顺着孩子的问题试一个例子，保留自己的猜想。',3);
  if(intent==='再练')return aim==='考试迁移'?transfer():fresh();
  if(!last||last.result==='待辨')return action('辨因','看一处原答或追问一句能区分原因的问题，暂不安排刷题。',2);
  const prior=evidence.slice(0,-1);
  if(remedies.has(last.result)){
    const previous=prior.filter(e=>e.result!=='跳过').at(-1);
    if(previous?.result===last.result)
      return action('换讲法','同一处仍卡住，换一种表示并检查一个前提，再回到原题。',4,'订正');
    return action(last.result,remedies.get(last.result),last.result==='依据'?2:3,'订正');
  }
  if(last.result==='听懂')return action('复述','先让孩子用自己的话说出关键关系，听懂还没有独立作答证据。',1);
  if(last.result!=='独立完成'||last.form==='订正'||prior.some(e=>e.item===last.item)){
    if(aim==='理解')return action('回顾','确认这次理解到哪一步，保留是否能独立运用的未知状态。');
    return fresh();
  }
  if(aim==='理解')return stop();
  if(aim==='考试迁移'&&last.form!=='迁移')return transfer();
  if(aim==='保持'&&last.form!=='隔次新题')
    return revisit?fresh():action('留待复查','今天先停。下次有机会再用未见过的题验证。');
  return stop();
}

function assess(goal,index) {
  fields(goal,['subject','aim','intent','evidence','urgent','required','prerequisite','minutes','loss','revisit']);
  const {subject,urgent=false,required=false,prerequisite=false,revisit=false,loss}=goal;
  requireValid([urgent,required,prerequisite,revisit].every(x=>typeof x==='boolean'));
  requireValid(loss===undefined||mark(loss));
  const next=decide(goal);
  if(goal.minutes!==undefined){
    requireValid(integer(goal.minutes,1,20));
    if(next.minutes)next.minutes=goal.minutes;
  }
  const failed=new Set((goal.evidence??[]).filter(e=>remedies.has(e.result)&&e.form!=='订正').map(e=>e.item));
  const repeated=failed.size>=2;
  const reasons=[urgent&&'临近截止',required&&'已核实的必要条件',prerequisite&&'影响后续解题',
    repeated&&'多道题有失误证据',loss>0&&'有同口径扣分依据'].filter(Boolean);
  return {id:index+1,subject,urgent,required,prerequisite,repeated,loss,
    reasons:reasons.length?reasons:['按孩子的目标顺序'],...next};
}

// Estimates cover only the next step, not a promise about time to mastery.
// Loss is a historical observation for the same assessment(s), never an expected gain.
export function recommend(input={}) {
  fields(input,['minutes','goals','paused']);
  const {minutes,goals=[],paused=false}=input;
  requireValid(Array.isArray(goals)&&goals.length<=30&&typeof paused==='boolean');
  requireValid(minutes===undefined||integer(minutes,0,360));
  if(paused||minutes===0)return {steps:[],used:0,actions:[],notice:'先停下，不追加练习。'};
  if(!goals.length)return {steps:[],used:0,actions:[],notice:'从今天最想解决的一个问题开始。'};
  const actions=goals.map(assess);
  // The planner validates all subject names, including deferred and finished goals.
  plan(1,actions.map(a=>({subject:a.subject,kind:a.kind,minutes:1,done:true})));
  const pending=actions.filter(a=>a.minutes);
  const comparable=pending.every(a=>a.loss!==undefined);
  const tieBreak=a=>comparable?a.loss/a.minutes:0;
  pending.sort((a,b)=>b.urgent-a.urgent||b.required-a.required||b.prerequisite-a.prerequisite||
    b.repeated-a.repeated||tieBreak(b)-tieBreak(a)||a.id-b.id);
  if(!pending.length)return {actions,steps:[],used:0,notice:'无需安排额外练习。'};
  const tasks=pending.map(({subject,kind,minutes,urgent})=>({subject,kind,minutes,urgent,whole:true}));
  const budget=minutes??tasks[0].minutes;
  // Preserve the urgent goal when only a less urgent step would fit. A micro step never
  // counts as completion of a full exercise. Keep the original duration in unfinished.
  if(tasks[0].urgent&&tasks[0].minutes>budget&&!tasks.some(t=>t.urgent&&t.minutes<=budget)){
    return {minutes:budget,used:0,unused:budget,steps:[],actions,
      unfinished:tasks.map((t,i)=>({...t,id:pending[i].id})),
      micro:{id:pending[0].id,minutes:Math.min(2,budget),instruction:'先处理临近截止任务的一个小步骤，不能拆时先确认期限。'},
      notice:'整项放不下。先看临近截止的一步，不计整题完成。'};
  }
  const result=plan(budget,tasks);
  const link=s=>s.id?{...s,id:pending[s.id-1].id}:s;
  return {...result,actions,steps:result.steps.map(link),unfinished:result.unfinished.map(link),
    notice:result.notice||(!result.steps.length?'时间不足，缩小目标或下次继续。':'每次回答后用余下时间重排。')};
}

// The host must first verify that the chosen generator tests this exact skill.
export function practiceFor(result,{grade,topic,difficulty,seed=1,seen=[]}={}) {
  const current=result.actions.find(a=>a.id===result.steps[0]?.id);
  if(!current||!['独立验证','迁移验证'].includes(current.type))return null;
  const draft={mode:'按目标选材',subject:current.subject,instruction:current.description,
    review:'先选合适的未做题，否则按原题关键条件命制并独立验解。不要冒充真题。'};
  if(current.type==='迁移验证'||!topic||!grade||!difficulty)return draft;
  requireValid(Array.isArray(seen)&&seen.length<=100&&[seed,...seen].every(s=>integer(s,0,2147483647)));
  const create=s=>createQuestion({grade,topic,difficulty,seed:s,subject:current.subject});
  const used=new Set(seen.map(s=>questionStem(create(s))));
  for(let i=0;i<=20;i++){
    const question=create((seed+i)%2147483648);
    if(!used.has(questionStem(question)))return {mode:'同一技能练习',question};
  }
  return draft;
}

if(import.meta.main){
  let raw='';
  try{
    process.stdin.setEncoding('utf8');
    for await(const chunk of process.stdin){raw+=chunk;requireValid(raw.length<=32768);}
    console.log(JSON.stringify(recommend(JSON.parse(raw))));
  }catch{
    console.log(JSON.stringify({error:'请核对匿名输入字段，勿传个人资料。'}));
    process.exitCode=2;
  }
}
