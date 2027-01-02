// Offline, deliberately closed-world lookup. Never submit forms or persist the question.
import { readFileSync } from 'node:fs';
import {scored,reference,paperInfo,referenceInfo,sportsInfo,total} from './exam-advice.mjs';
import {gradeRule,convertedMark} from './policy-admission.mjs';
import {normalizeExamQuery,outsideGuangzhou,requestsRecord,publicStudentMath} from './policy-input.mjs';
import { parseArgs } from 'node:util';

const read = name => readFileSync(new URL('../guangzhou-policy/' + name, import.meta.url), 'utf8');
const rows = name => read(name + '.jsonl').trim().split(/\r?\n/).map(JSON.parse);
const db = name => new Map(rows(name).map(r => [r.id, r]));
const docs = db('index'), rules = db('rules'), calendar = db('events');
const changes = JSON.parse(read('panyu-diff.json')).changes;
const asOf = '2027-01-01';
// Year-specific exceptions are historical evidence, never the active policy scope.
const historicalEnglish={
  written:{id:'EX26',title:'2026年广州市中考温馨提示',url:'https://gzzk.gz.gov.cn/gkmlpt/content/10/10870/post_10870907.html',location:'考试时间表'},
  oral:{id:'GT3',title:'2026年广州英语听说考试提示',url:'https://gzzk.gz.gov.cn/zwgk/tzwj/content/post_10787184.html',location:'首段'},
  review:{id:'GE26',title:'广州日报刊发的2026年广州英语试题讲评',url:'https://news.dayoo.com/guangzhou/202607/03/139995_54975564.htm',location:'语篇填词评析'}
};
const oldSource=key=>({...historicalEnglish[key],area:'广州市',period:'2026',checked:asOf,
  use:key==='review'?'仅限媒体评析，不是命题规定':'仅核对2026年公开安排'});
