// Single, opt-in, parent-unlocked exercise. No access to raw answers after a turn.
import {createInterface} from 'node:readline';
import {newSession} from '../session.mjs';
import {listTopics,questionStem} from '../practice.mjs';
import {chinaDay,day,ensure,lookupTask} from './model.mjs';
import {guardian} from './store.mjs';

export function linkedPractice(archive,{today=chinaDay(),seed}={}){
  day(today);
  const rows=archive.history();
  const stem=e=>typeof e.task==='string'&&/^p[12]:/.test(e.task);
  const seenStems=rows.filter(stem).map(e=>questionStem(lookupTask(e.skill,e.task)));
  const session=newSession({seed,seenStems,focused:true});
  const prefix=today.replaceAll('-','')+'-';
  const used=new Set(rows.map(e=>e.id));
  let next=0,saved=0,failed=false;
  const plan=archive.plan({});
  const compatible=plan.subject&&listTopics({grade:9}).some(t=>t.subject===plan.subject&&t.memoryTopic===plan.skill&&
    ['quadratic','reading','ohm','en-passive','timeline','atoms','participation','fairness','scale','ecology','algorithm','composition'].includes(t.id));
  const intro='本轮已获授权，本机将记录题号、提示和结果。只输入答案或指令，随时可以说“停”。\n'+
    (compatible?'有到期的'+plan.subject+'练习，说“继续”可试一道新题，也可以直接说其他学科。':'想练哪一科？直接说学科名。');
  const status={independent:'独立完成',guided:'提示完成',retry:'待辨',skipped:'跳过'};
  function respond(line){
    ensure(!failed,'档案状态已变化，请停止写入。');
    const prior=session.inspect();
    const cmd=prior.stage==='start'&&compatible&&String(line).trim()==='继续'?plan.subject:line;
    const reply=session.respond(cmd),state=session.inspect();
    const closed=state.events.slice(saved);
    if(state.stage==='end'&&prior.current&&!closed.length)closed.push({id:prior.current.id,topic:prior.current.memoryTopic,result:'skipped',hints:0,errors:0});
    const batch=closed.map(e=>{
      let id;
      do{id=prefix+String(++next).padStart(3,'0')}while(used.has(id));
      return {kind:'work',id,day:today,task:e.id,skill:e.topic,form:'新题',hints:e.hints,
        result:status[e.result],cued:e.errors>0,source:'本机判题'};
    });
    if(batch.length){
      try{archive.commit(batch);saved+=batch.length}
      catch{failed=true;throw new RangeError('本次写入未确认，请停止使用此窗口并由家长核对。')}
    }
    return {reply,ended:state.stage==='end'};
  }
  return {intro,respond,resumeSubject:compatible?plan.subject:null,current:()=>session.inspect().current,stage:()=>session.inspect().stage};
}
export async function runPractice(access){
  const today=chinaDay(),a=guardian({...access,today});
  try{
    const s=linkedPractice(a,{today});
    console.log(s.intro);
    const lines=createInterface({input:process.stdin,crlfDelay:Infinity});
    try{
      for await(const line of lines){
        ensure(today===chinaDay(),'日期已变化，请重新开始本轮。');
        const {reply,ended}=s.respond(line);
        console.log(reply);if(ended)break;
      }
    }finally{lines.close()}
  }finally{a.close()}
}
