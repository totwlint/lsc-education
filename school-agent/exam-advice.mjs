// Factual extracts for the 2027–29 Guangzhou cohort. Route only after scope checks.
import {readFileSync} from 'node:fs';
import {calculatePaper} from './policy-calculations.mjs';
import {sportChoice} from './policy-admission.mjs';
const formats=new Map(readFileSync(new URL('./evidence/subjects.jsonl',import.meta.url),'utf8')
  .trim().split(/\r?\n/).map(s=>{const c=JSON.parse(s);return [c.subject,c.format]}));
const papers=[
  ['语文',/语文|整本书/,'第一天9:00至11:00'],
  ['数学',/数学/,'第二天9:00至11:00'],
  ['英语',/英语|听说|口试|听力口语|语篇填词|语法填空|读写综合|完形填空|书面表达|模仿朗读|角色扮演/,'第三天9:00至10:40'],
  ['道德与法治',/道德与法治|道法|政治/,'第二天15:00至16:00'],
  ['历史',/历史/,'第二天16:15至17:15'],
  ['物理',/物理|物化/,'第一天15:00至16:00'],
  ['化学',/化学|物化/,'第一天16:15至17:15']
];
export const scored=q=>papers.filter(([,re])=>re.test(q));
export const reference=q=>[['地理',/地理/],['生物学',/生物/],['信息科技',/信息科[技学]|信息技术/],['艺术',/艺术|美术|音乐/]]
  .filter(([,re])=>re.test(q)).map(([s])=>s);
