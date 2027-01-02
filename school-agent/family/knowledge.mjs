// Only the local policy engine interprets a policy question. Keep raw input inside this turn.
import {askPolicy} from '../policy.mjs';
import {canonicalSubject,recall} from '../evidence/retrieve.mjs';
import {readFileSync} from 'node:fs';
import {skills} from '../transfer.mjs';

const rows=name=>readFileSync(new URL('../evidence/'+name+'.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).map(JSON.parse);
const cards=rows('subjects');
export const exercises=rows('exercises');
export const subjects=cards.map(c=>c.subject);
export const subjectOf=text=>{
  const raw=text.match(/语文|数学|英语|化学|物理|历史|道德与法治|道法|政治|体育与健康|体育|地理|生物学?|信息科技|美术|音乐|艺术/)?.[0];
  return raw&&canonicalSubject(raw);
};
const topics=[
  ['en-context','语篇填词|语境填词|首字母填空|首字母填词'],
  ['en-gap','英语填空|主被动|被动语态|时态|英语短文填空|动词变形|动词填空'],
  ['en-read','英语阅读|英文阅读'],['en-write','英语写作|英语作文|英文消息'],
  ['cn-proof','人物心情|人物阅读|语文阅读|阅读理解'],['cn-revise','片段修改|语文作文|动作描写'],
  ['math-sign','代数式|去括号'],['math-width','拱门|净空'],['power','电能计算|电功率|耗电量'],
  ['chem-count','原子数|化学式'],['history-source','史料'],['civic-evidence','公共建议|民主参与'],
  ['pe-rule','班赛|公平竞赛'],['map-scale','比例尺'],['bio-control','对照实验|控制变量的生物实验'],
  ['it-trace','程序执行|变量更新|算法'],['art-intent','画面设计|构图|明暗']
].map(([id,expression])=>({...skills().find(s=>s.id===id),pattern:new RegExp(expression)}));
export const focusOf=q=>topics.find(t=>t.pattern.test(q)&&(!subjectOf(q)||t.subject===subjectOf(q)));
export const topicId=id=>topics.find(t=>t.id===id);
const common=[
  ['数学','二次函数|勾股定理|圆的切线|一元二次方程|反比例函数|一元一次方程|正负数|几何'],
  ['物理','欧姆定律|电流|电路|电阻|电压|力与运动'],['化学','质量守恒定律|质量守恒|溶解度'],
  ['地理','经纬度'],['生物学','食物链|光合作用'],['历史','工业革命|近代史'],['语文','文言文']
];
export function concept(q){
  const hit=focusOf(q);
  if(hit)return {subject:hit.subject,topic:q.match(hit.pattern)[0],skill:hit.id};
  for(const [subject,pattern] of common){
    const topic=q.match(new RegExp(pattern))?.[0];
    if(topic&&(!subjectOf(q)||subjectOf(q)===subject))return {subject,topic};
  }
  return {subject:subjectOf(q)};
}
export const advice=subject=>cards.find(c=>c.subject===subject)?.method;
export function isPolicy(q){
  return /中考|招生|录取|入学|校历|转学|升学|指标到校|报名|学籍|志愿|考试时间|分值|满分|听说.{0,6}(多少|计|加)分|语篇填词.{0,8}(多少|\d+)分|题型|笔试.{0,8}听说|参考科目|计分科目/.test(q);
}
export function policy(q,{parent,today,year}){
  const hint=/听说|语篇填词|分值|题型|笔试|参考科目/.test(q)&&!/中考|期中|期末|校内|月考|一模|二模|高考|小学|模拟/.test(q);
  const question=hint?'中考'+(!/英语/.test(q)&&/听说|语篇填词/.test(q)?'英语':'')+q:q;
  const r=askPolicy(question,{role:parent?'parent':'child',on:today,...(year?{year}:{})});
  const source=r.sources[0];
  const date=/报名|校历|资格|志愿|录取|入学|转学/.test(q)?'。办理前请核对当期公告':'';
  const reply=[r.answer,r.followUp,source?'依据　'+source.title+'（资料核至 '+r.asOf+date+'）\n'+source.url:null].filter(Boolean).join('\n');
  return {reply,needsYear:r.status==='clarify'&&/届|哪一年|年份/.test(r.followUp??'')};
}
export function locate(q,current){
  const {subject:sub,topic}=concept(q);
  const subject=sub||current;
  if(!subject)return '想查哪一科？请连同知识点说一句，例如“查数学二次函数课例”。';
  const number=q.match(/第(\d{1,2})题/)?.[1],year=q.match(/20\d{2}/)?.[0];
  const kind=number?(/一模/.test(q)?'一模':'评析'):/教材|课本/.test(q)?'教材':/章节|目录|哪一章/.test(q)?'章节':/课标/.test(q)?'课标':'课例';
  const query=kind==='教材'?[q.match(/人教版?|沪教版?|北师大版?|统编版?|粤教版?|外研版?/)?.[0],q.match(/[七八九]年级[上下]?册?/)?.[0]].filter(Boolean).join(' '):number?'':topic;
  if(!query&&!number&&kind!=='教材')return '请补一个知识点，例如“查物理欧姆定律课例”。';
  if(kind==='教材'&&!query)return '请补封面上的版本或册次，例如“查英语沪教版九年级上册教材”。';
  if(number&&!year)return '要查哪一年的评析？请把年份、学科、题号一起告诉我。';
  try{
    const r=recall({subject,query:query??'',kind,number,year:number?year:undefined,stage:kind==='课例'?'初中':'',limit:2});
    if(!r.rows.length)return '本机没有定位到这一项。可以看你手上课本的封面或目录，不推断页码或考试范围。';
    return r.rows.map(x=>[x.label,kind==='教材'?x.evidence:'',x.source+' · '+x.loc,x.url].filter(Boolean).join('\n')).join('\n\n')+
      '\n'+(number?'这里只定位到往年评析，不能还原原题和评分细则。':kind==='教材'?'版本以实际封面为准，不据此确定校内用书。':'这是资料线索，不能据此断定必考。');
  }catch{return '本机资料索引暂时不可用。可以继续做题，不猜测出处。'}
}
