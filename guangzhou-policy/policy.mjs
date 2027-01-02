// Offline evidence lookup and deterministic examples for the research snapshot only.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
process.chdir(path.dirname(fileURLToPath(import.meta.url)));
const rows=n=>fs.readFileSync(n+'.jsonl','utf8').trim().split(/\r?\n/).map(JSON.parse);
const index=rows('index'),rules=rows('rules'),events=rows('events');
const byId=new Map(index.map(r=>[r.id,r]));
const rmap=new Map(rules.map(r=>[r.id,r]));
const linked=r=>r.refs.map(id=>({id,url:byId.get(id).source,hash:byId.get(id).sha256}));
const command=process.argv[2]||'verify',args=process.argv.slice(3);
const print=x=>console.log(JSON.stringify(x,null,2));
const ids=new Set(index.map(v=>v.id));
const counts=Object.fromEntries([...new Set(index.map(x=>x.state))].map(k=>[k,index.filter(x=>x.state===k).length]));
function choose(c){
 const {action,area,period,day,channel,school}=c;
 if(action==='transfer'){
   if(!area||!period)return 'ASK';
   const e=events.find(e=>e.area===area&&e.period===period&&['R22','R23'].includes(e.rule));
   if(!e)return 'NO_LOCAL_WINDOW';
   if(!day||!/^\d{4}-\d\d-\d\d$/.test(day))return 'ASK';
   return day<e.start?'UPCOMING':day>e.end?'PAST':'RANGE_ONLY';
 }
 if(action==='threshold'){
   if(![2027,2028,2029].includes(period))return 'OTHER_COHORT';
   if(!channel)return 'ASK';
   if(!['自主招生','名额分配'].includes(channel))return 'NOT_APPLICABLE';
   return school==='示范性'?'C':school==='非示范性'?'D':'ASK';
 }
 if(action==='plan'&&area==='番禺区'&&period===2026)return c.field==='学位表'?'P07B_01':c.field==='志愿时间'?'P07A':'ASK';
 if(action==='lookup'&&byId.has(c.id)){
   const doc=byId.get(c.id);
   if(!doc.sha256||doc.use.startsWith('历史')||doc.use.startsWith('被'))return 'BLOCK';
   if(doc.period==='2026'&&period!==2026)return 'OTHER_COHORT';
   return 'REVIEW';
 }
 return 'NO_RULE';
}
if(command==='verify'){
 assert.equal(ids.size,index.length);
 assert.equal(new Set(index.map(r=>r.url)).size,index.length);
 assert.equal(rmap.size,rules.length);
 assert.equal(new Set(events.map(v=>v.id)).size,events.length);
 for(const x of index){
   assert.match(x.source,/^https:\/\/[a-z0-9.-]+\.gov\.cn\//);
   if(x.parent)assert(ids.has(x.parent));
   if(!x.sha256){assert.equal(x.use,'失链禁用');continue}
   const b=fs.readFileSync(x.artifact);
   assert.equal(createHash('sha256').update(b).digest('hex'),x.sha256,x.id);
   assert.equal(byId.get(x.canonical).sha256,x.sha256);
   if(x.text)assert(fs.existsSync(x.text));
 }
 for(const r of rules){assert(r.location&&r.fact&&r.limit);for(const x of linked(r))assert(x.hash,r.id)}
 for(const e of events){
   assert(rmap.get(e.rule).refs.includes(e.source),e.id);
   if(e.start&&e.end)assert(e.start<=e.end);
   for(const d of [e.start,e.end].filter(Boolean))assert.equal(new Date(d+'T00:00:00Z').toISOString().slice(0,10),d);
 }
 const assertions=rows('tests');
 for(const c of assertions)assert.equal(choose(c.input),c.expected,c.name);
 const anchors={G01:'具体条件由各区教育行政部门制定',T09:'2026年12月10日至12月25日',T10:'2027年1月11日—22日',Z01:'满分为810分',Z06:'非示范性普通高中投档考生',Z05:'2027年4月30日',P07B:'以本次调整通知为准',P04A:'2028年12月31日',G08_01:'1月23日起寒假',Z10:'统一考试50分',H04_01:'2027年1月7日至9日',A03:'小学阶段禁止学生独自使用开放式内容生成功能'};
 for(const [id,str] of Object.entries(anchors))assert(fs.readFileSync(byId.get(id).text,'utf8').replace(/\s/g,'').includes(str),id+' missing anchor');
 const report={as_of:'2027-01-01',top:index.filter(r=>!r.parent).length,attachments:index.filter(r=>r.parent).length,snapshots:index.filter(x=>x.sha256).length,unique_bytesets:new Set(index.map(r=>r.sha256).filter(Boolean)).size,counts,summary_cards:rules.length,calendar:events.length,anchors:Object.keys(anchors).length,tests:assertions.length,unavailable:index.filter(r=>!r.sha256).map(r=>r.id),scope:'文件完整性、锚点、样例分支。不能证明全量覆盖或法律效力。'};
 fs.writeFileSync('verification.json',JSON.stringify(report,null,2)+'\n');print(report);
}else if(command==='find'){
 if(!args.length)throw Error('find <keyword> [keyword...]');
 const match=s=>args.every(k=>s.includes(k));
 const hits=rules.filter(r=>match(JSON.stringify(r))).map(r=>({...r,links:linked(r)}));
 const docs=index.filter(v=>v.canonical===v.id&&match([v.area,v.topic,v.title,v.alias,v.period,v.id].join(' '))).map(v=>[v.id,v.alias,v.use,v.source]);
 print({note:'只供检索。历史和核期项不可直接用于办理。',hits,docs});
}else if(command==='read'){
 const v=byId.get(args[0]);if(!v)throw Error('unknown ID');
 print(v);
 if(v.text&&args[1])console.log(fs.readFileSync(v.text,'utf8').split(/\r?\n/).map((s,i)=>[i+1,s]).filter(x=>x[1].includes(args[1])).slice(0,12).map(x=>x[0]+' '+x[1].slice(0,240)).join('\n'));
}else if(command==='catalog'){
 const md=['# 广州教育政策索引与核查摘要','', '调研时点为 2027 年 1 月 1 日。每条均可循编号回到原件。标为历史、核期或预警的材料不单独用于资格判断。正文摘要由助手核读，未经教育部门确认。',''];
 let groups=new Map();
 for(const r of rules){if(!groups.has(r.scope))groups.set(r.scope,[]);groups.get(r.scope).push(r)}
 for(const [name,rs] of groups){
   md.push('## '+name,'');
   for(const r of rs)md.push('### '+r.id+'　'+r.topic+' · '+r.period+' · '+r.status,'',r.fact,'','**使用边界**　'+r.limit,'',r.location+'　'+linked(r).map(x=>'['+x.id+']('+x.url+')').join(' · '),'');
 }
 md.push('## 来源登记簿','','下表列入口及直接文件，附件单独列在 index.jsonl。页面日期缺省不推断，核期表示需结合条款和实际办理日期。','','|编号|来源及适用域|页面日期|使用提示|附件数|','|---|---|---|---|---|');
 for(const x of index.filter(x=>!x.parent).sort((x,y)=>x.id.localeCompare(y.id))){
   md.push('|'+[x.id,x.area+' · ['+x.alias.replace(/\|/g,' ')+']('+x.source+')',x.published||'待核',x.use,index.filter(a=>a.parent===x.id).length].join('|')+'|')
 }
 fs.writeFileSync('evidence.md',md.join('\n')+'\n');
}else throw Error('verify / catalog / find / read');
