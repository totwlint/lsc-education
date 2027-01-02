// Deterministic arithmetic on the printed structure of the Guangzhou 2027–29 papers.
// Never infer individual question weights, a cutoff, or omitted personal marks.
const written = new Map([
  ['语文',[140,120,[['积累与运用',28,null,/积累/],['阅读与鉴赏',52,null,/阅读|鉴赏/],['写作与表达',60,1,/作文|写作|书面表达/]]]],
  ['数学',[150,120,[['单选',40,10,/单选|(?<!非)选择/],['填空',24,6,/填空/],['解答',86,9,/大题|解答/]]]],
  ['英语',[110,100,[['语言运用',25,20,/语言运用|语言知识运用/],['阅读',35,20,/阅读/],['读写综合',20,10,/读写综合|项目情境/],['写作前两节填空',10,10,/写作(?:的)?前?[两二2]节(?:的)?填空|两节填空/],['书面表达',20,1,/作文|书面表达/]]]],
  ['物理',[90,60,[['单选',30,10,/单选|(?<!非)选择/],['非选择',60,6,/非选择|大题/]]]],
  ['化学',[60,60,[['单选',24,12,/单选|(?<!非)选择/],['非选择',36,5,/非选择|大题/]]]],
  ['道德与法治',[70,60,[['单选',34,17,/单选|(?<!非)选择/],['材料问答',36,3,/材料|非选择|大题/]]]],
  ['历史',[70,60,[['单选',40,20,/单选|(?<!非)选择/],['材料问答',30,3,/材料|非选择|大题/]]]]
]);
const bonus = {
  语文:['整本书阅读附加题',8,'(?:整本书阅读|名著附加|附加题?)'],
  英语:['听说',30,'(?:听说|听力口语|口试)'],
  物理:['实验操作',10,'(?:实验操作|实操|实验)'],
  化学:['实验操作',10,'(?:实验操作|实操|实验)']
};
const number = '(\\d{1,3}(?:\\.\\d+)?)(?![\\d.])';
const verbs = '(?:如果|假设|我|只|要是|就|能|总共|拿|得|获|考|到|成绩|有|是|为|才|部分|又|再|加|算错了|算|满分|还|已经|仅|了|分数|分|实际|原先|原来|按|填|应为|应该|更正|改为|改成|其实|正确|最终|确认|的|:|,){0,12}';
const scoreToken='(?!分钟|小题|题|月|年|号|分之)';
const revision=/错了|说错|弄错|记错|看错|打错|写错|不对|更正|改为|改成|修正|纠正|实际|正确|其实|最终|应该是|应为|才是|以后一个|按后一个/;
// Select a single attempt before reading either score. A requested attempt must
// never inherit an omitted mark from another attempt.
function selectedAttempt(q){
  const labels=/(?:第[一二三四1234](?:组|次|回)|前一组|后一组|[一二三四1234ABCDabcd]组|[甲乙丙丁](?:组|卷)?|上[次回]|这[次回]|本次)/g;
  const named=[...q.matchAll(labels)];
  const canon=x=>x.toUpperCase().replace(/[组卷]$/,'').replace(/回$/,'次').replace('本次','这次')
    .replace(/[1234]/g,d=>'一二三四'[Number(d)-1]);
  const chunks=named.map((m,i)=>({name:canon(m[0]),body:q.slice(m.index+m[0].length,named[i+1]?.index)}));
  const data=chunks.filter(c=>/主卷|正卷|卷面|笔试|附加|实验|实操|口试|听说|听力口语/.test(c.body)&&/\d|满分|全对|拿满/.test(c.body));
  if(new Set(data.map(c=>c.name)).size<2)return q;
  if(/分别|各(?:几|是|有|多少|得|算|拿)|两组都|两次都/.test(q))return data;
  const selection=named.filter(m=>/(?:只|就|单独|请|我想|帮我)?(?:要|用|按|算|看|问|知道|求|选|算下|计算)(?:一下|一下子)?$/.test(q.slice(0,m.index))||
    /^(?:的)?(?:合计|总分|总共|一共|是多少|多少分|几分)/.test(q.slice(m.index+m[0].length)));
  const chosen=selection.at(-1);
  let matches=chosen?data.filter(c=>c.name===canon(chosen[0])):[];
  if(!chosen&&/这次|这回|本次/.test(q)&&/上次|上回/.test(q))matches=data.filter(c=>c.name==='这次');
  if(matches.length!==1)return null;
  return matches[0].body;
}
function fieldMark(q,key,limit,allowBefore){
  // Keep the correction attached to its own field, including “不是83，是93”.
  q=q.replace(new RegExp('('+key+')不是'+number+'分?,?(?:而)?是'+number,'g'),'$1更正为$3');
  const found=[];
  const after=new RegExp(key+verbs+number+scoreToken,'g');
  for(const m of q.matchAll(after))found.push({i:m.index,end:m.index+m[0].length,value:Number(m[1])});
  if(allowBefore)for(const m of q.matchAll(new RegExp('(?:再加|加上|额外加)'+number+'分'+key,'g')))
    found.push({i:m.index,end:m.index+m[0].length,value:Number(m[1])});
  const full=new RegExp(key+'(?:就算|即使|假如|假设|如果|能|都|拿到?|考|是|得|了|的){0,5}(?:满分|拿满|全对|全拿|考满|满了)(?![0-9])','g');
  for(const m of q.matchAll(full))found.push({i:m.index,end:m.index+m[0].length,value:limit});
  found.sort((a,b)=>a.i-b.i);
  let last;
  for(const entry of found){
    if(last&&last.value!==entry.value&&!revision.test(q.slice(last.end,entry.end)))return null;
    last=entry;
  }
  if(!last)return undefined;
  // Apply every local update in order, stopping at the next field or task.
  // e.g. "笔试82，改成85，再改成87" and "听说22，听说说错了，是24".
  let tail=q.slice(last.end);
  const amend=new RegExp('^分?[,。]?(?:哦|啊|哎|再|后又|又|现在)?(?:'+key+')?'+
    '(?:说错了?|记错了?|写错了?|看错了?|听错了?|更正|修正|打错了?|错了|改为|改成|不对|最终|确认|实际|其实)'+
    '[,:]?(?:拿的是|得的是|应为|应该是|实际是?|是|为)?'+number+scoreToken);
  let change;
  while((change=tail.match(amend))){
    last.value=Number(change[1]);
    tail=tail.slice(change[0].length);
  }
  if(new RegExp(key+'[^,。?]{0,8}'+number).test(tail)&&revision.test(tail))return null;
  return last.value;
}
const intervalJoin='分?(?:到|至|~|—|–|-)';
function rangedMarks(q,subject,writtenKey,extraKey,maxWritten,maxExtra,label){
  if(!new RegExp(number+intervalJoin+number+scoreToken).test(q))return '';
  // A range is one constraint, not the first score followed by a target.
  const span=key=>new RegExp(key+'(?:大概|大约|约|估计|从|范围|也|是|个|在|拿了?|得了?|考了?|有|为|,|:){0,8}'+
    number+intervalJoin+number+scoreToken);
  function read(key,limit,reverse){
    const m=q.match(span(key));
    if(m)return [Number(m[1]),Number(m[2])];
    const n=fieldMark(q,key,limit,reverse);
    return n==null?null:[n,n];
  }
  const a=read(writtenKey,maxWritten,false),b=read(extraKey,maxExtra,true);
  if(!a||!b||(!span(writtenKey).test(q)&&!span(extraKey).test(q))||revision.test(q))
    return '分数区间还不明确，请确认要采用的上下限。';
  if(a[0]>a[1]||b[0]>b[1]||a[1]>maxWritten||b[1]>maxExtra)
    return '区间顺序有误或超出对应项目上限，请确认分数范围。';
  const cap=subject==='语文'?maxWritten:maxWritten+maxExtra;
  const [lo,hi]=a.map((n,i)=>Math.min(cap,rounded(n+b[i])));
  const fmt=([x,y])=>x===y?x+'分':x+'至'+y+'分';
  const result=lo===hi?'均计'+lo+'分':'合计'+lo+'至'+hi+'分';
  return '按给定区间，'+subject+result+'。笔试'+fmt(a)+'，'+label+fmt(b)+'。'+
    (subject==='语文'?'加上附加题后最高仍为 140 分。':'按两项可同时达到所给边界估算。');
}
const rounded=x=>Number(x.toFixed(4));
const totalOf=(values)=>rounded(values.reduce((x,y)=>x+y,0));
// Convert ordinary spoken scores only. Leave "一分钟", "三分之一" and ambiguous "一百二" untouched.
function spokenScores(q){
  return q.replace(/(?<![点\d])([零一二三四五六七八九十百两]+)分(?!钟|之|配|类|布)/g,(full,n)=>{
    const d=c=>'零一二三四五六七八九'.indexOf(c);
    n=n.replaceAll('两','二');
    if(n.length===1&&d(n)>=0)return d(n)+'分';
    const hundreds=n.startsWith('一百');
    if(hundreds)n=n.slice(2);
    if(hundreds&&!n)return '100分';
    if(hundreds&&/^零[一二三四五六七八九]$/.test(n))return 100+d(n[1])+'分';
    if(!/^[一二三四五六七八九]?十[一二三四五六七八九]?$/.test(n))return full;
    const [ten,unit]=n.split('十');
    return (hundreds?100:0)+(ten?d(ten):1)*10+(unit?d(unit):0)+'分';
  });
}
function scoreTarget(q){
  const m=q.match(/(?:目标(?:分数|分)?(?:是|为)?|冲到|达到|上到|能到|(?<!拿|得|获|考|取)到|够到|冲|想考|想拿)(\d{1,3}(?:\.\d+)?)(?![\d.]|分钟|分之|题|年|月|号)(?:分)?(?:吗|不|呀|还有|还差|差多少|有戏|够|能|[?,。]|$)/);
  return m?Number(m[1]):undefined;
}
function marks(q,subject,withinGroup=false){
  const component=bonus[subject];
  if(!component)return '';
  const [label,max,pattern]=component;
  q=spokenScores(q);
  const ceiling=written.get(subject)[0];
  const writtenKey='(?:主卷|正卷|卷面|笔试|不含附加题)';
  const hasBoth=new RegExp(pattern).test(q)&&new RegExp(writtenKey).test(q);
  if(!hasBoth||/总分线|学校录取|及格线|每题|多少分钟|考多久/.test(q))return '';
  const attempt=withinGroup?q:selectedAttempt(q);
  if(Array.isArray(attempt))return attempt.map(({name,body})=>{
    const answer=marks(body+'，求合计。',subject,true);
    return name+'，'+(answer||'还缺这一组的完整分项，暂不相加。');
  }).join('\n');
  if(attempt===null)return '这里有多组得分。要算哪一组？请只说组别。';
  if(/(?:得|拿|考|分数|笔试|实验|听说|实操|卷面|附加题?)了?[负−-]\d/.test(attempt))return '题设有负分，请先核对分值，不能按正常得分相加。';
  if(/不知道|不确定|记不清|哪个才对|哪一个才对/.test(attempt)&&/[0-9]+分.{0,12}[0-9]+分/.test(attempt))
    return '有多个可能的分值，请确认采用哪一个，再合计。';
  const range=rangedMarks(attempt,subject,writtenKey,pattern,ceiling,max,label);
  if(range)return range;
  const extra=fieldMark(attempt,pattern,max,true);
  const raw=fieldMark(attempt,writtenKey,ceiling,false);
  if(raw===null||extra===null)return '同一项出现了不同得分。请确认应使用的'+(raw===null?'笔试':label)+'分数。';
  if(attempt!==q&&(raw===undefined||extra===undefined))return '所选组缺少'+(raw===undefined?'笔试':label)+'得分，不拿另一组的分数代替。请补这一项。';
  if(extra===undefined&&raw===undefined)return '';
  // Statements about the exam's maximum are not hypothetical candidate scores.
  if(!/假设|如果|若|只得|拿|考了|得了|目标|冲到|机会|最多|成绩单|还能|全对|合计|一共|加.{0,4}分|算|最后|[合加]起来|能到|达到|差多少|总共|总分|更正|组.{0,4}几分/.test(q))return '';
  if(extra>max)return subject+label+'最高'+max+'分，题设超出上限，先核对分值。';
  if(raw>ceiling)return subject+'笔试最高'+ceiling+'分，题设超出上限，先核对卷面分。';
  if(raw===undefined||extra===undefined)return '';
  const sum=rounded(raw+extra);
  const best=subject==='语文'?Math.min(ceiling,sum):sum;
  let comparison='';
  const target=scoreTarget(q);
  if(target!==undefined){
    const delta=rounded(target-best);
    const maxTotal=subject==='语文'?ceiling:ceiling+max;
    comparison=target>maxTotal?'目标'+target+'分超过单科满分'+maxTotal+'分，无法达到。':
      delta>0?'离'+target+'分还差'+delta+'分。':'可以达到'+target+'分。';
  }
  return '按这个假设，'+subject+'计'+best+'分。'+comparison+'笔试'+raw+'分，'+label+extra+'分。'+
    (subject==='语文'?'语文最高仍为 140 分，附加题本次实际补了'+rounded(best-raw)+'分。':'两项已相加，不重复计分。');
}
function subjectSlices(q,names){
  const text=q.replaceAll('道法','道德与法治').replaceAll('政治','道德与法治').replaceAll('物化','物理和化学');
  if(names.length===1)return [[names[0],text]];
  const slices=names.map(s=>[s,text.indexOf(s)]).filter(([,i])=>i>=0).sort((a,b)=>a[1]-b[1]);
  return slices.map(([name,i],j)=>[name,text.slice(i+name.length,slices[j+1]?.[1]??text.length)]);
}
function blocks(q,names){
  const slices=subjectSlices(q,names);
  const common=slices.length>1&&slices.slice(0,-1).every(([,p])=>/^[,、与和跟及还有加上再以及同两门科]*$/.test(p));
  return slices.flatMap(([name,p])=>{
    const phrase=common?slices.at(-1)[1]:p;
    const flags=bonus[name];
    const specific=Boolean(flags&&new RegExp(flags[2]).test(phrase));
    const section=name==='语文'?phrase.replace(/整本书阅读/g,'附加题'):phrase;
    const rows=written.get(name)[2].filter(([, , ,re])=>re.test(section));
    if(!common&&slices.length>1&&!rows.length){
      if(specific)return [{name,label:flags[0],score:flags[1],count:null}];
      if(/笔试|卷面/.test(phrase))return [{name,label:'笔试',score:written.get(name)[0],count:null}];
    }
    return rows.map(([label,score,count])=>({name,label,score,count}));
  });
}
function compareSections(q,subject){
  if(subject!=='数学')return '';
  const [first,...rest]=q.split(/[?。!]|,(?=(?:再问|然后|那)?(?:单选|选择|填空|解答|大题).{0,7}(?:满分|几分|多少))/);
  const list=blocks(first,[subject]);
  if(list.length<2)return '';
  const byMark=list.slice().sort((a,b)=>b.score-a.score);
  const [high,low]=byMark;
  if(list.length===2&&/哪.{0,5}(?:占|多|高)|谁.{0,4}(?:多|高)|分值比较/.test(first)){
    const main=subject+high.label+'占分更多。'+high.label+high.score+'分，'+low.label+low.score+'分，相差'+(high.score-low.score)+'分。';
    const more=blocks(rest.join(''),[subject]);
    return main+more.map(b=>b.label.replace(/题$/,'')+'题共'+b.score+'分。').join('');
  }
  if(rest.length&&/合计|加起来|一共/.test(first)&&/几分|多少分|满分/.test(rest.join(''))){
    const other=blocks(rest.join(''),[subject]);
    if(other.length===1)return list.map(b=>b.label+b.score+'分').join('、')+'，合计'+totalOf(list.map(b=>b.score))+'分。'+other[0].label+'题共'+other[0].score+'分。';
  }
  return '';
}
function namedScores(q,names){
  const slices=subjectSlices(q,names);
  if(slices.length!==names.length||/分钟|小时|满分|封顶|目标|上次|上回|更正|错了/.test(q))return '';
  const values=slices.map(([name,p])=>{
    const m=p.match(/^(?:拿了?|得了?|考了?|是|有|[:])?(\d{1,3}(?:\.\d+)?)(?![\d.]|题|月|年|号)/);
    if(!m||/\d/.test(p.slice(m[0].length)))return null;
    return {name,score:Number(m[1]),max:written.get(name)[0]+(name==='语文'?0:bonus[name]?.[1]??0)};
  });
  if(values.some(x=>!x))return '';
  const invalid=values.find(x=>x.score>x.max);
  if(invalid)return invalid.name+'超过单科满分'+invalid.max+'分，请先核实该科得分。';
  return '题设各科合计'+totalOf(values.map(x=>x.score))+'分。'+values.map(x=>x.name+x.score+'分').join('、')+'。';
}
export function calculatePaper(q,parts){
  const names=parts.map(([name])=>name);
  const solo=names.length===1?names[0]:null;
  if(!names.length)return '';
  const combined=/一共|合计|相加|加起来|合起来|总时长|总共|总计|[加合](?:在)?一块|全部拿下|都做完.{0,6}预留|一起(?:几|多少|有|能拿)/.test(q);
  if(combined&&names.length===2&&names.includes('物理')&&names.includes('化学')&&
      /实验|实操/.test(q)&&/几分(?!钟)|多少分(?!钟)|分值/.test(q)&&!/笔试|卷面|选择|非选择|实验题|探究|操作题|生物/.test(q))
    return '两科现场实验操作合计20分，物理和化学各10分，已经包含在各自的单科总分内。';
  if(names.length>1&&combined&&/做题时间|时长|分钟|小时/.test(q)&&!/(?:多少|几)分(?!钟)/.test(q)){
    if(/\d+分(?!钟|之)/.test(q)&&!/(?:笔试|答题|作答).{0,8}(?:时间|分钟|时长)/.test(q))
      return '分数和时间不能相加。请确认要合计的是笔试分钟数还是分值。';
    if(/实验|听说|口试|实操|收发卷/.test(q)&&!/只算笔试|只算做题|不算|不计|除去|不含/.test(q))return '';
    const minutes=totalOf(names.map(name=>written.get(name)[1]));
    const hours=Math.floor(minutes/60),remain=minutes%60;
    return '只算笔试作答，共'+minutes+'分钟，即'+hours+'小时'+(remain?remain+'分钟':'')+'。'+
      names.map(name=>name+written.get(name)[1]+'分钟').join('、')+'，不含收发卷、听说或实操。';
  }
  if(solo){
    const comparison=compareSections(q,solo);
    if(comparison)return comparison;
    const example=marks(q,solo);
    if(example)return example;
    const target=scoreTarget(spokenScores(q));
    const maximum=written.get(solo)[0]+(solo==='语文'?0:bonus[solo]?.[1]??0);
    if(target>maximum&&!/录取|中考总分|全科|全市|名次/.test(q))
      return '无法达到。'+solo+'单科满分为'+maximum+'分，目标'+target+'分超过上限。';
  }
  if(solo==='英语')return '';
  if(names.length>1&&combined){
    const earned=namedScores(q,names);
    if(earned)return earned;
  }
  const list=blocks(q,names);
  const excludePractical=/不(?:算|计|含|把)|排除|除去|只算/.test(q);
  if(!list.length&&names.length>1&&combined&&(/满分|最高|总分/.test(q)||!/[\d零一二三四五六七八九十]分(?!钟)/.test(q)&&/多少分|几分/.test(q))&&
      !/体育|上机|参考|附加|选择|填空|阅读|材料|写作/.test(q)&&
      (!/实验|听说|口试|实操|操作/.test(q)||excludePractical&&/笔试|卷面/.test(q))){
    const onlyWritten=/笔试|卷面/.test(q);
    const scores=names.map(name=>written.get(name)[0]+(onlyWritten||name==='语文'?0:bonus[name]?.[1]??0));
    return (onlyWritten?'只算笔试':'按单科满分')+'合计'+totalOf(scores)+'分。'+names.map((name,i)=>name+scores[i]+'分').join('、')+'。';
  }
  if(!list.length)return '';
  const sum=totalOf(list.map(s=>s.score));
  const details=list.map(s=>s.name+s.label+s.score+'分').join('、')+'。';
  if(/占比|比例|一半|半数/.test(q)&&!/时长合计/.test(q)){
    const parts=list.map(({name,label,score})=>{
      const max=written.get(name)[0],pct=Number((score/max*100).toFixed(1));
      return name+label+score+'分，占笔试'+max+'分的'+(pct*max===score*100?'':'约')+pct+'%，'+
        (score*2===max?'正好一半':score*2>max?'超过一半':'不到一半');
    });
    return parts.join('。')+'。' + (/时间|用时/.test(q)?'分值比例不规定个人答题时间。':'');
  }
  if(list.length>=2&&(combined||/共|加上|两块|两部分|各拿|全对加|全拿|相加|一块|能拿|算进去|算在/.test(q))
    &&!(/填空/.test(q)&&solo==='数学'&&/至少|目标|想上|想拿/.test(q))
    &&!(names.length>1&&names.some(name=>!list.some(s=>s.name===name)))){
    const count=list.every(s=>s.count!==null)?totalOf(list.map(s=>s.count)):null;
    const extra=list.some(b=>b.name==='语文'&&b.label.includes('附加'))?'整本书阅读附加题计入语文后全卷最高仍为 140 分。':
      solo==='语文'&&/名著|附加|整本书/.test(q)?'这里没有计入另设的整本书阅读附加题，语文全卷最高仍为 140 分。':'';
    const types=solo==='语文'&&/选择题/.test(q)?'不能仅靠选择题拿满，写作与表达是非选择题。':'';
    const target=q.match(/能拿(?:到)?(\d+)分?吗/);
    return '所问板块合计'+(count===null?'':count+'题')+sum+'分。'+
      (target&&Number(target[1])>sum?'达不到'+target[1]+'分。':'')+details+extra+types;
  }
  return '';
}
