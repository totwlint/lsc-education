// Narrow JSON interface for Codex. Never accept a transcript, an archive location or credentials.
import {readFileSync} from 'node:fs';
import {only,ensure,skillsIndex} from '../profile/model.mjs';
import {plan} from '../plan.mjs';
import {journey} from '../journey.mjs';
import {skills} from '../transfer.mjs';
import {issue,sendLocal} from './bridge.mjs';
import {canonicalSubject} from '../evidence/retrieve.mjs';
import {askPolicy} from '../policy.mjs';

const kinds=['课标','教材','教材讲解','试题讲解','章节','课例','评析','一模','实验','来源','政策','学科','备选练习','公开题卷'];
const load=k=>readFileSync(new URL('../../资料/'+k+'.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).map(l=>JSON.parse(l));
const fold=v=>String(v??'').normalize('NFKC').replace(/[\s·•]/gu,'').toLowerCase();
const has=(row,key)=>fold(row).includes(fold(key));
const term=s=>typeof s==='string'&&/^[\p{Script=Han}A-Za-z0-9·—.、 -]{1,32}$/u.test(s)&&!/\d{8,}|姓名|学生号|身份证|地址|学校班级|联系方式|电话|微信|口令|密钥/.test(s);
export function search(req,read=load){
  only(req,['op','kind','subject','topic','grade','edition','volume','system','year','number','stage','source']);
  const {kind,topic,grade,edition,volume,system,year,number,source}=req;
  ensure(kinds.includes(kind));
  for(const s of [topic,grade,edition,volume,system,source,req.stage,req.subject])if(s!==undefined)ensure(term(s));
  if(year!==undefined)ensure(Number.isInteger(year)&&year>=2000&&year<=2099);
  if(number!==undefined)ensure(Number.isInteger(number)&&number>=1&&number<=200&&year&&req.subject&&['试题讲解','评析','一模','公开题卷'].includes(kind));
  const subject=req.subject&&canonicalSubject(req.subject);
  ensure(subject||source||topic||kind==='政策');
  const catalog=['课例','教材'].includes(kind);
  const stage=req.stage??(catalog?'初中':undefined);
  const notes=[];
  const all=read(kind);
  let result=all.filter(r=>{
    if(subject&&canonicalSubject(r.subject)!==subject)return false;
    if(source&&(r.sid??r.id)!==source)return false;
    if(year!==undefined){
      const period=r.year??r.period;
      if(Array.isArray(period)?!(year>=period[0]&&year<=period[1]):/^\d{4}-\d{4}$/.test(period)?!(year>=+period.slice(0,4)&&year<=+period.slice(-4)):!String(period??'').includes(String(year)))return false;
    }
    if(number!==undefined&&String(r.number)!==String(number)&&!r.numbers?.includes(number))return false;
    if(stage&&stage!=='全部'&&r.stage!==stage)return false;
    if(grade&&r.grade!==grade||volume&&r.volume!==volume||system&&r.system!==system)return false;
    if(edition&&!has(r.edition,edition))return false;
    if(!topic)return true;
    if(kind==='课标')return (r.body??'').split(' ').some(t=>fold(t)===fold(topic));
    return ['topic','label','body','title','prompt','summary','fact','format','loc','id','action'].some(k=>has(r[k],topic));
  });
  if(catalog){
    if(!system)result.sort((a,b)=>Number(a.system==='五四学制')-Number(b.system==='五四学制'));
    if(new Set(result.map(x=>x.system)).size>1||result.some(x=>x.system==='未标明'||x.system==='五四学制'))
      notes.push('核实学制、版次和学生目录。未标明不等同于六三学制，不能默认首条。');
    notes.push('目录仅作版本定位，不含教材正文。');
  }
  if(number!==undefined&&['评析','试题讲解'].includes(kind)){
    const conflict=read('评析').some(r=>r.subject===subject&&String(r.period)===String(year)&&r.verifyNumbers?.includes(number));
    if(conflict)notes.push('这道题的不同评析记述有出入，须核对原卷，不能当成确定题意。');
  }
  if(['试题讲解','评析','一模','公开题卷'].includes(kind))notes.push('区分原卷、公开评析与自编建议，不以往年题型预测本届分值。');
  if(kind==='课标')notes.push('仅定位到 PDF 物理页，不能直接当作原文或得分点。');
  if(!result.length)notes.push('本机未命中，不说明教材或考试没有这项内容。先用手边的题或目录。');
  const sources=new Map(read('来源').map(s=>[s.id,s]));
  const rows=result.slice(0,3).map(r=>({...r,...(r.sid?{source:sources.get(r.sid)}:{}),
    ...(Array.isArray(r.refs)?{references:r.refs.map(k=>sources.get(k)).filter(Boolean)}:{}),
    ...(r.plan?{planSource:sources.get(r.plan)}:{})}));
  return {total:result.length,rows,notes};
}
export async function handle(req){
  switch(req?.op){
    case 'focus':return (await import('./focus.mjs')).focus(req);
    case 'course':return (await import('./course.mjs')).course(req);
    case 'teacher':return (await import('./teacher.mjs')).teacher(req);
    case 'search':return search(req);
    case 'catalog':only(req,['op']);return {choices:skills(3),others:skillsIndex().filter(s=>s.id.includes('.')).map(s=>[s.id,s.label])};
    case 'issue':only(req,['op']);return issue();
    case 'policy':{
      only(req,['op','topic','subject','year']);
      ensure(term(req.topic)&&(!req.subject||term(req.subject))&&Number.isInteger(req.year)&&req.year>=2000&&req.year<=2099);
      return askPolicy(req.year+'年广州中考'+(req.subject??'')+req.topic,{role:'child'});
    }
    case 'plan':
      only(req,['op','minutes','tasks','block']);
      ensure(req.block===undefined||Number.isInteger(req.block)&&req.block>=5&&req.block<=60);
      ensure(Array.isArray(req.tasks));
      for(const t of req.tasks)only(t,['subject','kind','minutes','urgent','whole','done']);
      return plan(req.minutes,req.tasks,{work:req.block});
    case 'learn':{
      only(req,['op','minutes','tracks','aim','intent','hasTask','practice']);
      ensure(Array.isArray(req.tracks)&&req.tracks.length<=12);
      for(const track of req.tracks)only(track,['skill','history','aim','urgent','seen','required','prerequisite']);
      return journey({minutes:req.minutes,tracks:req.tracks.map(t=>({...t,aim:t.aim??req.aim??'独立运用'})),
        practice:req.practice??true,intent:req.intent??'学习',hasTask:req.hasTask??false,handoff:true});
    }
    case 'week':case 'record':case 'next':return sendLocal(req);
    default:throw Error();
  }
}
if(import.meta.main){
  try{
    let raw='';process.stdin.setEncoding('utf8');
    for await(const s of process.stdin){raw+=s;ensure(raw.length<=65536)}
    const result=await handle(JSON.parse(raw.replace(/^\uFEFF/,'')));
    console.log(JSON.stringify(result));
  }catch{console.log(JSON.stringify({ok:false,message:'请求未完成。请核对学科、字段或授权状态，不要假定记录已保存。'}));process.exitCode=2}
}
