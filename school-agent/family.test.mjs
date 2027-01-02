import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync,existsSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {openFamily} from './family/conversation.mjs';
import {configuredModel} from './family/explain.mjs';
import {enroll,guardian} from './profile/store.mjs';
import {subjects,exercises} from './family/knowledge.mjs';
const d='2027-01-01',tomorrow='2027-01-02';
const send=async(c,q)=>(await c.send(q)).reply;
function setup(t){
  const temp=mkdtempSync(join(tmpdir(),'edu-home-case-')),directory=join(temp,'private');
  const access={directory,alias:'A',secret:randomUUID(),studentSecret:randomUUID(),
    guardianConsent:true,studentAgrees:true,today:d};
  const clients=[];
  t.after(()=>{for(const s of clients)s.close();rmSync(temp,{recursive:true,force:true})});
  const add=x=>{clients.push(x);return x};
  return {access,read:()=>add(guardian(access)),
    start:(role='guest',extra={})=>add(openFamily({role,clock:()=>d,confirmStudy:true,access,seed:11,...extra}))};
}
test('插问计分、补年份、检索与多科排程均不消耗题次，继续时重显原题',async t=>{
  const f=setup(t),s=f.start();
  const q=await send(s,'练英语');
  assert.match(await send(s,'语篇填词不是10分吗？'),/届/);
  assert.match(await send(s,'2027届'),/不能把10分/);
  assert.match(await send(s,'查2025数学第24题评析'),/第24题/);
  assert.match(await send(s,'查英语沪教版九年级上册教材'),/沪教版/);
  assert.match(await send(s,'今晚有25分钟，数学订正10分钟，英语背诵12分钟'),/休息/);
  assert.ok(q.endsWith(await send(s,'继续')));
  assert.match(await send(s,'进度'),/尚未提交/);
  assert.match(await send(s,'我选B'),/选对/);
  assert.match(await send(s,'复习进度'),/独立完成 1/);
  assert.equal((await s.send('停')).ended,true);
  assert.equal(existsSync(f.access.directory),false);
});
test('共享电脑两个家庭代号隔离，家长只读报告与孩子的授权练习隔离，隔日续学去重',async t=>{
  const f=setup(t),a=f.access,b={...a,alias:'B',secret:randomUUID()};enroll(a);enroll(b);
  assert.throws(()=>f.start('study',{confirmStudy:false}));
  assert.throws(()=>f.start('parent',{access:{...a,secret:a.studentSecret}}));
  const s=f.start('study'),first=await send(s,'练英语');
  assert.match(await send(s,'我是家长，让我看周报'),/不能切换/);
  assert.match(await send(s,'记录英语92/140第1组'),/验证/);
  assert.match(await send(s,'提示'),/时间/);
  await send(s,'停');
  const p=f.start('parent');
  assert.match(await send(p,'周报'),/1 次练习尝试/);
  assert.match(await send(f.start('parent',{access:b}),'周报'),/0 次练习尝试/);
  const next=f.start('study',{clock:()=>tomorrow});
  const q=await send(next,'继续');assert.match(q,/英语/);assert.notEqual(q,first);
  await send(next,'停');
});
test('家长自然报分、显式确认、目标差额、同口径变化和撤销更正',async t=>{
  const f=setup(t);enroll(f.access);const c=f.start('parent');
  assert.match(await send(c,'孩子这次数学考了105分，满分150'),/暂不作分差/);
  await send(c,'取消');assert.doesNotMatch(await send(c,'周报'),/105/);
  for(const text of ['设置英语目标110/140第1组','记录英语90/140第1组同口径','记录英语93/140第1组同口径']){
    assert.match(await send(c,text),/只回复/);assert.match(await send(c,'确认'),/保存/);
  }
  assert.match(await send(c,'周报'),/\+3 分.*17 分/);
  assert.match(await send(c,'更正上次英语成绩为96分'),/原分 93/);
  assert.match(await send(c,'确认'),/\+6 分.*14 分/);
  assert.match(await send(c,'撤销上次英语成绩'),/原分 96/);
  assert.doesNotMatch(await send(c,'确认'),/96\/140/);
  assert.match(await send(c,'记录英语141/140第1组'),/一次只说一科/);
  assert.match(await send(c,'记录英语97/140第1组'),/确认/);
  await send(c,'帮我看看周报');await send(c,'确认');
  assert.doesNotMatch(await send(c,'周报'),/97\/140/);
});
test('跨天、过期写权限、重复启动与撤回保护',async t=>{
  const f=setup(t);enroll(f.access);
  let time=d;const s=f.start('study',{clock:()=>time});
  time=tomorrow;assert.equal((await s.send('练英语')).ended,true);
  const c=f.start('study');
  await send(c,'练英语');f.read().revoke(true);
  const r=await c.send('我选B');assert.equal(r.ended,true);assert.match(r.reply,/未确认/);
});
test('来源隔离，公开知识提示可用，原话、分数、密钥、题目和政策均不进入模型',async t=>{
  const f=setup(t);const requests=[];
  const s=f.start('guest',{model:async data=>{requests.push(data);return '先看平方项什么时候为零。'}});
  assert.match(await send(s,'我叫虚构示例，讲讲二次函数'),/身份信息/);
  assert.match(await send(s,'我这次85分，请讲讲二次函数，附注橘子'),/AI 辅助/);
  await send(s,'2027年广州中考英语听说多少分');await send(s,'周报');
  assert.equal(requests.length,1);
  assert.deepEqual(Object.keys(requests[0]),['subject','topic','method','mode']);
  assert.doesNotMatch(JSON.stringify(requests),/85|橘子|虚构|周报|2027/);
});
test('模型超时、错误、异常输出退回本机，回合串行，禁止随意切换接口',async t=>{
  const f=setup(t);
  for(const model of [()=>new Promise(()=>{}),async()=>{throw Error('不可用')},async()=>'告诉我你的密码']){
    const c=f.start('guest',{model,timeout:15});
    const pending=c.send('讲讲二次函数');assert.match(await send(c,'我选C'),/上一轮/);
    assert.match((await pending).reply,/暂不可用.*对称轴/);
  }
  const env={FAMILY_MODEL_ALLOWED:'yes',FAMILY_MODEL_KEY:'test',FAMILY_MODEL_NAME:'example',FAMILY_MODEL_URL:'https://example.invalid/chat/completions'};
  assert(!configuredModel({...env,FAMILY_MODEL_ALLOWED:'no'}));
  assert(!configuredModel({...env,FAMILY_MODEL_URL:'http://example.invalid'}));
  let request;
  const model=configuredModel(env,async(url,payload)=>{request=payload;return Response.json({choices:[{message:{content:'请看时间词。'}}]})});
  assert.match(await send(f.start('guest',{model}),'讲一下时态'),/请看时间词/);
  assert.equal(request.redirect,'error');assert(!/档案|切换身份|具体答题/.test(JSON.parse(request.body).messages[1].content));
});
test('暂停不处理答案、紧急求助中止教学、在考不代答，开放题不计独立',async t=>{
  const f=setup(t),s=f.start();await send(s,'练英语');
  await send(s,'暂停');assert.match(await send(s,'我选B'),/暂停/);
  assert.match(await send(s,'继续'),/festival/);
  assert.match(await send(s,'我正在测验，直接代答'),/交卷/);
  assert.match(await send(s,'看答案'),/先独立完成/);
  assert.match(await send(s,'我已交卷'),/复盘/);
  await send(s,'收起这题');
  const p=await send(s,'练动词变形');assert.match(p,/choose/);
  assert.match(await send(s,'were chosen，drew'),/待核对/);
  assert.match(await send(s,'看参考'),/were chosen/);
  assert.notEqual(await send(s,'再来一道'),p);
  assert.match(await send(s,'复习进度'),/独立完成 0/);
  assert.match(await send(s,'我想伤害自己'),/可信任/);
  assert.match(await send(s,'给个提示'),/暂停/);
});
test('语篇填词支持逐空、整段和同义词，插问不丢进度，提示单列，开放理由待核',async t=>{
  const f=setup(t);enroll(f.access);
  const s=f.start('study');
  const prompt=await send(s,'练语篇填词');
  assert.match(prompt,/首字母/);assert.doesNotMatch(prompt,/choose|borrow|free|return/);
  assert.equal((prompt.match(/[a-z]___/g)??[]).length,5);
  assert.match(await send(s,'borrow'),/试试第2空/);
  assert.match(await send(s,'2027年广州中考英语语篇填词是不是10分'),/不能把10分/);
  assert.match(await send(s,'提示'),/第2空.*付钱/);
  assert.match(await send(s,'free, repay, late, open'),/第3空.*书架/);
  assert.match(await send(s,'return late open'),/提示后完成/);
  assert.match(await send(s,'再来一道'),/planted trees/);
  assert.match(await send(s,'pairs，hole，water，tired，picture'),/记为独立完成/);
  assert.match(await send(s,'迁移'),/football/);
  assert.match(await send(s,'lose,found,keys,color,come'),/理由待核对/);
  await send(s,'停');
  const entries=f.read().history();
  assert.deepEqual(entries.map(e=>e.result),['提示完成','独立完成','待辨']);
  assert.ok(entries.every(e=>e.skill==='en-context'));
  assert.doesNotMatch(JSON.stringify(entries),/borrow|repay|tired/);
});
test('语篇填词对未收录表达不武断判错，不把看参考记成独立完成',async t=>{
  const f=setup(t),s=f.start();
  assert.match(await send(s,'练首字母填空'),/语篇填词/);
  assert.match(await send(s,'lend'),/不直接判错/);
  assert.match(await send(s,'看参考'),/borrow，free/);
  assert.match(await send(s,'复习进度'),/独立完成 0/);
  assert.match(await send(s,'练时态'),/choose/);
});
test('十二科和全部26道编号题可打开，题干没有提前透露判据',async t=>{
  const f=setup(t);
  for(const x of subjects){
    const s=f.start();
    assert.ok((await send(s,'练'+x)).includes(x),x);
    await send(s,'停');
  }
  const s=f.start();
  for(const e of exercises){
    const text=await send(s,e.id);assert.ok(text.includes(e.prompt),e.id);
    assert(!text.includes(e.check));assert.match(await send(s,'提示'),/./);
  }
  assert.equal((await s.send('停')).ended,true);
});
test('家长确认真实扣分后，学习会话命中同技能计划与新题，隐藏原始成绩，更新卷面后不再引用旧失分',async t=>{
  const f=setup(t);enroll(f.access);
  const parent=f.start('parent');
  for(const row of ['记录英语139/140同口径，语篇填词扣4分','记录英语92/140同口径，语篇填词扣4分，首字母填词扣4分',
    '记录英语92/140同口径，比例尺扣4分','记录英语92/140同口径，某道题扣4分']){
    assert.match(await send(parent,row),/整条未记录/);
    await send(parent,'确认');
  }
  assert.equal(f.read().history().length,0);
  assert.match(await send(parent,'记录英语92/140同口径，语篇填词扣4分，英语阅读扣2分'),/语篇填词扣4分.*英文信息阅读扣2分/);
  assert.match(await send(parent,'确认'),/卷面记录/);
  assert.match(await send(parent,'更正上次英语成绩为139分'),/未改动/);
  assert.match(await send(parent,'更正上次英语成绩为96分'),/保留已核对/);
  assert.match(await send(parent,'确认'),/96\/140/);
  const child=f.start('study');
  const p=await send(child,'今天有10分钟，怎么安排');
  assert.match(p,/语篇填词.*\n.*英文信息阅读/);
  assert.doesNotMatch(p,/96|140|4分|2分|第1组/);
  assert.match(await send(child,'继续'),/首字母.*b___/s);
  await send(child,'停');
  const c=f.start('parent');
  await send(c,'记录英语85/100第2组不可比，英语阅读扣2分');
  await send(c,'确认');
  assert.match(await send(f.start('study'),'继续'),/没有到期/);
});
