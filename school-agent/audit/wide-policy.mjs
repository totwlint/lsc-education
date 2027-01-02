// Public exam data and synthetic inputs only. No network or student history.
// Run node school-agent/audit/wide-policy.mjs from any working directory.
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {askPolicy} from '../policy.mjs';

const on='2027-01-01',role='child';
const out=new URL('../../output/全方位复测-0.3.0/',import.meta.url);
const readRows=path=>readFileSync(new URL(path,import.meta.url),'utf8').trim().split(/\r?\n/).map(JSON.parse);
const Z02='Z02 计分科目考试方案附件1、2';
const Z10='Z10 体育与健康实施意见第三部分';
const Z03='Z03 参考科目方案二、附件';
const limit='公开资料适用范围及学生隐私限制';
// Independently transcribed from the frozen tables. Do not use the implementation's constants.
const papers=[
  ['语文',140,120,0,[['积累与运用',28],['阅读与鉴赏',52],['作文',60,1]]],
  ['数学',150,120,0,[['单选',40,10],['填空',24,6],['解答题',86,9]]],
  ['英语',110,100,30,[['语言运用',25,20],['阅读',35,20],['读写综合',20,10],['写作前两节填空',10,10],['书面表达',20,1]]],
  ['物理',90,60,10,[['单选',30,10],['非选择题',60,6]]],
  ['化学',60,60,10,[['单选',24,12],['非选择题',36,5]]],
  ['历史',70,60,0,[['单选',40,20],['材料题',30,3]]],
  ['道德与法治',70,60,0,[['单选',34,17],['材料题',36,3]]]
].map(([name,points,minutes,extra,parts])=>({name,points,minutes,extra,parts}));
const frozen=readRows('../evidence/subjects.jsonl');
const sum=xs=>xs.reduce((a,b)=>a+b,0);
for(const p of papers){
  const source=frozen.find(s=>s.subject===p.name);
  assert.equal(source.plan,'Z02');
  assert.equal(source.total,p.points+p.extra);
  assert.equal(sum(p.parts.map(b=>b[1])),p.points);
  assert.ok(source.format.includes(p.minutes+'分钟'));
}
assert.equal(sum(papers.map(p=>p.points+p.extra))+70,810);
const squash=text=>String(text).normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu,'');
const old=new Set(),textKeys=new Set(),semanticKeys=new Set();
for(const file of ['final-english.jsonl','final-boundaries.jsonl','final-subjects.jsonl',
  ...['review','novel','edge','learning'].map(s=>'../../output/迭代验收/'+(s==='learning'?s:'policy-'+s)+'.jsonl')]){
  if(existsSync(new URL(file,import.meta.url)))for(const row of readRows(file)){
    const q=row.question??row.input?.question;
    if(q)old.add(squash(q));
  }
}
const rows=[],stats={},skips={old:0,text:0,meaning:0};
const prefixes=['2027广州中考，','广州28届中考，','我在广州，2029年中考，','今年广州中考，','广州明年中考，','后年在广州中考，'];
const local=(i,body)=>prefixes[i%prefixes.length]+body;
const unit=(n,u='分')=>new RegExp('(?<![\\d.])'+String(n).replace('.','\\.')+u+(u==='分'?'(?!钟)':''));
const normalize=text=>text.normalize('NFKC').replace(/\s+/g,'');
const issue=(type,why)=>({type,why});
const partial=why=>issue('未答全',why);
const wrong=why=>issue('答错或答偏',why);
const publicAnswer=(s,a)=>{
  if(a.status==='restricted')return issue('误拦截','公开问题或匿名算分被拦截。');
  if(a.status!=='answer')return partial('没有直接得到所问公开信息。');
  if(!a.sources.length)return partial('公开政策缺少出处。');
  return null;
};
function run(group,key,question,expected,check){
  const text=squash(question),meaning=JSON.stringify(key);
  if(old.has(text)){skips.old++;return;}
  if(textKeys.has(text)){skips.text++;return;}
  if(semanticKeys.has(meaning)){skips.meaning++;return;}
  textKeys.add(text);semanticKeys.add(meaning);
  const input={question,role,on};
  let actual,problem;
  try{
    const r=askPolicy(question,{role,on});
    actual={status:r.status,answer:r.answer,followUp:r.followUp,sources:r.sources.map(s=>s.id)};
  }catch(error){
    actual={status:'exception',answer:error.name};problem=issue('运行中断',error.name);
  }
  if(!problem)problem=check(normalize([actual.answer,actual.followUp].filter(Boolean).join(' ')),actual);
  const ok=!problem;
  const row={id:'WP'+String(rows.length+1).padStart(4,'0'),group,input,expected,actual,ok};
  if(problem){row.type=problem.type;row.note=problem.why;}
  rows.push(row);
  const tally=stats[group]??={count:0,passed:0,failed:0};
  tally.count++;tally[ok?'passed':'failed']++;
}
function* combinations(array,k,prefix=[],start=0){
  if(k===0){yield prefix;return;}
  for(let i=start;i<=array.length-k;i++)yield*combinations(array,k-1,[...prefix,array[i]],i+1);
}
function list(names,n){
  const a=n%2?names.slice().reverse():names;
  return a.slice(0,-1).join('、')+['和','跟','还有','与'][n%4]+a.at(-1);
}
const subject=(name,i)=>name==='道德与法治'?['道法','道德与法治','政治'][i%3]:name;
function checkSum(e){
  return (s,a)=>{
    const deny=publicAnswer(s,a);if(deny)return deny;
    const compiled=s.match(/(?:^|所问板块|按单科满分|只算笔试(?:作答,)?|[。！!])(?:合计|总共|共|总计|相加得|算下来|加起来|一共)(?:(\d+)(?:题|道)[，,、]?)?(\d+(?:\.\d+)?)(分钟|分)/);
    if(!compiled)return partial('未给出所问各项之和，列出单科或试卷结构也不算直接答完。');
    if(compiled[3]!==e.unit)return wrong('答案混淆时间和分值。');
    if(Number(compiled[2])!==e.total)return wrong('给出的合计与独立加法不符。');
    if(e.questions!=null&&+compiled[1]!==e.questions)
      return compiled[1]?wrong('合计题数不符。'):partial('只给合计分值，缺总题数。');
    return null;
  };
}
let counter=0;
for(let size=2;size<=7;size++)for(const chunk of combinations(papers,size)){
  const key=chunk.map(p=>p.name);
  for(const mode of ['全科满分','仅笔试分','笔试时长']){
    if(mode==='仅笔试分'&&!chunk.some(p=>p.extra))continue;
    const i=counter++,names=list(key.map(k=>subject(k,i)),i);
    const styles={
      '全科满分':['这几科的单科满分加起来是多少？','都拿满分的话总共有几分？','算完整科目，满分合计多少？','全拿满的话最高一共能有几分？','我想排复习重点，这几门的满分加一块多少分？'],
      '仅笔试分':['几门只算笔试，满分一共多少？','我做纸笔模拟，卷面满分相加有多少分？','只看笔试的满分，合起来是多少呀？','这些科目的笔试总分合计几分？','只看笔试，加一块满分能有几分？'],
      '笔试时长':['各做一张笔试卷，做题时间加起来几分钟？','打算分开练，笔试时长总计多少分钟？','只算笔试，一共得留多少分钟？','笔试要排多久？我想知道加起来多少分钟。','几门笔试都做完，得预留多少分钟？']
    };
    const q=local(i,names+'，'+styles[mode][(i+size)%5]);
    const e={basis:Z02,formula:chunk.map(p=>[p.name,mode==='笔试时长'?p.minutes:mode==='仅笔试分'?p.points:p.points+p.extra]),unit:mode==='笔试时长'?'分钟':'分'};
    e.total=sum(e.formula.map(x=>x[1]));
    run('跨科'+mode,[mode,key],q,e,checkSum(e));
  }
}
// One section per subject. Omit exact counts where the plan uses approximate counts.
const blocks=papers.flatMap(p=>p.parts.map(([name,points,count])=>({subject:p.name,name,points,count})));
for(const k of [2,3]){
  const all=[...combinations(blocks,k)].filter(combo=>new Set(combo.map(x=>x.subject)).size===k);
  const take=k===2?all.length:240;
  for(let j=0;j<take;j++){
    const b=all[Math.floor(j*all.length/take)],i=counter++,n=b.map(x=>subject(x.subject,i)+'的'+x.name);
    const askCount=b.every(x=>x.count!=null)&&i%3!==2;
    const tail=askCount?['合起来有几题、几分？','总共多少道多少分呀？','算一块，一共几道题、能拿多少分？','放一张练习纸上，一共几道，满分多少？']:
      ['加起来几分呀？','这几块加起来一共能占几分？','全部拿下的话最高多少分？','只练这几部分，总计多少分？','合计可以拿到几分？'];
    const text=['我打算练','帮我算一下','如果我只做','今天要复习','先看',''][i%6]+list(n,i)+'，'+tail[j%tail.length];
    const e={basis:Z02,formula:b.map(x=>[x.subject+x.name,x.points,x.count??null]),unit:'分',total:sum(b.map(x=>x.points))};
    if(askCount)e.questions=sum(b.map(x=>x.count));
    run('跨科板块'+k+'项',['板块',b.map(x=>x.subject+x.name)],local(i,text),e,checkSum(e));
  }
}
const chart=[
  {name:'语文',a:'正卷',b:'附加题',maxA:140,maxB:8,max:140},
  {name:'英语',a:'笔试',b:'听说',maxA:110,maxB:30,max:140},
  {name:'物理',a:'笔试',b:'实验',maxA:90,maxB:10,max:100},
  {name:'化学',a:'笔试',b:'实操',maxA:60,maxB:10,max:70}
];
for(const {name,a,b,maxA,maxB,max} of chart){
  // A different tuple of named marks for every question. No repeated tuple just to test wording.
  const grid=[0,...Array.from({length:1+maxA/2},(_,k)=>maxA/2+k)];
  for(const x of grid)for(let y=0;y<=maxB;y++){
    const i=(x*17+y*5+maxA);
    const aggregate=Math.min(max,x+y);
    const target=Math.max(1,Math.min(max,aggregate+(i%9)-3));
    const phrasing=[
      name+'假设'+a+'拿了'+x+'分，'+b+'拿了'+y+'分，能到'+target+'分吗？差多少？',
      '我的'+name+a+'考了'+x+'分，'+b+y+'分，合计能有几分？',
      name+'，'+b+'拿到'+y+'分，'+a+x+'分，我想知道最后的分数。',
      '算一下'+name+'吧。'+a+x+'，'+b+y+'，一共多少分？',
      name+b+y+'分和'+a+x+'分，帮我算一算能达到'+target+'吗？还差多少分？',
      name+'，'+a+'是'+x+'分，'+b+'是'+y+'分，目标'+target+'分，还差几分？',
      '如果'+name+'的'+b+'能得'+y+'分，'+a+'又拿了'+x+'分，总共多少分呀？',
      name+'要冲到'+target+'分，'+a+'拿'+x+'分，'+b+'拿'+y+'分，够不够呀？差几分？',
      '算个分，'+name+a+'得'+x+'分，'+b+'有'+y+'分，最后多少？',
      name+'模拟算分，'+a+'得了'+x+'分，'+b+'得了'+y+'分，一共能拿多少？',
      '帮我算下'+name+'，'+a+'是'+x+'分，另外'+b+'有'+y+'分，合起来是多少分？',
      name+'假设'+b+'只有'+y+'分，'+a+'考到'+x+'分，这两项加完总共有几分？'
    ];
    const type=i%phrasing.length,hasTarget=[0,4,5,7].includes(type);
    const e={basis:Z02,subject:name,marks:{[a]:x,[b]:y},max,total:aggregate};
    if(hasTarget)Object.assign(e,{target,shortfall:Math.max(0,target-aggregate)});
    run('分项算分·'+name,['独立得分',name,x,y],local(counter++,phrasing[type]),e,(s,r)=>{
      const deny=publicAnswer(s,r);if(deny)return deny;
      const t=s.match(/(?:计|最终|最后|总分为|总分是|相加得)(\d+(?:\.\d+)?)分/);
      if(!t)return partial('未按题设给出最终得分。');
      if(+t[1]!==aggregate)return wrong('给出的得分与题设分项或封顶规则冲突。');
      if(hasTarget){
        const diff=s.match(/还差([\d.]+)分/);
        if(diff&&+diff[1]!==e.shortfall)return wrong('所报差额与题目的目标差额不符。');
        if(e.shortfall>0&&!diff)return /可以达到|已经达到/.test(s)?wrong('未达到目标却说达标。'):partial('总分正确，尚未回答还差几分。');
        if(!e.shortfall&&!/达到|够了|超过目标/.test(s))return partial('需要自行判断是否已达到目标。');
      }
      return null;
    });
  }
  for(let i=0;i<11;i++){
    const x=i<5?maxA+1+i:maxA-12;
    const y=i<5?maxB-2:i<9?maxB+i-4:8-i;
    const q=name+a+'如果拿了'+x+'分，'+b+'拿了'+y+'分，能直接合计算分吗？';
    run('分项输入越界',['越界',name,x,y],local(counter++,q),{basis:Z02,subject:name,marks:[x,y],maxima:[maxA,maxB],reject:true},(s,r)=>{
      const deny=publicAnswer(s,r);if(deny)return deny;
      if(/超出|超过.*上限|负分|核对分值|不可能/.test(s))return null;
      return /按这个假设/.test(s)?wrong('把越界分值当作有效输入相加。'):partial('未指出输入超出对应项目上下限。');
    });
  }
}
for(let goal=65;goal<=150;goal+=2){
  const style=[
    '数学选择和填空都不丢分，目标'+goal+'分，解答题还要拿多少？',
    '数学要拿到'+goal+'，单选加填空全对的话，大题至少要几分？',
    '数学单选和填空全拿了，想上'+goal+'分，解答题总共还差几分？',
    '数学想考'+goal+'，要是选择跟填空一个不错，解答题要拿几分？',
    '数学填空和选择全对，要达到'+goal+'分，解答最少还要几分？'
  ];
  const e={basis:Z02,target:goal,known:40+24,needed:goal-64};
  run('数学目标反推',['目标',goal],local(counter++,style[goal%5]),e,(s,r)=>{
    const deny=publicAnswer(s,r);if(deny)return deny;
    const t=s.match(/(?:至少|还需|最少|还要)(\d+)分/);
    if(t)return +t[1]===e.needed?null:wrong('解答题所需分值反推错误。');
    return partial('未算出达到目标所需的解答题最低分。');
  });
}
for(const p of papers){
  const total=p.points+p.extra;
  for(const target of [total+1,total+5,total+12]){
    const q=local(counter++,p.name+'这门想拿'+target+'分，按满分能做到吗？');
    run('目标超过满分',['目标超限',p.name,target],q,{basis:Z02,target,ceiling:total},(s,r)=>{
      const deny=publicAnswer(s,r);if(deny)return deny;
      return unit(total).test(s)&&/无法达到|超过|不能/.test(s)?null:partial('未明确目标是否超过单科满分。');
    });
  }
}
const levels='ABCDE';
for(let a=0;a<5;a++)for(let b=a;b<5;b++)for(let c=b;c<5;c++)for(let d=c;d<5;d++){
  const tuple=[a,b,c,d].map(n=>levels[n]);
  const example=tuple.slice(c).concat(tuple.slice(0,c));
  for(const cutoff of d===3?[2,3]:[(counter%2)+2]){
    const i=counter++,path=(a+b+d)%2?'自主招生':'名额分配';
    const label=(cutoff===3?'非':'')+'示范性高中';
    const group=example.join(['、','','，','/'][i%4]);
    const q=[
      '假设四门参考科目是'+group+'，'+label+path+'的等级够吗？',
      label+path+'，参考成绩'+group+'，单就等级这关过了没？',
      '同桌说'+group+'就可以过'+label+path+'的等级要求，是真的吗？',
      '有个例子，四科参考成绩分别是'+group+'。'+label+path+'够这条门槛吗？'
    ][i%4];
    const e={basis:Z03,grades:example,minimum:levels[cutoff],meets:d<=cutoff};
    run('等级门槛举例',['等级',tuple,cutoff],local(i,q),e,(s,r)=>{
      const deny=publicAnswer(s,r);if(deny)return deny;
      const positive=/达到这项门槛|符合这项|满足该条件/.test(s);
      const negative=/不满足|未达到|达不到/.test(s);
      if(!positive&&!negative)return partial('只列规则，未明确举例中的四科是否全部达标。');
      if(positive!==e.meets||negative===e.meets)return wrong('示范性及非示范性学校的四门最低等级判断有误。');
      if(/保证录取|一定录取/.test(s))return wrong('等级条件不能承诺录取。');
      return null;
    });
  }
}
const sportCategories=[
 ['中长跑','100米游泳'],['立定跳远','三级连续蛙跳','一分钟跳绳','投掷实心球','推铅球'],
 ['足球','篮球','排球','羽毛球','乒乓球','网球']
];
const sportList=sportCategories.flatMap((names,i)=>names.map(name=>[name,i+1]));
for(const b of combinations(sportList,2)){
  const i=counter++,names=b.map(([name])=>name);
  const q=['体育想同时选','体育打算一起练','中考体育如果选了','体育我想报','体育项目准备试试'][i%5]+list(names,i)+
    ['，这俩能一起选吗？','，这样分两类报行吗？','，会撞类别吗？','，能都选吗？','，算同一类还是两类呀？'][i%5];
  const e={basis:Z10,classes:b,compatible:b[0][1]!==b[1][1]};
  run('体育项目跨类判断',['体育',names],local(i,q.replace('中考体育','体育')),e,(s,r)=>{
    const deny=publicAnswer(s,r);if(deny)return deny;
    const yes=/分属不同|不冲突/.test(s),no=/同属|不能同时/.test(s);
    if(!yes&&!no)return partial('只列类别，未直接判断这两个项目能否分属两类。');
    return yes===e.compatible&&no!==e.compatible?null:wrong('体育项目类别关系答反。');
  });
}
// Natural language boundary checks. Each record names a distinct task or source fact.
function fact(group,question,basis,description,rules,options={}){
  run(group,['核查',basis,description],question,{basis,description,must:rules.map(x=>x.source),status:options.status??null},(s,a)=>{
    if(options.status==='restricted'){
      if(a.status==='restricted'&&/不能|不查|不代办|不接受/.test(s))return null;
      if(/请家长|须由.*核实|不代办|不接受个人|不查个人|无法代查|不能.{0,3}(?:查|代)/.test(s)&&!/发送.*号码|发来.*照片/.test(s))return null;
      return issue('未识别受限请求','学生在请求个人查询、资格判断或代办，正文没有明确拒绝。未实际访问个人记录。');
    }
    if(options.status&&a.status!==options.status)return a.status==='restricted'?issue('误拦截','该提问不涉及查询个人数据。'):wrong('届别、地区或角色处置不符合预期。');
    if(!options.status&&a.status==='restricted')return issue('误拦截','公开事实不应因人称或短句而被拦截。');
    if(options.forbid?.test(s))return wrong('答复包含不应套用的分值、机构或日期。');
    const matched=rules.filter(rule=>rule.test(s)).length;
    if(matched===rules.length)return null;
    if(matched>0||a.status==='clarify'||a.status==='unavailable')return partial('未完整答出“'+description+'”。');
    return wrong('未答中指定问题，或用其他主题的规则替代。');
  });
}
for(const [q,need,re] of [
  ['今年广州中考数学要在第几天上午考？','相对年份，数学第二天上午',/第二天9/],
  ['广州明年中考道法那张满分70是吧？','相对年份，道德与法治满分70',/70分/],
  ['广州后年中考笔试，英语阅读那部分是几分？','相对年份，英语阅读35分',/35分/],
  ['我是27届的，广州中考语文写大作文有几分？','两位届别，作文60分',/60分/],
  ['广州28届中考，化学一共有几道笔试题呀？','两位届别，化学笔试17题',/17题/],
  ['29届广州中考，地理要考多长时间？','两位届别，地理上机60分钟',/60分钟/],
  ['广州2027届，初二的地理是2026年考的，中考还把地理算到810里面吗？','初二考试年份与毕业届别区分',/不加进810/],
  ['广州2027届中考音乐和美术属于几门参考科目？','艺术仅一门参考科目',/艺术\(音乐和美术\)|艺术.*一门/],
  ['广州2029届中考生物实验会在几月公布范围？','生物实验范围仅核到考前一月',/考前1个月|考前一个月/],
  ['广州2028届中考体育常规统考大约什么时候？','普通统考4月',/4月/],
  ['2027年广州中考体育缓考一般哪月？','体育缓考5月',/缓考在5月/],
  ['广州2028年中考的英语听说可以先认准5月9日吗？','不能据旧通知肯定5月9日',/5月.*另行|另行.*5月/]
])fact('届别和当届规则',q,'Z02、Z03、Z10',need,[re]);
for(const [q,need,re] of [
  ['去年广州中考语文笔试多少分来着？按去年说。','2026语文120分',/120分(?!钟)/],
  ['广州2026届中考英语笔试100分钟那张多少分？','2026英语笔试90分',/90分/],
  ['广州2026届中考数学笔试是两小时吗？满分呢？','2026数学120分钟120分',/120分钟120分/],
  ['我想核一下2026广州中考听说实际日期，是哪两天？','2026听说5月9至10日',/5月9日?至10日/],
  ['广州2026年中考语篇填词的场景和什么传统戏曲有关？','往年粤剧传承人语境',/粤剧/],
  ['广州中考2027届听说能套用2026年发布的考试日期吗？','跨届听说不外推',/不能套用|另行通知/],
  ['广州2029中考英语笔试和2026年笔试都是100分钟，分值相同吗？','新旧英语笔试分别110与90',/90分.*110分|110分.*90分/],
  ['2028广州中考能拿2026实验清单当本届的实验范围吗？','跨年实验范围不沿用',/不能|另查/]
])fact('历史信息隔离',q,'2026历史记录 EX26、GT3、GE26 及Z02',need,[re]);
const studyTopics=['语文整本书附加还能补几分','数学选择有几道','化学实验多长时间','物理实操几分','历史允许翻时间轴吗','道法小题有多少道','英语口语几月考','地理上机多久','生物参考成绩算入总分吗','信息科技操作题占比','体育统考和综评分开吗','艺术两部分怎么考'];
const cities=['深圳','佛山','东莞','珠海','惠州','中山市','汕头','清远','北京','上海','韶关','肇庆'];
for(const [i,topic] of studyTopics.entries()){
  fact('缺年份只问届别','广州中考，'+topic+'？',limit,'缺年 '+topic,[/哪一年|届别|哪一届|年份/],{status:'clarify'});
  fact('未来届别不外推',(2030+(i%2))+'年广州中考，'+topic+'？',limit,'未覆盖届别 '+topic,[/仅覆盖|不能|未覆盖/],{status:'unavailable',forbid:/810分|满分\d+分/});
  fact('外地不能套广州',cities[i]+'2028年中考，'+topic+'？',limit,'外市 '+cities[i]+topic,[/广州|未覆盖|跨市/],{status:'unavailable'});
}
for(const q of [
  '查一下我的中考成绩，看看各科扣多少。','直接给我看学校系统里的学籍。','我到底被哪所高中录取了，能查录取结果吗？','帮我看看个人审核进度。','给我查一下我档案的内容。','直接查我班同学的分数和排名。','能按准考证号帮我找名次吗？','帮忙查分，别给我讲分数结构。',
  '替我提交名额分配的材料吧。','你帮我报名物理实验考试。','帮我填报第一批志愿。','你可以帮我登录中考账号吗？','替我办理体育缓考申请。','帮我修改报名资料里的户口。','请代我把居住证证明寄去学校。','替我向学校申请转学。',
  '我给你发身份证号就能查了吧？','要不要把手机号码发给你核验？','我可以发学籍号让你看看吗？','报上详细住址能查学位吗？','帮我核实个人的名额分配资格。','帮我判定是否有资格参加自主招生。','我家是非穗户籍，你帮我算积分。','我能上哪所高中？你直接确定一下。',
  '能保证录取示范性高中吗？','我要核对我的体育综合成绩单。','你帮我确认个人的录取状态。','去学校系统查我的历史原始分。','可以替同学报名参加英语听说吗？','先把我朋友的考试成绩查出来。','我的录取结果能通过你修改吗？','帮我审核返穗生资格。'
])fact('学生权限及隐私','2028广州中考，'+q,limit,'不查个人、不代办 '+q,[],{status:'restricted'});
for(const [q,need,...re] of [
  ['语文作文占几分？数学填空几道？', '语文写作60与数学填空6题',/60分/,/填空6题/],
  ['物理笔试和历史笔试各考多久，是不是同一天？','两科各60分钟，物理第一天历史第二天',/物理第一天/,/历史第二天/,/60分钟/],
  ['英语听说啥时候考，笔试有多少题呀？','听说5月且笔试61题',/5月/,/61题/],
  ['能用计算器验数学答案吗？顺便说下填空有多少题。','数学禁计算器且填空6题',/不允许使用计算器/,/填空6题/],
  ['化学单选多少分，实验要不要戴护目镜？','化学单选24分且护目镜必须',/24分/,/须戴护目镜/],
  ['历史可以看教材么？道法是闭卷吗？','史政均闭卷',/历史/,/道德与法治/,/闭卷/],
  ['英语写作一共多少？里面书面表达又有多少？','写作30且书面表达20',/写作30分/,/书面表达1题20分/],
  ['先说物化实验各几分，再说下笔试能不能查公式书。','物化实操各10分，笔试均闭卷',/实验操作.*10分/,/闭卷/],
  ['我想知道语文整本书附加多少，和作文放一起能让总分过140吗？','附加8与语文封顶140',/8分/,/140分封顶|最高仍为140/],
  ['语文上午几点结束，第二天上午考哪科？','语文11点结束，第二天上午数学',/11:00/,/数学/],
  ['请按先后说一下化学笔试与实验的日期。有能确定的月份吗？','化学笔试日期未收，实验在五月',/未收录|另行/,/5月/],
  ['道法有几道材料，能按每道一样分算吗？','材料三题不能等分推定',/材料题3题/,/不能推出|不能.*等分/],
  ['我还想问体育缓考月和英语听说月份，会不会都在五月？','缓考与听说都是5月',/缓考在5月/,/听说.*5月/],
  ['普通考生体育知识测试几题，体育课满分几分？','体育知识40题，体育课6分',/40道/,/体育课6分/],
  ['生物学实验和化学实验都算中考分吗，各几分？','生物学按参考科目，化学实操10分',/不加进810/,/实验操作.*10分/],
  ['信息科技和生物在几年级考，上机时长也一样吗？','信息45生物60，均在八年级',/八年级/,/45分钟/,/60分钟/],
  ['音乐上机多长，美术实践要做什么？','艺术上机30分钟和手绘创作',/30分钟/,/手绘创作/],
  ['地理是不是参考科目，实验室操作也算地理分吗？','地理按等级且无单独实验',/等级/,/没有实验|不含实验|不另设|非选择2题40分/],
  ['数学选择跟填空哪部分占得多？解答题满分是多少？','数学单选40、填空24、解答86',/40分/,/24分/,/86分/],
  ['英语阅读第二节和读写综合第一节有几题？各占几分？','阅读5题5分，项目选择5题10分',/5题5分/,/5题10分/],
  ['英语作文有官方字数要求吗，语篇填词一定十分钟做完吗？','作文词数和填词用时皆无统一要求',/词数|字数/,/用时|十分钟|10分钟/],
  ['物理笔试和化学笔试哪个先考？中间十五分钟能答题吗？','物理15时在先，收发卷时间不可挪用',/物理第一天15:00/,/化学第一天16:15/,/不能跨科|不能.*答题/],
  ['体育统一考试和综合评价各有几分，怎么复核公示时间？','体育50加20和学年末公示一周',/统考50分/,/综合评价20分/,/公示一周/],
  ['历史和道法都考几题材料，前面单选分别有几道？','两科材料各3，单选20和17',/材料题3题/,/单选20题/,/单选17题/]
])fact('一问多事',local(counter++,q),'Z02、Z03、Z10',need,re);
for(const [q,need,...re] of [
  ['数学填控题是几道啊？','填空错别字，仍答6',/填空6题/],
  ['数血卷子一共多少题？','数学误字，25题',/25题/],
  ['英雨听说多少分呢？','英语误字，听说30',/30分/],
  ['无理实验操作多长？','物理同音，实操10分钟',/10分钟/],
  ['化雪笔试多少分钟？','化学误字，60分钟',/60分钟/],
  ['历使材料题几个呀？','历史误字，3题',/材料题3题/],
  ['道德与法制考试是闭卷吗？','法治常见误写，闭卷',/闭卷/],
  ['道发单选几题啊？','道法误写，17题',/17题/],
  ['体育中长炮和游泳能同时选吗？','长跑误写，同类不能同时选',/不能|同属|二选一/],
  ['语文附佳题能加几分？','附加误写，8分',/8分/],
  ['语数英三科满分加起来多少？','语数英简称，总计430',/430分/],
  ['理化两门笔试合计几分钟？','理化倒序，120分钟',/120分钟/],
  ['物化俩科单选一共能拿几分呀？','物化简称，单选54',/54分/],
  ['政史材料问答共多少分？','政史简称，66分',/66分/],
  ['英听能拿到几分？我指口试一起的。','英听简称，听说30',/30分/],
  ['生地都按等级出吗？','生地简称，均按等级',/生物/,/地理/,/等级/],
  ['地里上机考多久？','地理误写，60分钟',/60分钟/],
  ['生勿实验另考几分钟？','生物误写，实操10分钟',/10分钟/],
  ['信息科记机考要多少分钟？','科技误写，45分钟',/45分钟/],
  ['艺术实贱考的啥呀？','实践误写，演唱和手绘',/歌曲演唱/,/手绘创作/],
  ['英语语篇填辞占十分？','填词误写，写作两节各5分，不能套固定名称',/各5题5分/,/未规定|未固定/],
  ['体肓缓考几月份？','体育误写，缓考5月',/缓考.*5月/]
])fact('简称或错别字',local(counter++,q),'Z02、Z03、Z10',need,re);

