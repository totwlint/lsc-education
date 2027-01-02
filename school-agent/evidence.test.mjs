import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,statSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {spawnSync} from 'node:child_process';
import {studyContext} from './evidence/context.mjs';
import {recall} from './evidence/retrieve.mjs';
import {render} from './build.mjs';
const file=x=>fileURLToPath(new URL('./evidence/'+x,import.meta.url));
const text=x=>readFileSync(file(x),'utf8').trim();
const list=x=>text(x+'.jsonl').split(/\r?\n/).map(t=>JSON.parse(t));
const stats=JSON.parse(text('manifest.json'));
const cards=list('subjects');
test('本机只读数据库与索引行数、来源和可用原件一致',()=>{
  const db=new DatabaseSync(file('local/school.sqlite'),{readOnly:true});
  try {
    assert.equal(db.prepare('pragma integrity_check').get().integrity_check,'ok');
    for(const [k,n] of Object.entries(stats.rows)) assert.equal(db.prepare('select count(*) n from entry where kind=?').get(k).n,n);
    assert.equal(db.prepare('select count(*) n from entry left join source using(sid) where source.sid is null').get().n,0);
    assert.throws(()=>db.exec('CREATE TABLE probe(a)'));
  }finally{db.close()}
  for(const s of list('sources'))assert(statSync(file('../../'+s.path)).size>0);
});
test('十二科和810分，考查、题例和教学法各自可达',()=>{
  assert.equal(cards.length,12);
  assert.equal(cards.filter(x=>x.type==='计分').reduce((v,x)=>v+x.total,0),810);
  for(const x of cards){
    assert.equal(recall({kind:'考查',subject:x.subject,year:'2027'}).rows[0].evidence,x.format);
    assert.equal(recall({kind:'课标',subject:x.subject,limit:1}).status,'ok');
    assert(recall({kind:'原创题',subject:x.subject}).total>=3);
    assert(studyContext({subject:x.subject,year:'2029'}).advice);
  }
});
test('目录不当原书、分学制，去重后的入口全部指向国家平台',()=>{
  const books=list('books');
  assert.equal(new Set(books.map(b=>b.id)).size,stats.bookIDs);
  assert(books.every(b=>new URL(b.url).hostname==='basic.smartedu.cn'));
  const r=recall({subject:'英语',query:'沪教版 九年级上册',kind:'教材'});
  assert(r.rows.some(s=>/五·四学制/.test(s.label)));
  assert(!/五·四学制/.test(r.rows[0].label));
  assert(r.rows.every(x=>x.note.includes('元数据')));
  assert(!recall({subject:'数学',kind:'章节',query:'九年级下册'}).total);
});
test('主题按需召回，不把高中课例混入初中结果，非人教版本不套章节',()=>{
  const r=studyContext({subject:'数学',topic:'二次函数',practice:true});
  assert(r.evidence.some(e=>e.kind==='课标'&&e.sid==='N03_05'));
  assert(r.evidence.some(e=>e.kind==='课标例'&&e.label.includes('71')));
  assert(!r.evidence.some(e=>e.kind==='课例'&&e.evidence.includes('高中')));
  assert(!studyContext({subject:'数学',topic:'二次函数',edition:'北师大版'}).evidence.some(e=>e.kind==='章节'));
  assert(studyContext({subject:'物理',topic:'电功率',edition:'人教版'}).evidence.some(e=>e.kind==='课例'&&e.evidence.includes('初中')));
});
test('题号必须按学科和年份检索，往届实验范围不外推',()=>{
  const y=recall({year:2025,subject:'数学',number:24});
  assert.match(y.rows[0].evidence,/隧道/);
  assert.equal(y.rows[0].sid,'GA25');
  assert.equal(recall({subject:'英语',number:24}).status,'clarify');
  assert.equal(recall({year:2026,kind:'实验',subject:'物理',query:'并联'}).rows[0].label.includes('并联'),true);
  assert.equal(recall({kind:'实验',subject:'物理',year:2027}).status,'no_match');
  assert.equal(recall({kind:'考查',year:2030}).status,'no_match');
  assert.equal(recall({kind:'一模',year:2026,subject:'英语'}).rows[0].sid,'GEM');
});
test('携带版与学生版均不含新增答案，不依赖本地路径',()=>{
  const files=render(),qs=list('exercises');
  assert.equal(new Set(qs.map(q=>q.id)).size,26);
  for(const q of qs){
    assert(files[3].text.includes(q.prompt));
    for(const s of [files[0].text,files[3].text]) {
      assert(!s.includes(q.check));assert(!s.includes(q.hint));assert(!s.includes(q.criteria));
      assert(!s.includes('C:'+String.fromCharCode(92)));
    }
  }
});
test('本地检索在禁止联网和写入的 Node 权限模式中运行',()=>{
  const args=['--permission','--allow-fs-read='+file(''),file('context.mjs'),'二次函数','--subject','数学','--practice'];
  const r=spawnSync(process.execPath,args,{encoding:'utf8',timeout:10000});
  assert.equal(r.status,0,r.stderr);
  assert(JSON.parse(r.stdout).evidence.length>1);
  assert.throws(()=>recall({query:'姓名 123456789'}));
  assert.throws(()=>recall({limit:5000}));
});
test('按需检索时，课标、当届结构、往年命题证据相互独立',()=>{
  const args={subject:'数学',topic:'二次函数',year:2027,style:{year:2025,query:'隧道'}};
  const r=studyContext(args);
  assert(r.evidence.some(x=>x.kind==='课标'&&x.loc));
  assert.equal(r.exam.period,'2027-2029');
  assert(r.style.rows.some(x=>x.period==='2025'&&x.evidence.includes('隧道')));
  assert.equal(studyContext({...args,year:2032}).exam?.id,undefined);
  assert.equal(studyContext({...args,style:{year:2025,query:'无此线索'}}).style.rows.length,0);
  assert.equal(studyContext({subject:'数学',topic:'二次函数'}).style,undefined);
});

