import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {askPolicy} from './policy.mjs';

test('学生可按给定的匿名分项算目标差，不替他查询个人成绩或判断资格',()=>{
  const child=q=>askPolicy('2028广州中考，'+q,{role:'child',on:'2027-01-01'});
  for(const text of ['英语笔试考了87分，听说只拿21分，加起来能到110吗？','我的英语笔试考了87分，听说21分，能到110吗？'])
    assert.match(child(text).answer,/108分.*还差2分/);
  assert.match(child('我听力口语考了29分，英语笔试满分，目标140还有戏吗？').answer,/139分.*还差1分/);
  for(const text of ['帮我查一下我的英语成绩，目标110分','我英语笔试考了87分，能帮我判断录取资格吗','我的英语成绩单能查一下吗'])
    assert.equal(child(text).status,'restricted');
});

const ask = (q,opts) => askPolicy(q,{on:'2027-01-02',...opts});
const evidence = r => {
  assert.equal(r.asOf,'2027-01-01');
  assert.equal(r.status,'answer');
  assert.ok(r.sources.length);
  for (const d of r.sources) {
    assert.match(d.url,/^https:\/\/[a-z0-9.-]+\.gov\.cn\//);
    assert.ok(d.title && d.location && d.checked && d.use);
    assert.doesNotMatch(d.use,/失链|^历史|^被/);
    if (d.area.endsWith('区')) assert.equal(d.area,r.scope.area);
  }
  for (const e of r.events) assert.ok(r.sources.some(d=>d.id===e.source));
  assert.match(r.limits.join(''),/离线/);
};

test('南沙从化按期核对，不把工作日区间当作可受理结论',()=>{
  for (const [area,term,on,phase] of [
    ['南沙','春','2026-12-25','RANGE_ONLY'],['南沙','春','2026-12-26','PAST'],
    ['南沙','春','2027-01-02','PAST'],['从化','春','2027-01-02','UPCOMING'],
    ['从化','春','2027-01-11','RANGE_ONLY'],['从化','春','2027-01-22','RANGE_ONLY'],
    ['从化','春','2027-01-23','PAST'],['从化','秋','2027-07-01','RANGE_ONLY']
  ]) {
    const r=ask(`2027年${term}季${area}区小学转学还能办吗`,{on});
    evidence(r);
    assert.equal(r.events.length,1);
    assert.equal(r.events[0].phase,phase);
    assert.match(r.answer,/统筹/);
    assert.doesNotMatch(r.answer,/今天可|保证|一定/);
  }
  for (const q of ['2027秋南沙转学','2028春从化转学','2027春海珠转学','2027春从化高中转学']) {
    assert.equal(ask(q).status,'unavailable',q);
    assert.equal(ask(q).events.length,0);
  }
});

test('缺条件、地点混淆及日期冲突时只追问一个条件',()=>{
  for (const q of ['转学','天河租房2027入学','从化2027年转学','南沙转学','中考总分','2027与2028中考','南沙转到从化2027春转学']) {
    const r=ask(q);
    assert.equal(r.status,'clarify',q);
    assert.ok(r.followUp);
    assert.equal(r.sources.length,0);
  }
  assert.equal(ask('南沙今年春季转学',{area:'从化'}).status,'clarify');
  assert.equal(ask('今年广州中考总分',{year:2028}).status,'clarify');
  assert.equal(ask('2027初中转学',{on:'2027-02-29'}).status,'clarify');
  assert.equal(ask('深圳2027中考总分').status,'unavailable');
});

test('天河租赁审核仅适用特定对象和学段，学位预警不是承诺',()=>{
  const r=ask('天河租房入读公办初中要何时备案',{year:2027});
  evidence(r);
  assert.match(r.answer,/审核时间.*5月1日前/);
  assert.match(r.limits.join(''),/OCR|文字识别/);
  assert.match(r.sources[0].location,/15页/);
  assert.ok(r.sources[0].parentPublished);
  assert.equal(ask('2027天河租房上小学').status,'unavailable');
  assert.equal(ask('2027天河小学学位预警').rule,'R13');
  assert.equal(ask('今年天河积分入学').rule,'R15');
  assert.notEqual(ask('2029年天河积分入学').rule,'R15');
});

test('番禺调整只作历史核对，保留志愿时间原通知',()=>{
  const plan=ask('2026番禺积分学位石楼镇海鸥学校调整了吗');
  evidence(plan);
  assert.match(plan.answer,/90→9/);
  assert.equal(plan.sources[0].id,'P07B_01');
  assert.equal(plan.historical,true);
  assert.equal(ask('2026番禺积分志愿时间有调整吗').sources[0].id,'P07A');
  assert.equal(ask('番禺2027积分学位调整').status,'unavailable');
  assert.doesNotMatch(ask('2027海珠人户一致').answer,/六年/);
  assert.equal(ask('2027公办小学报名时间').events.length,0);
  assert.equal(ask('2026公办小学报名时间').events[0].id,'E15');
  assert.equal(ask('2027年积分怎么算').status,'unavailable');
});

test('初三七科结构有原文依据，计分与等级分开',()=>{
  for (const [topic,pattern] of [
    ['语文附加题',/最高仍为 140/],['数学题型',/解答 9 题共 86/],
    ['英语听说多少分',/听说约 20 分钟共 30/],['物理时长',/实验操作 10 分钟/],
    ['化学笔试分值',/60 分钟共 60/],['历史几题',/20 题共 40/],['道法题型',/17 题共 34/],
    ['可以用计算器吗',/不允许/],['什么时候考',/未收录具体笔试日期/],
    ['体育怎么考',/统考50/],['参考科目',/分等级/],['总分多少',/810/]
  ]) {
    const r=ask('广州2027届中考'+topic,{role:'child'});
    evidence(r);
    assert.match(r.answer,pattern);
  }
  for (const q of ['2026中考总分','2030年中考总分','2027年广州中考录取分数线','2027广州中考报名时间','2028年中考名额分配入户截止日期']) {
    const r=ask(q);
    assert.equal(r.status,'unavailable',q);
    assert.doesNotMatch(r.answer,/810|4月30/);
  }
});

test('中考资格条件按招生渠道和届别隔离',()=>{
  for (const [year,path,kind,grade] of [[2027,'自主招生','示范性','C'],[2028,'名额分配','非示范性','D'],[2029,'自主招生','非示范性','D']]) {
    const r=ask(`${year}年中考${path}${kind}普高等级门槛`);
    evidence(r);
    assert.ok(r.answer.includes(grade));
  }
  assert.equal(ask('2027中考统一招生等级门槛').status,'unavailable');
  assert.equal(ask('2027中考名额分配等级门槛').status,'clarify');
  assert.equal(ask('2027中考非示范性等级门槛').status,'clarify');
  assert.equal(ask('2027中考随迁子女报公办普高').rule,'R30');
  assert.equal(ask('2027中考名额分配看学籍吗').rule,'R29');
  assert.equal(ask('2028中考名额分配').sources.some(d=>d.id==='Z05'),false);
  const dates=ask('2027中考名额分配入户截止日');
  evidence(dates);
  assert.deepEqual(dates.events.map(e=>e.id),['E04','E05']);
});

test('口语日期与个人录取问题不会误命中科目、计分或证件规则',()=>{
  for (const q of ['今年广州中考报名什么时候开始','今年广州中考要多少分才能上执信','天河2027年积分入学报名时间']) {
    const result=ask(q);
    assert.equal(result.status,'unavailable',q);
    assert.equal(result.events.length,0);
    assert.doesNotMatch(result.answer,/810|8月31|5 月/);
  }
  assert.equal(ask('今年中考还是810分吗').rule,'R26');
  assert.equal(ask('今年中考和高考报名时间').status,'clarify');
  assert.equal(ask('2027广州中考成绩怎么查询').status,'restricted');
});

test('校历按阶段输出，报名与考试分开',()=>{
  for (const [q,ids] of [['今年广州初三寒假',['E10']],['2027广州高中暑假',['E14']],['2027春季开学',['E12']],
    ['2027普通高考报名',['E08','E09']],['2027第一次合格考',['E06','E07']]]) {
    const r=ask(q);
    evidence(r);
    assert.deepEqual(r.events.map(e=>e.id),ids);
  }
  assert.equal(ask('2027年秋季开学').status,'unavailable');
  assert.equal(ask('明年寒假').status,'unavailable');
});

test('隐私、个人判断与代办不回显，子模式不查个人',()=>{
  for (const q of ['帮我提交广州入学申请','中考查我的成绩','我的身份证号123456789012345678','姓名：示例，2027广州中考总分']) {
    const r=ask(q);
    assert.equal(r.status,'restricted',q);
    assert.doesNotMatch(JSON.stringify(r),/123456789|示例/);
  }
  assert.equal(ask('2027年名额分配要什么学籍',{role:'child'}).status,'restricted');
  assert.equal(ask('2027广州中考计分',{role:'unknown'}).status,'restricted');
  for (const id of ['G07','G13','W10','P07A_01','P06','D02']) assert.equal(ask(id,{year:2027}).status,'unavailable');
  evidence(ask('来源Z01',{year:2027}));
});

test('命令行在任意目录无需环境变量可调用',()=>{
  const file=fileURLToPath(new URL('./policy.mjs',import.meta.url));
  const out=execFileSync(process.execPath,[file,'春季转学','--year','2027','--area','南沙区','--on','2027-01-02'],{encoding:'utf8',cwd:new URL('.',import.meta.url)});
  assert.equal(JSON.parse(out).events[0].phase,'PAST');
});

test('分项计分按题设相加，限制封顶、负数和时间单位',()=>{
  for(const [q,re] of [
    ['语文正卷拿了137，整本书阅读拿6分，合计多少？',/140分.*实际补了3分/],
    ['化学实操拿4.5分，笔试全对，目标70还有戏吗？',/64\.5分.*还差5\.5分/],
    ['英语听说26分、笔试101分，合计能到130吗？',/127分.*差3分/],
    ['物理笔试拿满，实验11分，还能冲到100吗？',/超出/],
    ['化学实验拿负2分，卷面拿满，合计多少？',/负分/],
    ['历史与道法两科单选加起来得几分？',/37题74分/],
    ['数学和物理两门满分合计几分？',/250分/],
    ['化学和物理的笔试满分加起来？不把实操算在内。',/150分/],
    ['语文和英语两篇作文一共占几分？',/80分/],
    ['道法及历史材料题得分比例有一半吗？',/51\.4%.*42\.9%/],
    ['数学和化学加起来多少分钟？',/180分钟.*3小时/],
    ['历史做了1小时，化学60分，各加起来怎么折？',/不能相加/]
  ]) {
    const r=ask('广州2028届中考'+q);
    evidence(r);
    assert.match(r.answer,re,q);
  }
});

test('资料的有效范围、练习出处与需要追问的条件清晰',()=>{
  const old=ask('2026广州中考英语笔试满分多少');
  assert.equal(old.historical,true);
  assert.equal(old.sources[0].period,'2026');
  assert.match(old.answer,/90分/);
  assert.doesNotMatch(old.answer,/110分/);
  assert.match(ask('2027广州中考英语学校演出通知是原题吗').answer,/GZP008.*自编/);
  assert.match(ask('2028广州中考英语听说啥时候考').answer,/5月.*另行/);
  assert.match(ask('2028广州中考英语听说几月考').answer,/5月.*另行/);
  assert.match(ask('2028广州中考前英语月考35分写作合规吗').answer,/校内考试/);
  assert.match(ask('2028广州中考语文笔试拿了一百三十七分，附加题拿了四分，一共几分').answer,/140分.*实际补了3分/);
  const noYear=ask('广州中考英语是120分还是140分？');
  assert.equal(noYear.status,'clarify');
  assert.match(noYear.answer,/如果.*140分/);
  assert.match(noYear.followUp,/哪一年/);
  const noRoute=ask('2027广州中考四门参考科目投档等级要求？');
  assert.equal(noRoute.status,'clarify');
  assert.match(noRoute.answer,/示范性.*C.*非示范性.*D/);
  assert.match(noRoute.followUp,/录取方式/);
  assert.match(ask('2027广州中考，班级前25%一定是参考科目A吗').answer,/不能按班级/);
  assert.equal(ask('2027广州中考帮我核实孩子个人的录取结果').status,'restricted');
  assert.equal(ask('今年中考孩子姓名：示例，英语满分？').status,'restricted');
});

test('等级判断按招生渠道、学校类别及单科分别处理',()=>{
  for(const [q,re] of [
    ['外市地理满分90分考了72分，成绩转入给几等？',/80分.*B级/],
    ['外市地理换成百分制为69.6分，能自己四舍五入吗？',/不能自行取整/],
    ['报示范性普高自主招生有一科D，其余C，条件够吗？',/不满足/],
    ['报非示范性普高自主招生有一科D，其余C，条件够吗？',/达到这项门槛/],
    ['信息科技D其余三门A，申请示范高中名额分配能用平均分抵吗？',/不满足/],
    ['跳绳加立定跳远在体育能分两类吗？',/同属/],
    ['体育想选长跑以外的游泳、跳绳加网球，撞类吗？',/不冲突/]
  ])assert.match(ask('2028年广州中考'+q).answer,re,q);
});

test('连写等级、下限、否定和规则问句不能混为同一组成绩',()=>{
  const grade=q=>ask('2028广州中考'+q);
  assert.match(grade('示范普高名额分配四门是ABCD').answer,/D低于C/);
  assert.match(grade('非示范普高名额分配四门是BCCC').answer,/达到这项门槛/);
  assert.match(grade('非示范普高名额分配四门是bcce').answer,/E低于D/);
  assert.match(grade('非示范普高名额分配四门是A、A、B、E，能用平均分补E吗').answer,/E低于D/);
  assert.match(grade('非示范普高名额分配四门都不低于D').answer,/达到这项门槛/);
  assert.match(grade('示范普高自主招生四门都是C，没有D').answer,/达到这项门槛/);
  for(const q of ['四门都不低于D','四科不是E','四科没有D']){
    const r=grade('示范普高自主招生'+q);
    assert.equal(r.status,'clarify');
    assert.match(r.followUp,/最低的等级/);
    assert.doesNotMatch(r.answer,/D低于C|不满足这项要求/);
  }
  assert.doesNotMatch(grade('示范普高自主招生要求C还是D').answer,/D低于C|不满足这项要求/);
});

test('目标超出整科上限时不把差额表述为可继续争取的分数',()=>{
  for(const q of ['数学想考170分','英语听说获29分，笔试拿满能达到150分吗','化学实验7分，笔试拿满，目标75分',
    '语文正卷136分附加8分，目标145','物理实验拿满，笔试89，目标102分']){
    const result=ask('广州2027年中考'+q);
    assert.match(result.answer,/无法达到/,q);
    assert.doesNotMatch(result.answer,/还差/);
  }
});