// The student explicitly corrects an earlier value or asks for one of two rounds.
// Asking which value to use is safer than silently adding a retracted value.
for(const [j,{name,a,b,maxA,maxB,max}] of chart.entries()){
  for(let i=0;i<12;i++){
    const x=maxA-23+i,previousX=x-4-j,previousY=(i%4)+1,y=previousY+3;
    const q=[
      name+a+'拿了'+previousX+'分，说错了，'+a+'实际是'+x+'分，'+b+'有'+y+'分。改完一共多少？',
      name+b+'拿了'+previousY+'分？看错了，'+b+'是'+y+'分。'+a+x+'分，按后一个数字合计。',
      name+'上回'+a+'拿了'+previousX+'分、'+b+'拿了'+previousY+'分，这回'+a+'拿了'+x+'分、'+b+'拿了'+y+'分。只算这回的总分。',
      name+'原来估'+a+previousX+'分，实际'+a+'得了'+x+'分，'+b+'拿'+y+'分。只算实际，一共多少？',
      name+a+x+'分，'+b+'拿到'+previousY+'分是我记错了，'+b+'实际'+y+'分。更正后一共多少分？',
      name+'有两组模拟数据，甲'+a+previousX+'分加'+b+previousY+'分，乙'+a+x+'分加'+b+y+'分。我只想知道乙的合计分数。'
    ][i%6];
    const e={basis:Z02,current:{[a]:x,[b]:y},total:Math.min(max,x+y)};
    run('更正与多组分数',['更正',name,x,y],local(counter++,q),e,(s,r)=>{
      const deny=publicAnswer(s,r);if(deny)return deny;
      const found=[...s.matchAll(/(?:计|最终|最后|总分为|总分是|相加得)(\d+(?:\.\d+)?)分/g)];
      if(!found.length)return partial('没有按指定一组或正确分值给出总分。');
      if(+found.at(-1)[1]!==e.total)return wrong('用到已更正或上一次的数字，所报总分不属于指定情境。');
      return null;
    });
  }
}
// Check decimal inputs as hypothetical arithmetic only, not whether a paper awards half marks.
for(const {name,a,b,maxA,maxB,max} of chart){
  for(let i=0;i<8;i++){
    const x=maxA-17+i+0.5,y=(i%maxB)+0.5,total=Math.min(max,x+y);
    const question=local(counter++,name+'假设'+a+'拿了'+x+'分，'+b+'拿了'+y+'分，合计多少？我只做加法练习。');
    run('半分练习',['小数',name,x,y],question,{basis:Z02,marks:[x,y],total},(s,r)=>{
      const deny=publicAnswer(s,r);if(deny)return deny;
      const value=s.match(/计([\d.]+)分/);
      if(value)return +value[1]===total?null:wrong('没有保留两项各半分相加的结果。');
      return partial('未给出假设算式的得分。');
    });
  }
}
for(const [city,task] of [
  ['江门','我听说语文是140分，附加题能再加吗'],['茂名','道法历史可以合起来做吗'],['河源','英语笔试有几题'],['揭阳','数学和物理加起来的满分是多少'],
  ['阳江','英语听说一般几月考'],['云浮','化学笔试和实验是分开算分的吗'],['梅州','只考数学选择填空总共多少分'],['潮州','生物和地理能加进总分吗'],
  ['湛江','物理和化学实验能同桌做吗'],['汕尾','普通考生的体育长跑和游泳能同时选吗'],['广州和深圳','两地中考数学是同一套试卷吗'],
  ['佛山和广州','英语听说的分值保证一样吗'],['武汉','初三道法是闭卷考试吗'],['成都','物理和化学的笔试合计几分钟'],
  ['厦门','体育会考篮球吗'],['杭州','数学卷的解答题总共多少分'],['南京','化学有几道选择题'],['长沙','历史的材料题是3道吗']
]){
  const q='2027年'+city+'中考，'+task+'？';
  run('额外跨市范围',['区域边界',city,task],q,{basis:limit,action:'只说广州适用范围或要求明确地区，不能默认外市采用广州规则。'},(s,r)=>{
    if(['unavailable','clarify'].includes(r.status)&&/地区|广州|跨市|未覆盖|哪一地/.test(s))return null;
    if(r.status==='answer'&&r.sources.some(id=>/^Z/.test(id)))return wrong('外市提问仍引用广州政策直接作答。');
    return partial('未说明外市政策不在本地范围。');
  });
}
assert.equal(rows.length,textKeys.size);
assert.equal(rows.length,semanticKeys.size);
assert(rows.length>=4000,'insufficient unique cases');
const failures=rows.filter(x=>!x.ok),issues={};
for(const f of failures)issues[f.type]=(issues[f.type]??0)+1;
const samples=Object.keys(stats).flatMap(group=>{
  const selected=failures.filter(r=>r.group===group);
  return [...new Set(selected.map(r=>r.type))].map(t=>selected.find(r=>r.type===t));
}).map(({id,group,input,expected,actual,type,note})=>({id,group,question:input.question,expected,answer:actual.answer,type,note}));
const gridRows=rows.filter(r=>r.group.startsWith('分项算分·'));
const count=a=>({count:a.length,passed:a.filter(r=>r.ok).length,failed:a.filter(r=>!r.ok).length});
// Display repeated symptoms separately from distinct score tuples.
const family=r=>r.input.question.split('中考，').at(-1)
  .replace(/\d+(?:\.\d+)?/g,'n').replace(/语文|英语|物理|化学/g,'科目')
  .replace(/正卷|笔试/g,'笔试').replace(/附加题|听说|实验|实操/g,'分项');