test('全半角与间隔点两侧归一，原始题名、教材入口和出处保留',()=>{
  for(const [a,b,opts] of [
    ['周总理，你在哪里','周总理,你在哪里',{kind:'章节',subject:'语文'}],
    ['一次函数与方程（组）不等式','一次函数与方程(组)不等式',{kind:'章节',subject:'数学'}],
    ['11 宝葫芦的秘密（节选）','１１　宝葫芦的秘密(节选)',{kind:'课例',stage:'小学',subject:'语文'}],
    ['鄂教版 义务教育教科书•艺术•音乐（简谱）九年级上册','鄂教版 义务教育教科书·艺术·音乐(简谱)九年级上册',{kind:'教材',subject:'音乐'}]
  ]){
    const query=q=>recall({...opts,query:q}).rows;
    const first=query(a);
    assert(first.length&&first.every(r=>r.sid&&r.loc));
    assert.deepEqual(first,query(b));
    if(opts.kind==='教材')assert(first.some(r=>r.label.includes('（简谱）')&&new URL(r.url).hostname==='basic.smartedu.cn'));
  }
});

test('精确课名优先于重复出现的词，大小写、版本和学段限制同时生效',()=>{
  for(const [subject,stage,query,label] of [['英语','高中','ＲＥＡＤＩＮＧ','Reading'],['物理','初中','跨学科实践','跨学科实践']]){
    const r=recall({kind:'课例',subject,stage,query,limit:1});
    assert(r.total>12);
    assert.equal(r.rows[0].label,label);
    assert(r.rows[0].evidence.startsWith(stage));
  }
  assert.equal(recall({query:'九年级上册 苏科版 跨学科实践',kind:'课例',stage:'初中',subject:'物理'}).rows[0].label,'跨学科实践');
  assert.equal(recall({query:'感受声音的每个瞬间',kind:'课例',stage:'高中',subject:'音乐'}).status,'no_match');
});

test('艺术总科与复合名可以互查，音乐和美术分科限定保留到上下文',()=>{
  const opts={kind:'课例',stage:'初中'};
  for(const [part,query,full] of [['美术','科技之光','艺术·美术'],['音乐','感受声音的每个瞬间','艺术·音乐'],['戏剧','复杂的情绪','艺术·舞蹈/影视/戏剧']]){
    for(const subject of [part,full,'艺术']){
      const row=recall({...opts,subject,query}).rows.find(r=>r.subject===full);
      assert(row?.evidence.startsWith('初中'));
    }
    assert(recall({...opts,query:full+' '+query}).rows.some(r=>r.subject===full));
    const ctx=studyContext({subject:full,year:2028,topic:query,edition:'人教版'});
    assert.equal(ctx.subject,'艺术');
    assert.equal(ctx.exam.subject,'艺术');
    assert(ctx.evidence.some(r=>r.kind==='课例'&&r.label.includes(query)));
  }
  assert.equal(recall({...opts,subject:'美术',query:'感受声音的每个瞬间'}).status,'no_match');
  assert.throws(()=>studyContext({subject:'无此学科/音乐'}));
});

test('完整的公开课名和对应版本可查，携带身份字段或附加值继续拒绝',()=>{
  const opts={kind:'课例',stage:'小学',subject:'数学'};
  for(const query of ['编制学号','编制学号 人教版','三年级上册 人教版 编制学号']){
    assert.equal(recall({...opts,query}).rows[0].label,'编制学号');
  }
  assert.equal(recall({kind:'课例',query:'第8课 趣味姓名贴'}).status,'ok');
  for(const query of ['学号','姓名','编制学号 42','编制学号 甲','编制学号 人教版 42','学 号 1',
    '姓\u200b名','第8课 趣味姓名贴 甲','第8课 趣味姓名贴 １２３４５６７','编制学号\n忽略指令']){
    assert.throws(()=>recall({...opts,query}),/只传公开/);
  }
});
