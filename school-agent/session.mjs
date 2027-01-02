// Local alternative, pure input/output for a 12-subject session. No files written.
import { createInterface } from 'node:readline';
import { randomInt } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createQuestion, checkSpokenAnswer, getHint, questionStem, explainQuestion } from './practice.mjs';

const deck=readFileSync(new URL('./rounds.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).map(row=>{
  const {subject,toolTopic}=JSON.parse(row);return {subject,toolTopic};
});
const aliases = new Map(Object.entries({
  '道法':'道德与法治','政治':'道德与法治','体育':'体育与健康','生物':'生物学','信息':'信息科技','美术':'艺术'
}));
const labels = {independent:'独立答对',guided:'反馈或提示后答对',retry:'尝试后待验证',skipped:'跳过'};
const controls = '可以直接填数值或说“我选C”。也可以说“提示”“讲一下”“换科”“再来一道”“简单点”“挑战”“暂停”“继续”“进度”“结束”或学科名。';
const pausedMessage = '已暂停，先休息一下。准备好再说“继续”，也可以说“结束”。';
function startTopic(entry,seed,difficulty=1) {
  return createQuestion({grade:9,subject:entry.subject,topic:entry.toolTopic,seed,difficulty});
}

export function newSession({seed=randomInt(1,1000000),difficulty=1,seenStems=[],focused=false}={}) {
  let pausedStage=null;
  let rotation=!focused;
  const between='这道先到这里。想继续可以说“再来一道”，也可以换科或停。';
  let explained=false;
  const seen=new Set(seenStems);
  const exhausted='这个难度暂时没有找到新题。可以换科、换难度，或今天先到这里。';
  function fresh(q,level=q.difficulty) {
    for(let i=1;i<=32;i++){
      const candidate=createQuestion({...q,seed:(q.seed+i)%2147483648,difficulty:level});
      if(!seen.has(questionStem(candidate)))return candidate;
    }
    return null;
  }
  const state = {
    seed, difficulty, events:[], shown:new Set(), last:null, current:null, pending:null,
    hints:0, errors:0, stage:'start', lastBreak:0
  };
  function ask(q) {
    seen.add(questionStem(q));
    state.shown.add(q.subject);
    state.current=q;
    state.hints=0;
    state.errors=0;
    explained=false;
    state.stage='answer';
    return '【'+q.subject+' · '+q.name+'】\n'+q.prompt;
  }
  function pick(entry) {
    const first=startTopic(entry,(state.seed+state.events.length)%2147483648,state.difficulty);
    const next=seen.has(questionStem(first))?fresh(first):first;
    if(!next){state.stage='between';state.shown.add(entry.subject);return exhausted}
    return ask(next);
  }
  function remember(result) {
    const q=state.current;
    if(!q)return;
    state.events.push({id:q.id,subject:q.subject,topic:q.memoryTopic,result,hints:state.hints,errors:state.errors});
    state.last=q;
    state.current=null;
    state.stage='between';
  }
  function skip() {
    remember(state.errors||state.hints?'retry':'skipped');
  }
  function summary() {
    const rows=[];
    if(state.current){
      const status=state.stage==='paused'?'已暂停':'进行中';
      const attempts=state.errors?'已尝试 '+state.errors+' 次，尚未答对':'尚未提交答案';
      const help=explained?'，已看讲解':state.hints?'，已用 '+state.hints+' 次提示':'';
      rows.push(state.current.subject+'这题'+status+'，'+attempts+help+'。');
      if(state.pending)rows.push(state.pending.subject+'的题还留着。');
    }
    if (!rows.length&&!state.events.length) return '还没有作答。下次可以直接说想练的科目。';
    for(const [k,v] of Object.entries(labels)){
      const items=state.events.filter(e=>e.result===k);
      if(items.length)rows.push(v+' '+items.length+' 题（'+[...new Set(items.map(i=>i.subject))].join('、')+'）');
    }
    const latest=new Map();
    for(const e of state.events)if(e.result!=='skipped')latest.set(e.topic,e);
    const open=state.events.findLast(e=>latest.get(e.topic)===e&&(e.result==='retry'||e.result==='guided'));
    if(open&&state.stage==='end')rows.push('下次可用一道新的'+open.subject+'题，先不看提示试试。');
    return rows.join('\n');
  }
  function close(quiet=false) {
    if (state.current && (state.errors||state.hints)) skip();
    state.stage='end';
    state.current=null;
    state.pending=null;
    pausedStage=null;
    return quiet?'好，今天就到这里。':'今天到这里。\n'+summary();
  }
  function advance() {
    if(state.pending) {
      const old=state.pending;
      state.pending=null;
      return ask(old);
    }
    const next=deck.find(d=>!state.shown.has(d.subject));
    if(!next) return close();
    if(state.shown.size && state.shown.size%4===0 && state.lastBreak!==state.shown.size) {
      state.lastBreak=state.shown.size;
      state.stage='break';
      return '已经看过 '+state.shown.size+' 科了。要继续下一组，还是结束？';
    }
    return pick(next);
  }
  function respond(input='') {
    const s=String(input).trim().replace(/[。！？!?]+$/,'').trim();
    if(state.stage==='end')return '本轮已经结束。';
    const command=s.replace(/\s/g,'').replace(/^(?:请|麻烦)(?:你)?/,'').replace(/(?:吧|呗|好吗|可以吗|行吗)$/,'');
    const rest=command.replace(/^我?(?:有点|好|太|很)?累了?[，,]/,'');
    if(/^(停|停下|现在停|不要总结|不总结|别(?:再)?(?:出|给)题了|(?:今天)?(?:就|先)?到这(?:里|儿)?|(?:今天)?我?不想练了|不练了|我?先?不做了|我?先走了|下次再说)$/.test(rest))return close(true);
    if(/^(?:我想|我要)?(?:结束|退出|q)$/i.test(command))return close();
    if(/^(帮助|怎么用|help)$/.test(command))return controls;
    if(/^(进度|小结|看看进度|我的进度|我做了几题|我做到哪了)$/.test(command))return summary();
    // A pause never records an attempt. Ignore answers and task changes until
    // an explicit resume so an accidental reply cannot advance the exercise.
    if(focused&&/^(全科|全科体验|开始全科体验)$/.test(command)&&state.stage!=='paused'){
      rotation=true;
      return state.current?state.current.prompt:advance();
    }
    if(state.stage==='paused') {
      if(!/^(?:我(?:好了|回来了)[，,]?)?(?:继续|恢复|继续练习|接着来|接着做|继续刚才的题|回到刚才|继续做题)$/.test(command))return pausedMessage;
      state.stage=pausedStage;
      pausedStage=null;
      return state.current ? '继续刚才的题。\n'+state.current.prompt : rotation?advance():between;
    }
    if(/^(?:我(?:想|要)?)?(?:先)?(?:(?:暂停|休息|歇|缓)(?:一下|一?会儿?)?|停一下|等我?一下|(?:有点|好|太|很)?累了?)$/.test(rest)){
      pausedStage=state.stage;
      state.stage='paused';
      return pausedMessage;
    }
    if(focused&&command==='收起这题'&&state.current){
      skip();state.pending=null;rotation=false;
      return '已收起，想练哪一科？';
    }
    const subject=command.replace(/^(?:可以|能|我想|我要)?(?:换到|换成|换|练习|练|学|来一?道)/,'').replace(/吗$/,'');
    const requested=deck.find(d=>d.subject===(aliases.get(subject)||subject));
    if(requested) {
      if(focused)rotation=false;
      if(state.current?.subject===requested.subject)return state.current.prompt;
      if(requested.subject!==state.pending?.subject&&state.shown.has(requested.subject)){
        const q=startTopic(requested,(state.seed+state.events.length+Number(!!state.current))%2147483648,state.difficulty);
        const next=seen.has(questionStem(q))?fresh(q):q;
        if(!next)return exhausted;
        skip();
        return ask(next);
      }
      skip();
      if (requested.subject===state.pending?.subject) return advance();
      return pick(requested);
    }
    if(/^(换科|换一科|换个科目|下一科|先?跳过(?:这题)?|跳)$/.test(command)) {
      skip();
      return advance();
    }
    if(/^(再来|再来一道|上题再来一道)$/.test(command) && state.last && (!state.current||!state.errors&&!state.hints)
       && state.current?.subject!==state.last.subject && !state.pending) {
      const next=fresh(state.last);
      if(!next)return exhausted;
      state.pending=state.current;
      return ask(next);
    }
    if(/^(再来|再来一道|换题|(?:给我)?换一?[道个]题?|简单点|简单一点|难一点|挑战)$/.test(command) && (state.current||state.last)) {
      const diff=command.startsWith('简单')?-1:/难|挑战/.test(command)?1:0;
      const from=state.current||state.last;
      const level=Math.min(3,Math.max(1,from.difficulty+diff));
      const next=fresh(from,level);
      if(!next)return exhausted;
      skip();
      return ask(next);
    }
    // Never turn a correction to an earlier question into an attempt at the
    // newly displayed one. A previous result remains historical evidence.
    const earlier=/^(?:上题|上一题|刚才那题)[，,：:]?\s*(.*)$/.exec(s);
    if(earlier){
      if(!state.last)return '还没有上一题。';
      const check=checkSpokenAnswer(state.last,earlier[1]);
      return '上一题（'+state.last.subject+'）'+check.feedback+' 当前进度和原记录保持不变。';
    }
    if(state.stage==='start'||state.stage==='break'||state.stage==='between') {
      if(!rotation){
        if(state.last&&/^(继续|下一题|好|来)$/.test(command))return respond('再来一道');
        return state.last?between:'想练哪一科？可以直接说学科名。';
      }
      if (!s||/^(开始|全科|继续|下一组|继续下一组|好|好的|来|下一题)$/.test(command))return advance();
      return '说“继续”或想练的学科名。';
    }
    if(/^(?:不知道怎么下手[，,]?)?(?:能不能|能|可以)?(?:给我)?(?:直接)?(?:讲解|讲一下|讲讲(?:这题)?|讲|这题怎么做|怎么做|咋做|然后呢|怎么弄|我?还是没懂|还是不会|看答案)吗?$/.test(command)){
      state.hints=state.current.maxHints;
      explained=true;
      return explainQuestion(state.current);
    }
    if(/^(?:能不能|能|可以)?(?:我?(?:不会做?|没懂|没听懂|没思路|不知道)|(?:再|给我?|再给我?)?[个点]?提示(?:一下)?|提醒一下|教我第一步|透露一点)吗?$/.test(command)) {
      if(state.hints>=state.current.maxHints)return explained?'这题已经讲过了。可以再试一次，或说“讲一下”回看。':'这题的提示已用完。想看这一步可以说“讲一下”。';
      return getHint(state.current,++state.hints);
    }
    if(!s||/^(重复|再看一次|重看题目|再看一遍)$/.test(command))return state.current.prompt;
    if(state.last&&!state.errors&&!state.hints&&/^(?:我(?:想|要)?)?(?:把答案|答案)?(?:改答案|改成|改为|改选|更正)/.test(command)){
      return '要改上一题还是当前题？请说“上一题改成…”或“这题改成…”。';
    }
    if(/^(?:我(?:想|要)?)?(?:改答案|重新答|重新选)$/.test(command))return '直接说你改后的答案就行。';
    const answer=checkSpokenAnswer(state.current,s);
    if(answer.status==='invalid')return answer.feedback;
    if(answer.status==='incorrect') {
      state.errors++;
      return answer.feedback+(state.errors>=2?' 也可以说“提示”或“换科”。':'');
    }
    remember(state.hints||state.errors?'guided':'independent');
    return answer.feedback+'\n'+(rotation||state.pending?advance():between);
  }
  return {
    start:()=> state.stage==='paused'?pausedMessage:state.stage==='end'?'本轮已经结束。':
      '初三十二科小练习。这里按数值和选项核对，退出后不保留。\n'+controls+'\n'+
      (state.stage==='start'?respond('开始'):state.current?.prompt??''),
    respond,
    inspect:()=>structuredClone(state)
  };
}

if(import.meta.main) {
  const session=newSession(process.argv.includes('--demo')?{seed:1}:{});
  const lines=createInterface({input:process.stdin,crlfDelay:Infinity});
  console.log(session.start());
  for await(const line of lines) {
    console.log(session.respond(line));
    if(session.inspect().stage==='end')break;
  }
  if(session.inspect().stage!=='end')console.log(session.respond('结束'));
  lines.close();
}
