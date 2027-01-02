// Same read-only query in the development library and in either unpacked project.
import {readFileSync,existsSync} from 'node:fs';
import {canonicalSubject} from '../evidence/retrieve.mjs';
import {ensure,only} from '../profile/model.mjs';
const published=new URL('../../资料/',import.meta.url);
const base=existsSync(new URL('学习主题.jsonl',published))?published:new URL('../evidence/local/v4/',import.meta.url);
const cache=new Map();
function rows(name){
  if(!cache.has(name))cache.set(name,readFileSync(new URL(name+'.jsonl',base),'utf8').trim().split(/\r?\n/).map(JSON.parse));
  return cache.get(name);
}
const fold=s=>s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g,'');
const modes=['目录','诊断','提示','降阶','迁移','书目','试卷索引','跨区选题'];
const branches=['美术','音乐','舞蹈','影视','戏剧'];
const valid=s=>typeof s==='string'&&/^[\p{L}0-9· .-]{1,40}$/u.test(s)&&s.trim()&&!/\d{8}|姓名|电话|学校班级|口令|证件/.test(s);
const alias=new Map([['综合实践','综合实践活动'],['劳动教育','劳动'],['信息技术','信息科技'],['地方','地方课程'],['校本','校本课程']]);
const library=()=>rows('分层练习');
const rank=(r,t)=>{
  if(!t)return 1;
  const a=fold(r.topic);
  if(a===t)return 5;
  const tags=(r.tags??[]).map(fold);
  if(tags.includes(t))return 4;
  if(a.includes(t))return 3;
  return tags.some(x=>x.includes(t))?2:0;
};
export function course(req){
  only(req,['op','mode','subject','grade','topic','id','seen','isbn','page','review','region','year','category']);
  const {grade,mode='目录',id,seen=[],isbn,page=1,review=false}=req;
  ensure(modes.includes(mode)&&[7,8,9].includes(grade)&&valid(req.subject));
  ensure(typeof review==='boolean'&&Number.isInteger(page)&&page>=1&&page<=2000);
  ensure(req.topic===undefined||valid(req.topic));
  ensure(id===undefined||typeof id==='string'&&/^[a-z0-9-]{2,35}$/.test(id));
  ensure(isbn===undefined||mode==='书目'&&typeof isbn==='string'&&/^97[89]\d{10}$/.test(isbn));
  ensure(Array.isArray(seen)&&seen.length<=100&&seen.every(x=>typeof x==='string'&&library().some(v=>v.id===x)));
  const s=alias.get(req.subject)??canonicalSubject(req.subject);
  const branch=branches.includes(req.subject)?req.subject:'';
  const topic=fold(req.topic??'');
  const scope=r=>r.subject===s&&(r.grade===grade||(review&&r.grade<grade));
  const notes=['起练年级为教学建议。对照在用教材和学校进度，课标页码及目录仅供核对。'];
  if(review)notes.push('允许回顾低年级内容。');
  if(['日语','俄语','科学','校本课程','地方课程'].includes(s))notes.push('按实际开课使用，地方与校本示例仅为活动建议。');
  if(['艺术','体育与健康','劳动','综合实践活动'].includes(s))notes.push('纸面表现不能替代实践评价。');
  const paginate=list=>({total:list.length,page,rows:list.slice((page-1)*6,page*6),notes});
  if(mode==='试卷索引'||mode==='跨区选题'){
    const {region='',year,category}=req;
    ensure(!seen.length&&!review&&!isbn&&(!region||valid(region))&&
      (year===undefined||(Number.isInteger(year)&&year>=2000&&year<=2099)));
    const loc=region.replace(/[省市]$/,'');
    if(mode==='试卷索引'){
      ensure(!topic&&(!category||['中考','七年级','八年级','九年级'].includes(category)));
      const target=category??['七年级','八年级','九年级'][grade-7];
      const weight=r=>r.city==='广州'?0:r.province==='广东'?1:2;
      notes.push('仅为第三方文件名的分组，来源行号对应本机快照。可能含答案、回忆版、重复版本或错标，不能当作已取得的原卷。');
      return paginate(rows(mode).filter(r=>r.subject===s&&r.category===target&&(!id||r.id===id)&&
        (!loc||r.province===loc||r.city===loc)&&(!year||r.period.split('-').includes(String(year))))
        .sort((a,b)=>weight(a)-weight(b)||b.period.localeCompare(a.period)));
    }
    ensure(!category);
    notes.push('跨区评析只供选题。对照学生实际进度、方法和先修知识，不能沿用外地考试分值或进度。');
    return paginate(rows(mode).filter(r=>r.subject===s&&(!branch||[r.topic,r.title,r.summary].some(x=>x.includes(branch)))&&(!id||r.id===id)&&(!year||r.year===year)&&
      (!loc||r.region.replace(/[省市]$/,'')===loc)&&(!topic||[r.topic,r.summary,r.action].some(x=>fold(x).includes(topic))))
      .sort((a,b)=>b.year-a.year));
  }
  ensure(req.region===undefined&&req.year===undefined&&req.category===undefined);
  if(mode==='书目'){
    ensure(!id&&!seen.length);
    notes.push('仅核对出版社所列书目。历史目录不能直接确定学生使用的版本。');
    return paginate(rows('出版书目').filter(r=>scope(r)&&(!branch||r.title.includes(branch))&&(!isbn||isbn===r.isbn)&&(!topic||r.topics.some(v=>fold(v).includes(topic)))));
  }
  const order=(a,b)=>rank(b,topic)-rank(a,topic)||b.grade-a.grade||a.id.localeCompare(b.id);
  const match=r=>scope(r)&&(!id||r.id===id)&&rank(r,topic)&&(!branch||rank(r,branch));
  if(mode==='目录'){
    ensure(!seen.length);
    return paginate(rows('学习主题').filter(match).sort(order));
  }
  ensure(page===1&&(mode==='诊断'||id));
  const found=library().filter(r=>match(r)&&!seen.includes(r.id)).sort(order);
  if(!found.length){
    const clues=rows('学习主题').filter(r=>scope(r)&&topic&&rank(r,topic)&&(!branch||rank(r,branch))).sort(order).slice(0,2);
    return {total:0,clues,notes:[...notes,'没有符合条件的未用题组。优先用原作业或依线索现场编题，独立验解并注明自编。不要替换为无关知识点。']};
  }
  const r=found[0],key=({诊断:'prompt',提示:'hint',降阶:'retry',迁移:'transfer'})[mode];
  const result={id:r.id,subject:s,grade:r.grade,topic:r.topic,mode,basis:r.basis,content:r[key]};
  return {total:found.length,result,notes:[...notes,'自编练习，出处仅为选题依据。先听作答，不提前展示下一题。']};
}
if(import.meta.main){
  try{
    let raw='';process.stdin.setEncoding('utf8');
    for await(const x of process.stdin){raw+=x;ensure(raw.length<=4096)}
    console.log(JSON.stringify(course(JSON.parse(raw.replace(/^\uFEFF/,'')))));
  }catch{console.log(JSON.stringify({ok:false,message:'未能查询，请检查本机索引和匿名条件。'}));process.exitCode=2}
}