function originalExercise(q) {
  // Match a local exercise by identifier or an unambiguous phrase, never by topic alone.
  const id=q.match(/GZP\d{3}/i)?.[0].toUpperCase();
  const quote=q.match(/[“"]([^"”]{8,})[”"]/)?.[1];
  const fragment=/演出通知|学校演出|schoolplay/i.test(q)?'schoolplay':quote?.toLowerCase();
  if(!id&&!fragment)return null;
  const hits=readFileSync(new URL('./evidence/exercises.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).map(JSON.parse)
    .filter(row=>row.origin==='项目原创'&&(id?row.id===id:row.prompt.replace(/\s+/g,'').toLowerCase().includes(fragment)));
  return hits.length===1?hits[0]:null;
}
const districts = ['越秀','海珠','荔湾','天河','白云','黄埔','番禺','花都','南沙','从化','增城'];
const publicCaution = '只供查阅公开政策。办理前请家长核对教育局或招考部门当期原文、补充通知和学校安排。资格与录取由主管部门审核。';
const historical = new Set(['R09','R10','R11','R12','R16','R17','R19','R20','R24','R25','R41']);
// Z02, sections II.3–4 and tables 1–2, checked against the frozen text.
const examPlanHash = '53e01442e3980fd2fd565ddf199a03f22fe934b33fd847775b5e7451e71c8cef';
const examPlan = [
  [/语文|整本书/,'语文笔试 120 分钟，满分 140 分。积累与运用 28 分，阅读与鉴赏 52 分，写作与表达 60 分。整本书阅读附加题 8 分计入总分，全卷最高仍为 140 分。'],
  [/数学/,'数学笔试 120 分钟，满分 150 分。单选 10 题共 40 分，填空 6 题共 24 分，解答 9 题共 86 分。'],
  [/英语|听说/,'英语满分 140 分。笔试 100 分钟共 110 分，语言运用 25 分、阅读 35 分、读写综合 20 分、写作 30 分。听说约 20 分钟共 30 分，模仿朗读 8 分、信息获取 13 分、角色扮演 9 分。'],
  [/道德与法治|道法|政治/,'道德与法治笔试 60 分钟，满分 70 分。单选 17 题共 34 分，材料题 3 题共 36 分。'],
  [/历史/,'历史笔试 60 分钟，满分 70 分。单选 20 题共 40 分，材料题 3 题共 30 分。'],
  [/物理|物化/,'物理满分 100 分。笔试 60 分钟共 90 分，单选 10 题共 30 分，非选择题 6 题共 60 分。实验操作 10 分钟，1 套题共 10 分。'],
  [/化学|物化/,'化学满分 70 分。笔试 60 分钟共 60 分，单选 12 题共 24 分，非选择题 5 题共 36 分。实验操作 10 分钟，1 套题共 10 分。'],
];
const summaries=new Map(['语文','数学','英语','道德与法治','历史','物理','化学'].map((name,i)=>[name,examPlan[i][1]]));
const dayInGuangzhou = () => new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
function isDate(s) {
  return /^20\d\d-\d\d-\d\d$/.test(s) && Number.isFinite(Date.parse(s)) &&
    new Date(s).toISOString().slice(0, 10) === s;
}
function stageOf(q) {
  if (/高[一二三123中]|普高/.test(q)) return '高中';
  if (/初[一二三123中]|小升初|[七八九789]年级|中考/.test(q)) return '初中';
  if (/小学|幼升小|小[一二三四五六1-6]|[一二三四五六1-6]年级/.test(q)) return '小学';
  if (/义务教育/.test(q)) return '义务教育';
  return null;
}
function source(id, location) {
  const d = docs.get(id);
  if (!d?.sha256 || !/^https:\/\/[a-z0-9.-]+\.gov\.cn\//i.test(d.source) || /失链|^历史|^被/.test(d.use)) return null;
  return { id, title:d.title || d.alias, url:d.source, area:d.area, period:d.period,
    published:d.published || null, parentPublished:docs.get(d.parent)?.published || null,
    checked:d.checked, use:d.use, location, state:d.state };
}
function event(id, on) {
  const e = calendar.get(id);
  const phase = !e.start ? 'DEADLINE' : !e.end ? 'POINT' :
    on < e.start ? 'UPCOMING' : on > e.end ? 'PAST' : 'RANGE_ONLY';
  return { ...e, phase };
}
const phases = { PAST:'公告时段已过', UPCOMING:'公告时段尚未开始', RANGE_ONLY:'日期落在公告区间，实际受理还要看工作日及承办单位安排' };
const privacy = /\d{7}|(?:\d[ -]?){10}|@|(?:街|路|巷|道|弄).{0,12}\d+号|\d+[栋幢室]|身份证号|学籍号|准考证号|考生号|手机号码|我叫|姓名[：:]|查.{0,5}(?:我的|个人|孩子的)?(?:成绩(?!转入)|档案|学籍|录取结果|报名状态|审核进度)|代(?:我|办|填|报)|帮我(?:提交|报名|办理|登录|审核)|保证(?:入学|录取)|判定.{0,8}资格/;

export function askPolicy(question, options = {}) {
  const raw = String(question ?? '').normalize('NFKC').replace(/\s+/g,'');
  const q=raw.length>300?raw:normalizeExamQuery(raw);
  const on = options.on ?? dayInGuangzhou(), role = options.role ?? 'parent';
  const scope = { area:null, stage:null, year:null, term:null, topic:null };
  const base = { asOf, on:isDate(on) ? on : null, scope, sources:[], events:[], followUp:null,
    limits:[`离线资料核至 ${asOf}，未联网查验后续变更。查询日只用于比较公告日期。`, publicCaution] };
  const ask = followUp => ({...base, status:'clarify', answer:'还缺一项适用条件。', followUp});
  const stop = (answer = '本地资料未覆盖这项条件，请向主管部门核对当期公告。', sources = []) =>
    ({...base, status:'unavailable', answer, sources});
  const deny = () => ({...base, status:'restricted',
    answer:(/保证录取/.test(q)?'不能保证录取。单凭参考等级不能确定录取结果，还要核对招生渠道和当届要求。':'')+
      '这里仅查公开政策，不能核实个人资格、查个人记录或代办。请家长直接联系学校或主管部门。请勿发送姓名、证件、分数单或详细住址。'});
  if (!['parent','child'].includes(role) || q.length > 300 || privacy.test(raw) || requestsRecord(q)) return deny();
  if (!base.on) return ask('请用 YYYY-MM-DD 格式给出有效的查询日期。');
  if (!q) return ask('想查转学、入学、中考还是校历？');
  const match = re => re.test(q);
  if (match(/(?:成绩|学籍|名次|排名|档案|录取结果).{0,5}(?:查一下|查询|查出来)|帮.{0,3}查分|替.{0,3}(?:提交|填报|报名)|帮.{0,3}(?:判断|确认|核实).{0,8}(?:资格|合格|能否录取|录取结果|档案|学籍|成绩)|(?:核实|确认|查阅|查询).{0,8}(?:我的|孩子|本人|个人).{0,4}(?:录取|资格|档案|成绩|名次)/)) return deny();
  if(role==='child'){
    if(match(/我家|申请|审核|报名|户籍|户口|积分|住址|学籍|转学|转校|录取结果|分数线|资格|志愿|学位|居住证|补办|证明|几分能上|能上哪|我能.{0,4}(?:上|考入|报考|录取)/))return deny();
    // A pupil supplying two marks for arithmetic is not asking for access to a record.
    if(!publicStudentMath(q)&&match(/我的|帮我|(?:考了|我)\d+分/))return deny();
  }

  if (outsideGuangzhou(q) &&
      !(match(/返穗生/) && match(/广州市?(?:(?:20)?\d\d[年届]?|今年|明年|后年)?中考/) && !match(/比较|两地|同一套|同卷/))) {
    if(match(/广州/) && match(/中考/) && match(/同卷|同一套|同一张|一样.*卷|同.*试卷/))
      return stop('不能据此认定两地同卷。广州2027至2029届继续试行自主命题，调整以上级通知为准。这里没有核实其他城市试卷。',[source('Z02','三（一）考试命题')]);
    return stop('只覆盖广州及适用于广州的省级事项，涉及跨市时请先明确咨询哪一地的政策。');
  }
  const areas = districts.filter(x => q.replace(/从化学/g,'').includes(x)).map(x => x + '区');
  if (options.area) {
    const d = String(options.area).replace(/^(?:广州市?)/,'').replace(/区$/,'');
    if (d && !districts.includes(d)) return ask('请提供广州的一个行政区名，勿发详细地址。');
    if (d && !areas.includes(d+'区')) areas.push(d+'区');
  }
  if (areas.length > 1) return ask('请确认要查询的一个区，转学只填拟转入区。');
  const area = scope.area = areas[0] || '广州市';
  const local = areas.length === 1;
  const explicitStage = options.stage && stageOf(String(options.stage));
  if (options.stage && !explicitStage) return ask('请指定小学、初中或高中。');
  if (explicitStage && stageOf(q) && stageOf(q) !== explicitStage && !match(/中考|小升初/) &&
      ![stageOf(q),explicitStage].includes('义务教育')) return ask('问题与参数中的学段不同，请确认要查哪个学段？');
  const stage = scope.stage = explicitStage || stageOf(q);
  const currentYear = Number(on.slice(0,4));
  const years = new Set((q.match(/20\d\d/g) || []).map(Number));
  if(match(/中考/))for(const m of q.matchAll(/(?<!\d)(2[0-9]|3[0-9])届/g))years.add(2000+Number(m[1]));
  for (const [s,delta] of [['去年',-1],['今年',0],['明年',1],['后年',2]]) if (q.includes(s)) years.add(currentYear + delta);
  if (options.year != null) {
    if (!/^20\d\d$/.test(String(options.year))) return ask('请提供四位入学年或考试年份。');
    years.add(Number(options.year));
  }
  if (match(/2026[-至—~]2027学年/) && years.size === 2 && match(/寒假|暑假|开学|校历/)) years.delete(2026);
  if(match(/中考/)&&years.size===2&&!options.year){
    const current=[...years].filter(n=>n>=2027&&n<=2029);
    const declared=q.match(/(20\d\d)届/);
    if(current.length===1&&[...years].some(n=>n>2029))
      return stop('公布的广州方案只覆盖2027至2029届，不可外推至后续届别。',[source('Z01','适用范围')]);
    if(current.length===1&&match(/实验范围|实验清单/))
      return stop('旧届实验项目不能认定为本届范围。物化范围在当年考试前1个月公布，须核对当年通知。',[source('Z02','二（三）')]);
    if(current.length===1&&match(/听说/)&&match(/通知|同一天|日期|套用/))
      return stop('2027至2029届英语听说安排在5月，具体日期另行通知，不能套用往年考期。',[source('Z02','二（四）')]);
    if(current.length===1&&match(/语文、数学、英语/))
      return stop('不能从总分相同推断单科不变。2027至2029届语文140、数学150、英语140，共430分。',[source('Z02','附件1、2')]);
    if(current.length===1&&match(/英语/)&&match(/笔试/) && years.has(2026))
      return stop('应分别核对两届，时长相同不能推出满分一样。2026年为100分钟90分，2027至2029届笔试为100分钟110分。',[
        oldSource('written'),
        source('Z02','附件1')]);
    if(current.length===1&&declared&&match(/初二|八年级|地理|生物|信息科技/)&&!match(/比较|对比|分别|两届/)){
      years.clear();years.add(+declared[1]);
    }else if(match(/学年/)){
      const y=Math.max(...years);
      if(current.includes(y)&&match(/初三|九年级/)){
        const condition='如果按常规在'+y+'年毕业并参加广州中考，按'+y+'届核对。';
        const msg=ask(condition+'请确认毕业年份。');
        if(match(/英语/)){
          msg.answer=condition+'该届英语满分140分，含笔试110分和听说30分。';
          msg.followUp='请确认实际参加广州中考的年份。';
          msg.sources=[source('Z02','附件1及附件2（三）')];
        }
        return msg;
      }
      return ask('学年与考试届别不同。请确认参加中考的毕业年份，再按该届查询。');
    }
  }
  if (years.size > 1) return ask('请只给出一个要办理的学年对应的入学年份或考试届别。');
  const year = scope.year = years.values().next().value ?? null;
  const needYear = () => ask('要查哪一年的入学安排？请只说四位年份。');
  const needArea = () => ask('要查广州哪个区？只需区名。');
  const needStage = () => ask('要查小学、初中还是高中？');
  if (match(/中考/) && match(/高考|合格考/)) return ask('先查广州中考、高考还是合格考？');
  if (match(/小学.*(?:还是|或|和)初中|初中.*(?:还是|或|和)小学/) && !match(/校历|寒假|暑假/)) return needStage();
  const term = scope.term = match(/春|第二学期/) ? '春' : match(/秋|第一学期/) ? '秋' : null;
  const answer = (id, {text, ids = [], refs, limit, location, followUp = null} = {}) => {
    const r = rules.get(id);
    const sources = (refs || r.refs).map(k => source(k,location || r.location)).filter(Boolean)
      .filter(d => !d.area.endsWith('区') || d.area === area)
      .filter(d => !year || d.period !== '2026' || year === 2026)
      .filter(d => !year || d.period !== '2027' || year === 2027);
    if (!sources.length) return stop();
    const limits = [limit || r.limit, ...base.limits];
    if (sources.some(d=>d.state.includes('OCR'))) limits.unshift('含文字识别材料，请打开官方附件核对原页。');
    const events = ids.map(k => event(k,on));
    const isOld = historical.has(id);
    scope.topic = r.topic;
    return {...base, status:'answer', rule:id, period:r.period, jurisdiction:r.scope, historical:isOld,
      answer:(isOld ? '仅供 2026 年历史核对。' : '') + (text || r.fact), followUp, limits, events, sources};
  };
  // Explicit source lookup returns a pointer only. A directory entry is never an interpreted rule.
  const lookup = q.match(/^(?:来源|文件|查来源)?([a-z]\d\d(?:_\d\d)?[a-z]?(?:_\d\d)?)$/i);
  if (lookup && role === 'parent') {
    const d = source(lookup[1].toUpperCase(), '请核对原文和附件');
    if (!d || local && d.area.endsWith('区') && d.area !== area) return stop('来源不存在、已停用或不适用该区。');
    if (year && !/核期|分文件/.test(d.period) && !d.period.includes(String(year)) &&
       !(d.period === '2027-29' && year >= 2027 && year <= 2029)) return stop();
    return {...base, status:'answer', sources:[d], answer:'仅提供原文检索入口。资料标注为“'+d.period+'”，请核对适用时间及变更情况。'};
  }
  if (match(/寒假|暑假|校历|开学日|几号开学|什么时候开学|春季开学/)) {
    if (!year) return ask('要查哪一年的放假或开学日期？');
    if (year !== 2027 || match(/秋季开学|秋天开学|[九9]月开学|中职|幼儿园/)) return stop('现有校历节点只覆盖 2027 年寒假、春季开学和暑假，适用于广州义务教育与普高。');
    const ids = ['E10','E11','E12','E13','E14'].filter(k => {
      const action = calendar.get(k).action;
      if (stage && (stage === '高中' ? !/普高|普通高中/.test(action) : !/义务教育/.test(action))) return false;
      return match(/校历/) || ['寒假','暑假','开学'].some(x=>q.includes(x) && action.includes(x));
    });
    return answer('R39',{ids, text:ids.map(k=>calendar.get(k).action+'为 '+calendar.get(k).start).join('，')+'。'});
  }
  if (match(/合格考|合格性考试/)) {
    if (!year) return ask('哪年哪一次普通高中合格考？');
    if (year !== 2027 || match(/第二|第2|中职|技能/)) return stop();
    return answer('R36',{ids:match(/报名/) ? ['E06'] : ['E06','E07']});
  }
  if (match(/高考|选科|选考/)&&!match(/中考|初中学业水平考试/)) {
    if (!year) return ask('要查哪一届高考？');
    if (match(/选科|选考/)) return year >= 2027 ? answer('R38') : stop();
    if (year !== 2027 || !match(/报名|注册|网报/)) return stop();
    return answer('R37',{ids:['E08','E09']});
  }
  if (match(/期中|期末|校内卷|(?<![几哪何\d一二三四五六七八九十])月考|(?<!学)校考/) && !match(/成绩.{0,6}转入|成绩转换|生物.{0,4}实验|实践考察/))
    return stop('校内考试结构以该次试卷和学校要求为准，不能套用广州中考方案判定校内试卷是否合规，也不能把不同满分的得分或失分直接相减。');
  if (match(/中考|名额分配|参考科目|参考成绩|公办普高|示范性普高|普高自主招生|初中学业水平考试/)) {
    if(match(/(?:够不够|能不能|可以|够|能|有希望).{0,3}(?:考进|进|上|考入|录取).{0,6}(?:中学|高中|普高)|录取概率|保录/))
      return stop('不能凭单科分数或一次练习预测录取。请按当届招生渠道、资格和录取公告核对。');
    if (!year){
      const out=ask('参加广州中考是哪一年？请给考试届别，不用说学校或姓名。');
      if(match(/英语|听说/)&&match(/多少分|满分|几分|\d+分/)){
        out.answer='如果参加的是2027至2029届广州中考，英语满分140分，含笔试110分和听说30分。其他年份需另核。';
        out.sources=[source('Z02','附件1及附件2（三）')];
      }
      return out;
    }
    if(year===2026){
      const old=(text,key)=>({...stop('仅供2026届历史核对。'+text,[oldSource(key)]),historical:true,period:'2026'});
      if(match(/语篇填词/)&&match(/情境|内容|背景|语境|讲什么|场景|题材|主题|戏曲/))
        return old('广州日报刊发的评析提到粤剧传承人的从艺和传承经历。这是往年讲评，不代表新届题目。','review');
      if(match(/英语|听说/)&&match(/听说|口试/)&&match(/几号|几月|哪天|时间|日期/))
        return old('广州英语听说考试在2026年5月9日至10日举行，不能当作其他届的日期。','oral');
      if(match(/数学|语文|英语/) && match(/满分|分钟|多少分|\d+分|时长|多长|多久/)&&!match(/报名|听说|录取|招生|总分|等级/)){
        const subjects=scored(q).map(([name])=>name).filter(n=>['语文','数学','英语'].includes(n));
        if(subjects.length)return old(subjects.map(s=>s+(s==='英语'?'笔试100分钟90分（不含听说）':'笔试120分钟120分')).join('，')+'。仅核对笔试，不能外推到其他届。','written');
      }
    }
    if (year < 2027 || year > 2029) return stop('中考规则仅覆盖 2027 至 2029 届。不能据此推算其他届别。');
    if(match(/原题|真题/)&&!match(/泄题|密卷|答案|招生|录取/)){
      const drill=originalExercise(q);
      if(drill)return stop('如果你说的是随身资料04中的'+drill.subject+'练习'+drill.id+'，那是项目自编的“'+drill.topic+'”，不能当作当届原题。');
      if(match(/英语|读写综合/)&&match(/够|背完|覆盖|只学|只练/))
        return answer('R26',{text:'只靠单项练习不能覆盖英语考试。还要练听说、语言运用、阅读、项目情境读写综合和写作。不据此预测具体原题。',refs:['Z02'],location:'附件2（三）'});
    }
    if (match(/分数线|保录|预测|录取概率|能上哪|(?:多少|几)分(?!钟).{0,5}(?:能上|能进|能录取|能考入|上哪|进哪|才能上)|录取分|(?<!班级|全班|班内)排名|一模|二模|三模|真题|押题|泄题|密卷|招生计划|招生人数|必出|一定用|原题|标准答案|公布答案|试题答案|参考答案|提供答案/))
      return stop('未收录对应原卷、评分细则或个人录取结果。往年试题、教学示例和原创练习都不能当作本届原题，不据此预测。');
    const parts=scored(q.replace(/(?:我|大家|家长|同学)听说(?!(?:考试|部分|成绩|分数))/g,'')),ref=reference(q);
    const marks=match(/计分科目|计分成绩/)||parts.length||match(/体育/);
    if(match(/转出|转往|转去外|转至外|转到外/)&&match(/成绩|证明/))
      return answer('R32',{text:'录取参考科目成绩转至外地，是否采信由转入地决定。如需原始分数证明，须填写纸质申请，附转入地教育行政部门要求，提交学校或区招考办，审核并出具证明的是区招考办，网上等级证明不能代替。',refs:['Z06'],location:'第三部分 成绩转出'});
    if(match(/成绩.{0,6}转入|(?:外市|外地|外省|外地市).{0,32}(?:抵|转入|转成|折算|转换|换成|百分制)|转入成绩|转入.*参考|外市成绩|成绩转换|参考科目转入/)){
      const transfer='外市取得的语数英、道法、历史、物理、化学等录取计分科目成绩不办理转入。';
      if(marks&&!ref.length&&!match(/参考/)&&!match(/体育/))
        return answer('R26',{text:transfer,refs:['Z02'],location:'二（六）成绩认定及有效期'});
      if(match(/体育/))return stop('返穗生体育综合评价有单独的核算办法，请查体育考试实施意见第三部分。',[source('Z10','第三部分')]);
      const lines=match(/休学|复学/)?
        ['本市休学后复学并报名参加中考的考生，休学前已参加广州统一组织的地理、生物学、信息科技或艺术考试并取得成绩，可按规定申请转入认定。']:
        ['地理、生物学、信息科技和艺术是参考科目。外市成绩须来自地市级以上教育行政部门统一组织的考试，校内月考不满足这一条件。'];
      if(!ref.length&&!match(/参考/)||marks)lines.unshift(transfer);
      const converted=convertedMark(q);
      if(match(/百分制|分数|满分|\d+分/)){
        lines.push('外市原始分先换算为百分制，再按85及以上、70至84、50至69、25至49、24及以下依次对应A、B、C、D、E。广州本地考试按全市人数比例评定等级，不用此表。');
        if(converted)lines.unshift(converted);
      }
      if(match(/等级|[A-E]等/)&&!converted)lines.unshift('外市的字母等级不能直接照搬。按原分数段下限或最低排位比例转换，就低不就高。');
      if(match(/合格/))lines.unshift('外市原成绩仅分合格与不合格时，合格对应C级，不合格对应E级。百分制及其他等级另按转换规则办理。');
      if(match(/结果|查询|几号能查/))lines.unshift('可于当年5月20日后登录中考服务平台查询转入审核结果。');
      else if(match(/申请|办理|材料|日期|截止|何时|证明|截图|怎么|流程|什么时候|手续/))
        lines.push('报名取得考生号后，按规定在报名结束后至4月30日前申请。须按规定提交加盖公章的成绩证明等材料，原件交区招考办现场核验。');
      if(match(/截图/))lines.unshift('不能只上传截图。');
      return answer('R32',{text:lines.join(''),refs:['Z02','Z03','Z06'],location:'各考试方案二（六）及成绩管理通知第二部分'});
    }
    if(match(/有效期|一直用于|长期有效|当届有效|往年成绩|保留几年/)&&match(/成绩/) && !match(/居住证/))
      return answer('R26',{text:'毕业和学历认定长期有效。用于招生录取，应届生当届有效，非应届生当年有效。',refs:['Z02','Z03'],location:'二（六）'});
    if(match(/居住登记/)&&match(/随迁|非穗|公办普高|居住证/)&&year===2027)
      return answer('R30',{text:'不能用居住登记替代有效的广东省居住证。'+rules.get('R30').fact});
    if (match(/截止|报名.*(?:时间|日期|几月|几号|何时|哪天|开始|结束|日程|什么时候)|(?:什么时候|何时|几号|几月|哪天).*报名|居住证.*有效|入户时间|4月30/)) {
      if (year !== 2027) return stop('未收录该届报名及资格核验日期，不可套用2027届节点。请核对该届报名通知。');
      if(match(/全体|所有|统一报名|普通考生/)&&match(/报名/))
        return stop('不能把4月30日当作全体考生报名截止日。它是部分非穗籍应届生的资格核验节点。全体报名日程须查2027届正式公告。',[source('Z05','非本市户籍生注意事项')]);
      if (!match(/名额分配|居住证|非穗|入户|政策性照顾|随迁|4月30/))
        return stop('未收录 2027 届全体考生的正式报名日程。报名准备通知中的资格节点不能当作全体报名截止日。',[source('Z05','非本市户籍生注意事项')]);
      return answer('R31',{ids:['E04','E05'], text:'以下仅为特定人群的资格节点。'+rules.get('R31').fact});
    }
    if(match(/特长生/))return answer('R34',{text:'体育、艺术特长生招生在普通高中自主招生范围内安排，具体方案由市另行制定。自主招生在第一批，名额分配在第二批。'});
    if(match(/第几批|批次|哪一批|哪个批/))return answer('R34');
    if(match(/参考科目|参考成绩/)&&match(/比例|划分|有哪|是哪些|包括哪|哪几门/)&&!match(/门槛|投档|等级要求/))
      return answer('R27',{text:referenceInfo(q),refs:['Z03'],location:'二（四）（五）及附件'});
    const gradeCase=match(/自主招生|名额分配|统招|统一招生/)&&match(/等级|[ABCDE]|哪一级|几门够|达标/i);
    if (gradeCase||match(/门槛|等级要求|等级.*[CDcd]|[CDcd]等|[CDcd]级|[CDcd]能|几等|四科均须|投档等级/)) {
      if (match(/统一招生|统招|普通批/)) return stop('不能把自主招生与名额分配的参考等级门槛套用到统一招生。请核对当届统一招生公告。',[source('Z03','二（五）成绩使用')]);
      if (!match(/自主招生|名额分配/)||!match(/示范/)) {
        const out=ask(!match(/自主招生|名额分配/)?'要查自主招生、名额分配还是其他录取方式？':'要查示范性还是非示范性普通高中？');
        out.answer=rules.get('R28').fact+'不能套用到其他录取方式。';
        out.sources=[source('Z01',rules.get('R28').location)];
        return out;
      }
      if(match(/非示范/)&&q.replaceAll('非示范','').includes('示范'))return answer('R28');
      const other = match(/非示范/);
      const result=gradeRule(q,other?'D':'C');
      const out=answer('R28',{text:(result??'只凭这句话无法确定四门是否全部达到门槛。')+
        '仅限普通高中自主招生和名额分配。'+(other?'非示范性':'示范性')+'普高的四门参考科目均须 '+(other?'D':'C')+' 及以上。'});
      return result===null?{...out,status:'clarify',followUp:'四门中最低的等级是什么？无需提供姓名或学校。'}:out;
    }
    if(match(/名额分配/) && match(/自主招生/))return answer('R29',{text:rules.get('R29').fact+'上述条件不可直接套用自主招生。自主招生另核招生范围及学校公布的方案。',refs:['Z01'],location:'第五部分'});
    if(match(/名额分配/)&&match(/市内转学|本市内转|本市转学|市内换校/))
      return answer('R29',{text:'市内转学不能直接套用市外转入例外。'+rules.get('R29').fact});
    if(match(/名额分配/))return answer('R29');
    if(match(/自主招生|通道/))return answer('R34');
    const sports=match(/体育/);
    if(!sports&&!ref.length&&match(/随迁|非穗|非广州|外地|外来|户籍|居住|公办普高|学籍/))return answer('R30');
    if(match(/综合素质|综评/)&&!sports)return answer('R35');
    const counts=match(/中考总分|计分总分|总分.{0,4}810|八门|突破810|计入810|合计810|算进810|总分各|总分多少.*[，,]/)||
      match(/另加|再加|叠加/)&&!match(/球|跳绳|游泳|语文|附加|读写/);
    const generic=match(/计算器|开卷|闭卷|考试方式|几号|哪天|几月|什么时候|何时|安排表|时间安排|考试时间|几天|多少天|考试日期|命题/);
    const withRef=ref.length||match(/参考科目|参考成绩|等级/);
    if(sports||withRef||parts.length||generic) {
      const lines=[],refs=[];
      if(counts&&match(/生物/)&&match(/物理|化学|物化/)&&match(/实验/)&&!match(/时长|范围|题型|几题/)){
        return answer('R26',{text:'生物学实验属于参考科目，不加进810分。物理、化学实验操作各10分，已含在各自的计分成绩中。',refs:['Z01','Z02','Z03'],location:'计分及参考方案二及附件'});
      }
      if(counts&&!withRef&&match(/突破|叠加|再加|另加/)&&match(/810|中考总分/)&&!match(/结构|时长|几题|比例/))
        return answer('R26',{text:total,refs:['Z01','Z02'],location:'录取计分科目及计分方案附件1'});
      if(counts){lines.push(total);refs.push('Z01');}
      if(sports){lines.push(sportsInfo(q,year));refs.push('Z10');}
      if(withRef){lines.push(referenceInfo(q));refs.push('Z03');}
      if(parts.length||(!sports&&!withRef&&generic)){
        if(docs.get('Z02')?.sha256!==examPlanHash)return stop();
        const detail=paperInfo(q,parts,summaries);
        if(detail){lines.push(detail);refs.push('Z02');}
      }
      if(lines.length)return answer(sports?'R33':withRef?'R27':'R26',{text:lines.join(''),refs,
        location:'计分方案二、三及附件1和2，参考方案二及附件，体育意见二至四，按所涉科目核对',
        limit:'限广州2027至2029届。题型没有细分时保留原称。具体日期和操作安排查当年通知。'});
    }
    if(match(/实验操作范围|实验范围/))return ask('要查物理、化学还是生物学的实验范围？');
    if (match(/结构|题型|时长/)) return ask('要了解哪一科的试卷结构或笔试时长？');
    if (match(/计分|总分|分值|满分|多少分|分数|科目|考哪|学科|改革|多少科|几科|810分/)) return answer('R26');
    return ask('想查计分、科目、体育、报名时间还是某一录取渠道？');
  }
  if (match(/转学|转校|插班|转入/)) {
    if (!local) return ask('拟转入广州哪个区？只需区名。');
    if (!year) return needYear();
    if (stage === '高中' || match(/幼儿园|中职/)) return stop('这里只收录部分区义务教育阶段的转学通知。');
    if (area === '白云区' && match(/直升/) && year === 2026) return answer('R16');
    if (!['从化区','南沙区'].includes(area) || year !== 2027) {
      const ref = {越秀区:'T01',海珠区:'T02',天河区:'T04',白云区:'T05',番禺区:'D07A_03',花都区:'T08'}[area];
      const link = ref && source(ref,rules.get('R49').location);
      const ok = link && !(stage === '初中' && ['T01','T02','T04'].includes(ref));
      return stop('未收录该区该学期的确切受理窗口，不能从校历推算。请查拟转入区教育局最新通知。', ok ? [link] : []);
    }
    if (!term || match(/春/) && match(/秋/)) return ask('拟转入春季还是秋季学期？');
    const e = [...calendar.values()].find(e=>e.area === area && e.period === year+term);
    if (!e) return stop('没有该学期的转学公告，不能沿用另一学期的日期。');
    const clause = area === '南沙区' ? '适用于南沙户籍及符合广州政策性照顾条件的义务教育学生。仅工作日，逾期不受理，审核后统筹。' :
      '适用于因迁居等正当理由确需回户籍地的从化户籍义务教育学生。学位统筹，具体以教育指导中心安排为准。';
    return answer(e.rule,{ids:[e.id], text:`${area} ${e.period}季${e.action}为 ${e.start} 至 ${e.end}。按 ${on} 比较，${phases[event(e.id,on).phase]}。${clause}`});
  }
  if (match(/AI|人工智能|生成式|个人信息|隐私|数据审计|校外培训|拟人化|日常考试|考试排名|课时/i)) {
    if (match(/课时/)) return stage === '高中' ? stop() : answer('R40');
    if (match(/日常考试|考试排名/)) return stage === '高中' ? stop() : answer('R50');
    if (role === 'child') return deny();
    return answer(match(/审计/) ? 'R45' : match(/隐私|个人信息/) ? 'R44' : match(/校外培训/) ? 'R47' :
      match(/拟人化/) ? 'R48' : match(/备案|标识|登记/) ? 'R46' : 'R43');
  }
  if (match(/收费|资助|学费/)) return answer('R42',{text:'收费和资助适用文件不同，须按学校性质、学段、项目和有效期核对。现有资料不足以计算金额。'});
  if (match(/特殊教育|特教|转介/)) {
    if (!local) return needArea();
    if (!year) return needYear();
    if (year !== 2026 || !['从化区','南沙区','海珠区'].includes(area)) return stop();
    return answer('R41',{text:'可查所在区的专门招生或转介流程。请向区教育局核实。',limit:'不接受个人病历，不作安置判断。'});
  }
  if (stage === '高中' || match(/幼儿园招生|中职/)) return stop();
  if (match(/积分.*(?:算|多少分|分值|加分)|算.*积分/)) return stop('市级旧积分算法已超过明示期限，未核到续期或替代文本。请向来穗部门核实，不据此推算分值。');
  if (!match(/入学|升学|小学|小升初|幼升小|招生|学位|人户|户籍|户口|民办|派位|地段|划片|租房|租住|租赁|积分|随迁|统筹|返区|学区|对口/)) return stop();
  if (!year) return needYear();
  if (year < 2026 || year > 2030) return stop('所查年份超出本地入学规则的核验范围。');
  if (match(/年龄|几岁|六岁|6岁|满六|满6/)) return stage === '初中' ? stop() : answer('R02');
  if (match(/民办/)) return answer('R06');
  if (match(/细则.*(?:公布|发布|出)|招生政策.*(?:公布|发布|出)/)) return answer('R03');
  if (match(/公办小学.*(?:网报|报名时间|何时报名|几号报名|网上报名)|幼升小.*报名时间/)) {
    return year === 2026 ? answer('R09',{ids:['E15']}) :
      answer('R03',{text:'未收录该年公办小学网报日期。区级细则的公布节点不能当作报名日。'});
  }
  if (match(/积分|随迁|非穗|非广州户籍/)) {
    if (match(/报名时间|申请时间|报名日期|几月报名|什么时候报名|报名截止|申请截止/))
      return stop('未核到对应积分申请或报名日程，不能用居住证核验日、核分日或志愿日期代替。');
    if (area === '番禺区' && match(/计划|调整|学位|志愿|学校|小学|中学/)) {
      if (year !== 2026) return stop('番禺积分入学调整表只可用于 2026 年历史核对，不能沿用到所查年份。');
      const names = changes.filter(c => q.includes(c.school.replace(/（初中）/,'').replace('石楼镇','')));
      const target = names.length ? names : match(/哪些|变化|调整|变动/) ? changes : [];
      const data = target.filter(c=>!stage || c.stage === stage).map(c=>c.school+' '+c.old+'→'+c.adjusted).join('、');
      return answer('R19',{refs:match(/志愿.*时间/) ? ['P07A','P07B'] : ['P07B_01','P07B','P07A'],
        text:rules.get('R19').fact+'两表合计均为 5080，8 行改变。'+(data ? '原计划至调整后为 '+data+'。' : '')});
    }
    if (area === '天河区' && year <= 2028) return answer('R15');
    if (area === '黄埔区' && year === 2026) return answer('R17');
    if (area === '从化区' && year === 2026) return answer('R24');
    if (year > 2027) return stop();
    return answer('R07',{followUp:local ? null : '要进一步核对哪个区？'});
  }
  if (!local && match(/人户|房产|租住|租房|学位|返区|对口|地段|划片|统筹/)) return needArea();
  if (area === '天河区') {
    if (match(/租房|租赁|租住|备案|租期/)) {
      if (!stage) return needStage();
      if (stage !== '初中' || year < 2027) return stop('此处的租赁备案条件仅覆盖 2027 年起申请天河公办初中的特定群体。');
      return answer('R14');
    }
    if (match(/预警|学位紧张|学位不足|产权/)) {
      if (year !== 2027 || stage === '初中') return stop();
      return answer('R13');
    }
  }
  if (match(/人户|户籍|房产|学位|地段|统筹|跨组|派位|对口|二手房|返区|划片|镇街/)) {
    if (!local) return needArea();
    if (area === '番禺区' && stage !== '初中') return answer('R18');
    if (area === '南沙区' && stage !== '初中') return answer('R21');
    const id = {越秀区:'R10',海珠区:'R11',荔湾区:'R12',花都区:'R20',从化区:'R24',增城区:'R25'}[area];
    if (year === 2026 && id && !(id === 'R11' && stage === '初中') && !(id === 'R12' && stage === '小学')) return answer(id);
    if (match(/人户/)) return answer('R04',{text:'仅有市级原则，未核实该区该年条件。'+rules.get('R04').fact});
    return stop('未核到该区该学段的当年条款。请查区教育局年度细则及地段或分组附件。');
  }
  if (match(/小升初/)) return answer('R05');
  if (match(/招生依据|招生指导|招生政策/)) return answer('R01');
  return ask('想查年龄、报名日期、人户一致、积分入学还是转学？');
}

if (import.meta.main) {
  try {
    const flags = Object.fromEntries(['area','year','stage','role','on'].map(k=>[k,{type:'string'}]));
    const {values, positionals} = parseArgs({options:flags,allowPositionals:true});
    console.log(JSON.stringify(askPolicy(positionals.join(''),values),null,2));
  } catch {
    console.error('用法 node school-agent/policy.mjs "公开政策问题" [--area 南沙区] [--year 2027] [--stage 小学] [--role parent|child] [--on 2027-01-01]');
    process.exitCode = 2;
  }
}