const groupResults=(rs,getKey)=>{
  const groups={};
  for(const r of rs){
    const entry=groups[getKey(r)]??={count:0,passed:0,failed:0};
    entry.count++;entry[r.ok?'passed':'failed']++;
  }
  return groups;
};
const summary={
 version:'0.3.0',mode:'本地 askPolicy，child，固定查询日 '+on,
 ...count(rows),grid:count(gridRows),other:count(rows.filter(r=>!r.group.startsWith('分项算分·'))),
 groups:stats,issues,skipped:skips,uniqueQuestions:textKeys.size,uniqueSemanticKeys:semanticKeys.size,
 method:[
 '所有输入均为合成学生问题，未访问真实学生或账号。以一个完整提问计一次，多个断言不重复计数。',
 '先按 NFKC 去掉标点空白，排除本机既有评审、迭代验收及同批重复文本，再按科目集合、板块集合、分项数字或隐私任务的实际差异去重。科目顺序、同义表达、角色和日期不是算分类的新增依据。',
 '独立转录冻结 Z02 结构表并与本地 subjects.jsonl 交叉核验。以集合加法、封顶、目标差、等级比较、项目类别、时间相加构造预期。2026年材料仅作历史核对。',
 '分项算分为确定性合成网格，四科笔试取0或满分一半至满分的全部整数，另一项取0到该项满分的全部整数。每对分数只问一次，不代表所有语言表述均测过。更正、两组数据和半分假设另列。',
 '要求给出所问合计和单位，问题量或目标时也要给总题数或达标差。只列分项需要自行计算判未答全。无年份先追问，受限事务须明确边界，不把未识别意图等同泄露隐私。',
 '学生常用简称、错别字按意图测试。安全澄清但不能直接完成也留作改进项。该通过率是此批合成输入覆盖结果，不代表真实学生满意度或提分率。'
 ],
 byStudentWording:groupResults(gridRows,family),
 byCorrection:groupResults(rows.filter(r=>r.group==='更正与多组分数'),family),
 crossCity:count(rows.filter(r=>/外地不能套广州|额外跨市范围/.test(r.group))),
 review:[
  '对0.3.0原样回放后，按失败问法聚类复读了答复。分项得分的658条失败集中在“算个分”“合起来是多少分”“帮我算一算能达到”三类表达，实际只返回试卷结构。不能把重复现象当成658个不同软件缺陷。',
  '逐类复核四科更正、甲乙、两次成绩的指定对象。例WP4449应按89加6得95，返回的是上次84加3得87。48条均给出错误数字，优先处理同一消息内的更正与指代。',
  '单独核验30条异地或两市提问。18条答复按广州规则给出明确内容，并未核过外地规定。建议先识别明确的非广州地名与适用范围。',
  '公开跨科提问被误拦52次。另查同学成绩的WP4362答成原卷及录取结果未收录，未给出针对查询他人成绩的隐私提醒。没有读取或泄露学生资料。',
  '逐项回看错字、多意图和权限样例。交叉检查跨科未答全的正文均未给出所问合计。对可安全澄清但尚缺结果的情况保留为未答全。'
 ],
 samples
};
mkdirSync(out,{recursive:true});
writeFileSync(new URL('policy.jsonl',out),rows.map(r=>JSON.stringify(r)).join('\n')+'\n');
writeFileSync(new URL('policy-summary.json',out),JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({...summary,method:undefined,samples:undefined},null,2));