export const total='广州八门计分科目合计810分，已含体育70分、英语听说30分和物理、化学实验操作各10分，不重复加分。';
export function referenceInfo(q){
  const ref=reference(q);
  const lines=['地理、生物学（含实验）、信息科技、艺术（音乐和美术）四科分等级呈现，不加进810分。'];
  if(ref.includes('地理')&&/实验|实操/.test(q))
    lines.unshift('地理是参考科目，方案未另设地理实验操作分。地理100分全部来自上机考试。');
  if(/班里|班级|班上|校内排名|全班|年级前/.test(q))lines.unshift('不能按班级或学校排名保证等级，A按全市考生人数的25%划分。');
  else if(/\d+分(?!钟)/.test(q)&&/等级|[ABCDE]级|铁定|保证/.test(q))
    lines.unshift('仅凭广州本地的卷面分不能保证等级，要看实际划分结果。');
  if(/比例|划分|几级|百分比|分数段|等级|全市|班里|班级|[ABCDE]/.test(q))
    lines.push('本市考试按全市人数比例划分，A、B、C、D、E依次为25%、35%、25%、10%、5%。不能套用外市成绩转换分段。');
  if(/学期|年级|什么时候|何时|同一天|考试时间|几月|日期|初[二三]|八下|九上|九下/.test(q)||!ref.length&&!/班里|班级|比例|百分比|等级|划分/.test(q))
    lines.push('地理、生物学含实验、信息科技在八年级下学期结束前，艺术实践在九年级上学期结束前、上机在九年级下学期结束前。具体日期另查当年通知。');
  for(const name of ref){
    if(name==='艺术'&&/返穗/.test(q)){
      lines.push('返穗生不参加艺术实践。艺术成绩按（音乐上机分＋美术上机分）÷70×100，四舍五入取整后转为等级。');
      continue;
    }
    if(name==='艺术'&&/判断/.test(q))lines.push('音乐美术两卷共20道判断题。');
    if(name==='生物学'&&/实验/.test(q))lines.push('生物学实验操作全市统一命题，各区组织实施，各初中学校组织考试上报成绩。');
    lines.push(name+'满分100分，采用闭卷上机。'+formats.get(name));
    if(name==='生物学'&&/范围|清单/.test(q))lines.push('实验范围考前1个月公布，往年清单不能代替当期通知。');
  }
  return lines.join('');
}
export function sportsInfo(q,year){
  const special=/免考|择考|伤病|残疾/.test(q);
  if(special)return '免考、择考等情形另有规定，须按市体育考试实施意见第四部分及当期通知核验，不能套用普通考生分值。';
  const lines=[];
  const past=/往届|非应届|复读|港澳台|国外来穗/.test(q);
  const returning=/返穗|外地回穗/.test(q);
  if(!past&&!returning){
    const lead=sportChoice(q);
    if(lead&&!/哪些|都有|分别|明细/.test(q))return lead+'普通考生一类20分，二类、三类各15分，每类各选一项。'+
      (/二类.*三类|三类.*二类/.test(q)&&/跳绳/.test(q)?'第三类可在足球、篮球、排球、羽毛球、乒乓球和网球中选一项。':'');
    if(lead)lines.push(lead);
  }
  if(!past&&!returning||/普通考生|在穗应届/.test(q))lines.push('体育70分，普通考生统考50分、体育素质综合评价20分。');
  if(past)lines.push('往届生以及经批准的港澳台或国外来穗学生，常规只计统考70分，三类分别30、20、20分，不计体育素质综合评价。');
  if(returning)lines.push('外地返穗生统考同普通考生。综合评价由体育课9分和《国家学生体质健康标准》测试11分组成，不计体育综合知识测试。');
  if(!past&&/类别|[一二三]类|几项|项目|球|跑|游泳|跳|选考/.test(q))
    lines.push('普通统考一类20分，中长跑与100米游泳二选一。二类15分，在立定跳远、三级连续蛙跳、一分钟跳绳、投掷实心球、推铅球、引体向上（男）或平行梯悬垂攀移（女）中六选一。三类15分，足、篮、排、羽毛、乒乓、网球六选一，篮球不单独必考。');
  if((!returning&&!past||/普通|在穗应届/.test(q))&&/综合|体育课|知识/.test(q))
    lines.push('普通考生的综合评价含体育课6分、《标准》测试10分、八年级学年末体育综合知识测试4分（40道单选，每题0.1分）。');
  if(!past&&!returning&&year&&/综合知识|知识题|知识测试/.test(q))
    lines.unshift('按正常升学进度，'+year+'届在'+(year-1)+'年八年级学年末考体育综合知识。');
  if(/体育课/.test(q)&&(!returning&&!past||/普通/.test(q)))lines.push('普通考生体育课各学年满分2分，优秀2分、良好1.5分、及格1分、不及格0.5分，三年均良好合计4.5分。');
  if(/公示/.test(q))lines.push('体育素质综合评价各项测试成绩在每学年末校内公示一周。');
  if(/何时|月|时间|日期|几号|哪天|时候|安排|缓考|怎么考/.test(q))lines.unshift('常规统考在4月，缓考在5月，具体日期另查当年通知。');
  return lines.join('');
}
function english(q){
  const lines=[];
  const timedGap=/填空|填词|补词|首字母/.test(q)&&/分钟|限定用时|多久|限时/.test(q)
    ?'方案只规定整场笔试100分钟，没有单列填空题的作答用时。':'';
  if(/文字稿|发音|口语评分/.test(q))return '仅凭文字不能判断发音或给出正式听说成绩。可以先核对内容和用词。';
  if(/写作|书面|作文/.test(q)){
    if(/字数|词数|多少词/.test(q))return '市级方案没有指定统一的作文词数。书面表达1题20分，实际词数看当次题干。'+timedGap;
    if(/扣|评分/.test(q))return '不能从作文20分推出每处错误固定扣几分。方案没有指定逐项扣分标准，须看当次评分依据。';
    if(/题号|第\d+/.test(q))return '方案未指定固定题号。两节填空各5题5分。按公布顺序连续编号时，前50题之后可排为51至60题，实际按卷面核对。';
  }
  if(/阅读/.test(q)&&/项目|读写/.test(q)&&/选择|直接选/.test(q)&&/一样|相同|相等/.test(q)&&/五个|五道|5个|5道/.test(q))
    return '分值不同。阅读第二节5道选择共5分，项目情境第一节5道选择共10分。';
  if(/阅读/.test(q)&&/项目|读写/.test(q)&&/选择|直接选/.test(q)&&!/五个|五道|5个|5道/.test(q))
    return '阅读和项目情境中选择题合计25题45分，即阅读20题35分加项目情境5题10分。';
  if(/(?:笔试.*选择|选择.*共|客观题)/.test(q)&&!/语言|阅读|听说|听力|信息获取|匹配|项目|读写/.test(q))
    return '英语笔试选择题合计45题70分，其中语言运用20题25分、阅读20题35分、项目情境5题10分。';
  if(/仿读|朗读/.test(q)&&/复述/.test(q)&&/合计|相加|加起来|共几分/.test(q))return '两项合计15分，模仿朗读8分，复述7分。';
  if(/回答题|几个回答|几道回答|两次.{0,8}回答/.test(q)&&!/只看角色|只问角色|信息获取|角色扮演/.test(q))
    return '两处“回答”合计5题5分。信息获取有4题4分，角色扮演另有1题1分。';
  if(/角色扮演|复述|追问|询问/.test(q)&&/问.{0,4}次|几次|只.*练|不用练|光.*练|只.*问/.test(q))
    return (/练/.test(q)?'不能只练询问，还要练复述和回答。':'没有依据把发问次数固定下来。')+
      '角色扮演共9分，复述1题7分、询问和回答各1题1分。题数不能推出要说几次，具体按当次任务指令。';
  if(/听说|口试/.test(q)&&/全是|只听|选答案/.test(q))
    return '还要开口说。听选6题9分，另外有模仿朗读1题8分、信息获取中的回答4题4分、角色扮演9分（复述、询问、回答）。'+
      (/不敢|没敢|紧张|害怕/.test(q)?'可先从跟读一句熟悉的课文开始。':'');
  if(/听说|听力口语|口试|复述|回答|朗读|角色|听选|询问|连.*考/.test(q)){
    lines.push('英语满分140分，已经包含听说约 20 分钟共 30 分，14题。笔试61题100分钟110分，不含听说题，分开安排。');
    if(/复述|回答|朗读|角色|听选|询问|题型|结构|信息获取|选答案|全是|只听/.test(q))
      lines.push('模仿朗读1题8分。信息获取13分，听选6题9分、回答4题4分。角色扮演9分，复述1题7分、询问和回答各1题1分。');
    if(/朗读/.test(q)&&/复述/.test(q))lines.push('朗读比复述多1分。');
    if(/文字|发音|口语评分|打分/.test(q))lines.push('仅有文字不能判断发音，也不能据此给出正式听说成绩。');
  }
  if(/写作|作文|书面|填词|首字母|完成句子|七选五|选词|语法填空|填空题/.test(q)){
    if(timedGap)lines.push(timedGap);
    lines.push('写作30分。前两节在方案中只列为填空题，各5题5分，合计10题10分。第三节书面表达1题20分。未规定两节填空的具体名称或形式，不能把10分全部算给“语篇填词”。');
    if(/字数|词数|扣|评分|题号|第\d+/.test(q))lines.push('附件没有指定字数、题号或逐项扣分标准，须核对试卷要求和评分依据。');
  }
  if(/语言|语法选择|完形|语法单选/.test(q))
    lines.push('语言（知识）运用两节均为选择题，各10题，分别15分和10分，共25分。未指定语法选择或完形填空等具体形式。');
  if(/阅读|五选五|还原/.test(q))
    lines.push('阅读共20题35分。两节都是选择题，分别为15题30分和5题5分。方案未固定篇数或选项组合。');
  if(/项目|读写|匹配|简答/.test(q))
    lines.push('项目情境（读写综合）共10题20分，已计入笔试110分，第一节选择题5题10分，第二节简答题5题10分。未指定必须用匹配题。');
  if(!lines.length&&/笔试|卷面/.test(q)&&!/结构|试卷|题型/.test(q))
    return '英语笔试100分钟，共61题110分。听说另考，30分已计入英语140分。';
  if(!lines.length||/结构|题型|试卷|全卷|笔试共/.test(q))
    return '英语满分140分。'+formats.get('英语')+(lines.length?lines.filter(x=>x.includes('按附件')).join(''):'');
  return lines.join('');
}
export function paperInfo(q,parts,summaries){
  const lines=[];
  const computed=calculatePaper(q,parts);
  if(computed)return computed;
  const hasLab=parts.some(([s])=>s==='物理'||s==='化学');
  const hasEnglish=parts.some(([s])=>s==='英语');
  const experiment=hasLab&&/实验|实操|操作/.test(q);
  if(parts.length===1&&hasEnglish&&/听说|口试|听力口语/.test(q)&&/几月|月份|哪天|几号|日期|同在|[0-9]月|什么时候|啥时候|几时|何时/.test(q)&&!/笔试|分值|多少分|满分/.test(q))
    return '英语听说安排在5月，具体日期另行公布。不能把往年的考试日当作本届日期。';
  if(experiment&&/探究|卷里|笔试|纸笔/.test(q)&&/代替|替代|免做|免考|还需要|还要|不用做/.test(q))
    return '普通考生仍须另考现场实验操作，笔试中的探究与实验题不能代替实操。物理、化学实操各1套题、10分钟、10分，分别计入对应科目。';
  const schedule=/几月|几号|日期|几点|何时|哪天|什么时候|啥时候|几时|第[一二三几1-3]天|时间安排|考试时间|开考|结束时间|早上|上午|下午|[0-9]点|间隔|合卷|连续|连考|连着|先考|收发卷|分配.*分钟|同一天|同在|提前拿|[0-9]月/.test(q);
  const method=/计算器|开卷|闭卷|考试方式|课本|教材|翻书|公式书|工具书|带.{0,10}(?:考场|资料)|翻看/.test(q);
  if(/适用对象|返穗生|往届生/.test(q))lines.push('本计分方案覆盖当届广州初中应届毕业生及报考广州的返穗生和往届生。');
  if(/命题范围|初一|初二|几年级|限.{0,4}初三|只考.{0,3}九年级|九下|考纲/.test(q))lines.push('命题依据覆盖义务教育七至九年级的课程方案和课程标准，不能限定只考初三某一册。');
  if(/自主命题|省统考|统考卷|省卷|统一命题|同一套|全省同|同一张卷/.test(q))
    lines.push('方案为广州继续试行自主命题，调整以上级通知为准。同一考试日期不代表同卷。');
  if(method&&!/初一|初二|九下|范围/.test(q))lines.push('语文、数学、道德与法治、历史、物理、化学和英语的笔试均为闭卷，不允许使用计算器。');
  if(experiment&&/范围|清单|哪一套|项目|必考|题目/.test(q))
    lines.push('物化实验操作范围在当年考试前一个月公布，往年具体项目不能当作新一届清单。');
  if(experiment&&/同|两科|物化|改天|一起|考场|实验桌/.test(q))
    lines.push('物化实验同时组织，一次考两科，分不同考场，不能自行改约或同桌连做。');
  if(experiment&&/盲选|自选|挑|组|配合|几套|操作|抽|护目镜|实验服/.test(q))
    lines.push('物化实验现场随机分配1套，分科分考场，单人单桌独立完成。均须穿白色长袖实验服，化学还须戴护目镜。');
  if((schedule&&!experiment)||(experiment&&/连续|几月|日期|多久|年.*[0-9]月/.test(q))){
    const slots=new Set(parts);
    for(const match of q.matchAll(/第([一二三123])天(上午|下午|早上)?(?:考|是|安排|有)?(?:哪科|哪些科目|什么|哪几门|哪门)/g)){
      const day='第'+(Number(match[1])?'一二三'[Number(match[1])-1]:match[1])+'天';
      for(const row of papers)if(row[2].startsWith(day)&&(!match[2]||row[2].includes('9:00')===(match[2]!=='下午')))slots.add(row);
    }
    if(slots.size)lines.push('笔试安排为'+[...slots].map(([s,,time])=>s+time).join('，')+'。');
    else lines.push('第一天笔试语文、物理、化学，第二天数学、道德与法治、历史，第三天英语。');
    if(hasLab||parts.some(([s])=>s==='历史'||s==='道德与法治'))
      lines.push('下午分科收发卷，16:00至16:15为收发卷时间，不能跨科调剂答题时间。');
    lines.push('本地未收录具体笔试日期。英语听说和物理、化学实验操作安排在5月，具体日期另行公布，和笔试分开。');
  }
  if(/旧卷|沿用|一定用|固定素材|命题方向|必出|压轴题/.test(q))
    lines.push('往年卷只能作练习参考，不能据此确定本届具体素材、题号或单题分值。');
  if(/每题|每道|单题|均分|等分|小问|最后一题|第[0-9一二三四五六七八九十]+题/.test(q)&&!hasEnglish)
    lines.push('题型总分不能推出各题等分或各小问数量及分值，题量也不能直接推出题号，须核对当次试卷。');
  if(parts.length===1&&/第[0-9]+题/.test(q)&&/历史|道法|政治|道德与法治/.test(q)){
    const count=parts[0][0]==='历史'?23:20;
    const number=Number(q.match(/第([0-9]+)题/)[1]);
    if(number>count)return parts[0][0]+'全卷'+count+'题。按从1连续编号，题号不会达到'+number+'。不要套用旧卷题号，实际编号须看当次试卷。';
  }
  const quantity=/分(?!钟)|时长|多长|多久|分钟|几题|多少题|几道|多少道|题数|题量|结构|占比/.test(q);
  if((schedule||method)&&parts.length===1&&!experiment&&lines.length&&!quantity)return lines.join('');
  if(!lines.length||quantity||/小问|讲解|材料|选择|笔试|总共|答题|书面|阅读|写作|作文|实验题|题型|小题|第[0-9]+题/.test(q)){
    for(const [subject] of parts){
      if(subject==='英语')lines.push(english(q));
      else if(subject==='语文')lines.push('语文满分140分。'+formats.get('语文')+'“约”表示题数可以调整，最高仍为 140 分。');
      else {
        lines.push(summaries.get(subject));
        if(subject==='物理')lines.push('笔试共16题。非选择题包括解答与计算、探究与实验、阅读与理解。');
        if(subject==='化学')lines.push('笔试共17题。非选择题包括填空、简答等。');
        if(subject==='数学'){
          lines.push('全卷25题。');
          const target=q.match(/(?:目标|拿到|想上|考到|想考|想拿|至少考|达到|冲到?)(\d{2,3})(?:分)?(?!\d)/);
          if(target&&+target[1]<=150&&/单选|(?<!非)选择/.test(q)&&/填空/.test(q)&&/都不丢分|全对|全拿|全满|一个不错|都对|满分|没有错/.test(q)){
            lines.push('若单选和填空均得满分，合计64分。达到'+target[1]+'分还需解答题至少'+Math.max(0,+target[1]-64)+'分。');
          }
        }
        if(subject==='道德与法治'||subject==='历史')lines.push('全卷'+(subject==='历史'?23:20)+'题，材料题按大题统计。');
      }
    }
  }
  return lines.join('');
}

