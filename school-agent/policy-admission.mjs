// Public rules only. Do not identify students or determine eligibility.
export function gradeRule(q,minimum){
  // A threshold, a negative statement and an observed grade are different evidence.
  // null means the minimum grade is needed; '' means only the public rule was requested.
  let text=q.toUpperCase().replace(/[A-Z]{2,}/g,word=>/^[A-E]{4}$/.test(word)?[...word].join('、'):'')
    .replace(/不是[A-E][,，]?(?:而)?是([A-E])/g,'是$1');
  const changes=[...text.matchAll(/([A-E])(?:级)?(?:改成|变为|改为|更正为|升到|降到)([A-E])/g)];
  if(changes.length){
    const original=text.slice(0,changes[0].index)
      .replace(/([一二两三四1234])(?:门|科)(?:均|都|是|为)*([A-E])/g,(_,n,level)=>
        level.repeat(Number(n)||'零一二三四'.indexOf(n.replace('两','二'))));
    const grades=original.match(/[A-E]/g)??[];
    if(grades.length!==4)return null;
    for(const [,old,next] of changes){
      const i=grades.indexOf(old);
      if(i<0)return null;
      grades[i]=next;
    }
    text=grades.join('、');
  }
  const pass='只看题示的四门等级，达到这项门槛。达到等级要求不代表已录取。';
  if(/[A-E]级?(?:还是|或者|或|与|和)[A-E]级?[?？]|(?:要求|需要|至少|规定|门槛)(?:最低|达到|是|为)?[A-E]级?(?:还是|或)/.test(text))return '';
  const all='(?:四|4)(?:科|门)(?:参考科目|参考|的|成绩|等级|课|都|均|全|是|为){0,5}';
  const bound=text.match(new RegExp(all+'(?:不低于|至少(?:为|是)?|达到|不差于)([A-E])'))||
    text.match(new RegExp(all+'([A-E])级?(?:及以上|以上)'));
  if(bound){
    if(/[A-E].*[A-E]|必须|要求|规定|需要/.test(text))return '';
    return bound[1]<=minimum?pass:null;
  }
  const entire=text.match(new RegExp(all+'([A-E])(?!级?(?:以下|及以下|以上|及以上|[、,][A-E]))'));
  if(entire&&entire[1]<=minimum&&/都|均|全/.test(entire[0])&&
    !/[A-E]/.test(text.replace(entire[0],'').replace(/(?:没(?:有)?|无|不是)[A-E]/g,'')))return pass;
  if(/(?:不是|没有|不含|没|无|不低于|高于|不到|低于|不为|不及|不允许|并非|排除|不算|不高于|不出现|不能有|不可以有|不包括).{0,5}[A-E]|[A-E]级?(?:及以上|以上|以下|及以下|还是|或者)/.test(text))return null;
  const series=text.match(/(?<![A-E][、,\/])(?:[A-E][、,\/]){3}[A-E](?![、,\/][A-E])/);
  const levels=[...(series?.[0]??text).matchAll(/([A-E])(?!级?(?:门槛|等级要求|级要求))/g)].map(m=>m[1]);
  if(levels.length>4)return null;
  const failing=levels.filter(x=>x>minimum);
  if(failing.length)
    return '仅就题示等级看，'+failing[0]+'低于'+minimum+'，不满足这项要求，不能只看其他科或用平均分补足。';
  const oneRest=text.match(/(?:一|1)(?:科|门)(?:是|为)?([ABCDE]).{0,5}(?:其余|其他)(?:三|3)?(?:门|科)?(?:都|均)?(?:是|为)?([ABCDE])/);
  if((oneRest&&oneRest.slice(1).every(x=>x<=minimum))||levels.length===4)
    return pass;
  return '';
}
export function convertedMark(q){
  // Z06. Never choose a rounding rule for scores between published integer ranges.
  const pair=q.match(/满分(?:为|是)?(\d{1,3})(?:分)?[，,。]?(?:考了|得了|考|实得|拿到|拿了|得分为?)(\d{1,3}(?:\.\d+)?)(?![\d.])/);
  const direct=q.match(/百分制(?:分数|成绩|得分)?(?:是|为|有|考了|得了|[:：])?(\d{1,3}(?:\.\d+)?)(?![\d.])/);
  if(!pair&&!direct)return '';
  const total=pair?Number(pair[1]):100,value=Number(pair?pair[2]:direct[1]);
  if(total<=0||value>total)return '题设分数超出满分范围，请先核对分值。';
  const percent=value*100/total;
  if(!Number.isInteger(percent))return '百分制换算出现小数，不能自行取整或承诺等级，应由区招考办按原始证明核验。';
  const grade=['E','D','C','B','A'][[25,50,70,85].filter(n=>percent>=n).length];
  return '若符合外市成绩转入条件，'+(pair?value+'÷'+total+'换算为':'')+'百分制'+percent+'分，对应'+grade+'级。';
}
const events=[
  [/中长跑|(?:800|1000)米(?:长跑|跑步|跑)/,'中长跑',1],[/游泳/,'100米游泳',1],
  [/立定跳远/,'立定跳远',2],[/蛙跳/,'三级连续蛙跳',2],[/跳绳/,'一分钟跳绳',2],
  [/实心球/,'投掷实心球',2],[/铅球/,'推铅球',2],[/引体向上/,'引体向上',2],
  [/平行梯|悬垂攀移/,'平行梯悬垂攀移',2],
  ...['足球','篮球','排球','羽毛球','乒乓球','网球'].map(x=>[new RegExp(x),x,3])
];
export function sportChoice(q){
  const selected=events.filter(([pattern])=>pattern.test(q));
  if(!selected.length)return '';
  const category=n=>'一二三'[n-1]+'类';
  const details=selected.map(([,name,n])=>name+'属'+category(n)).join('、')+'。';
  if(selected.length===1){
    const [,name,n]=selected[0];
    const mentioned=[...q.matchAll(/第?([一二三123])类/g)].map(m=>'一二三'.indexOf(m[1])+1||Number(m[1]));
    if(mentioned.some(x=>x!==n)&&/选|能否|属于/.test(q))return name+'仅属于'+category(n)+'，不能当作其他类别项目。';
    return '';
  }
  if(!/搭配|撞|组合|同时|一起|都选|同一?类|分两类|这几项|加|各选|这样选|凑|选了/.test(q))return '';
  if(/男生|男孩|男考生/.test(q)&&/平行梯|悬垂攀移/.test(q)||/女生|女孩|女考生/.test(q)&&/引体向上/.test(q))
    return '该组合涉及有男女项目要求的选项，请先核对对应项目。'+details;
  if(new Set(selected.map(s=>s[2])).size<selected.length)return '有项目同属一类，不能同时作为不同类别报考。'+details;
  return (selected.length===3?'按类别看不冲突，每类各一项。':'这些项目分属不同类别。')+details;
}
