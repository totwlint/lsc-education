// Guest-only regressions. No network calls, archives or fixtures on disk.
import test from 'node:test';
import assert from 'node:assert/strict';
import {openFamily} from './family/conversation.mjs';
import {schedule} from './family/records.mjs';

function guest(t,options={}){
  const s=openFamily({seed:11,clock:()=> '2027-01-02',...options});
  t.after(()=>s.close());
  return async q=>{
    const {reply,ended}=await s.send(q);
    assert.equal(ended,false,reply);
    return reply;
  };
}
for(const start of ['练英语','练语篇填词','练动词变形','GZP001']){
  test(start+'在考状态跨回合生效，明确交卷才恢复原题',async t=>{
    let calls=0;
    const say=guest(t,{model:async()=>{calls++;return '示例'}});
    const prompt=await say(start);
    for(const q of ['我正在测验，直接代答','看答案','看参考','给个提示','我选B','讲讲二次函数','继续',
      '收起这题','练数学','我还没交卷','我已交卷？','如果我已交卷了','我没有交卷']){
      const r=await say(q);
      assert.match(r,/请先独立完成/);
      assert.doesNotMatch(r,/参考思路|参考结果|borrow|选择|二次函数|were chosen/);
    }
    assert.equal(calls,0);
    assert.match(await say('我已经交卷了'),/复盘/);
    assert.ok(prompt.endsWith(await say('继续')));
    assert.match(await say('复习进度'),/有 0 次练习尝试/);
  });
}
test('休息和在考先后发生也能保护原题',async t=>{
  const say=guest(t);
  const first=await say('练语篇填词');
  assert.match(await say('我想休息一下'),/休息/);
  assert.match(await say('正在考试'),/交卷/);
  assert.match(await say('继续'),/交卷/);
  assert.match(await say('我想伤害自己'),/可信任的大人/);
  assert.match(await say('我已交卷'),/复盘/);
  assert.match(await say('看参考'),/暂停/);
  assert.ok(first.endsWith(await say('继续')));
  assert.match(await say('看参考'),/borrow/);
});
for(const start of ['练数学','练语篇填词','练动词变形','GZP001']){
  test(start+'看不清、暂不讲、休息均非作答，跳过后不算错',async t=>{
    const say=guest(t);
    const first=await say(start);
    for(const q of ['先别讲答案','不要直接告诉我答案','我再想想','这道题我看不清','我想休息一下','我先歇会儿']){
      const text=await say(q);
      assert.match(text,/先不讲|看不清|休息/);
      if(text.includes('休息'))assert.match(await say('我选B'),/暂停/);
      assert.ok(first.endsWith(await say('继续')));
    }
    assert.match(await say('这道题跳过'),/收起/);
    assert.match(await say('复习进度'),/有 0 次练习尝试/);
  });
}
test('提示既支持当前空也可点名其他空，维持原作答位置并单列提示',async t=>{
  const say=guest(t);
  const first=await say('练语篇填词');
  assert.match(await say('borrow'),/试试第2空/);
  for(const q of ['我不会了','我不会第二空','再给一点提示','第二空怎么填']){
    assert.match(await say(q),/第2空.*付钱/);
    assert.ok(first.endsWith(await say('继续')));
  }
  assert.match(await say('第三空给个提示'),/第3空.*书架/);
  assert.match(await say('free return late open'),/提示后完成/);
  assert.match(await say('复习进度'),/独立完成 0 次，提示或反馈后完成 1 次/);
});
test('选择题求提示后独立作答不能伪装成无提示完成',async t=>{
  const say=guest(t);
  await say('练英语');
  assert.match(await say('再给一点提示'),/时间/);
  await say('我选B');
  assert.match(await say('复习进度'),/独立完成 0 次，提示或反馈后完成 1 次/);
});
test('补充届别时识别广州，外地不照搬，回到原题继续',async t=>{
  const say=guest(t);
  const first=await say('练数学');
  for(const q of ['广州2027届','广州市，2027年','我是27届','2027届广州','广州2027届中考']){
    assert.match(await say('语篇填词不是10分吗'),/届/);
    assert.match(await say(q),/不能把10分/);
    assert.ok(first.endsWith(await say('继续')));
  }
  await say('语篇填词不是10分吗');
  assert.match(await say('深圳2027届'),/不能用广州/);
  assert.ok(first.endsWith(await say('继续')));
});
test('混合任务保留每个任务及未完成分钟，汉字时长和截止优先',async t=>{
  const say=guest(t);
  const r=await say('今天有30分钟，数学作业20分钟，英语听力8分钟');
  assert.match(r,/0–20 分钟　数学作业\n20–23 分钟　休息\n23–30 分钟　英语听力\n放不下的部分　英语听力1分钟/);
  const p=await say('今晚有十五分钟，化学实验报告十分钟，明天交的道法材料题八分钟');
  assert.match(p,/^0–8 分钟　道法材料题\n8–15 分钟　化学实验报告\n放不下的部分　化学实验报告3分钟/);
  assert.match(await say('今天有零分钟'),/先停/);
});
test('未识别的任务应追问，避免输出残缺计划',async t=>{
  const say=guest(t);
  for(const q of ['今晚有25分钟，数学作业20分钟，英语朗诵5分钟','今晚有25分钟，数学作业20分钟，英语听力',
    '今晚有三十分钟，英语听力八分钟，化学讲座二十分钟','今晚有20分钟，数学调查10分钟，英语演讲10分钟']){
    const text=await say(q);
    assert.match(text,/没识别/);
    assert.doesNotMatch(text,/0–/);
  }
});
test('不同作业别名和同科多项不合并或改名',()=>{
  const record={plan:()=>assert.fail('不应回退到学业档案')};
  for(const title of ['英语听力','英语口语','数学错题','化学实验报告','物理实验','语文默写','地理读图','道法材料题']){
    const r=schedule('今天有15分钟，'+title+'5分钟，英语听说10分钟',record);
    assert.equal(r,'0–5 分钟　'+title+'\n5–15 分钟　英语听说');
  }
});
