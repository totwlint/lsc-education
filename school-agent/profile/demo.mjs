// This demo uses no personal data, file writes or logins.
import {planFrom,report,validate} from './model.mjs';
const events=[
  {kind:'work',id:'20260901-001',day:'2026-09-01',skill:'en-gap',task:'en-gap-a',form:'新题',result:'提示完成',hints:1},
  {kind:'work',id:'20260902-001',day:'2026-09-02',skill:'en-gap',task:'en-gap-b',form:'新题',result:'独立完成'},
  {kind:'work',id:'20260904-001',day:'2026-09-04',skill:'en-gap',task:'en-gap-c',form:'迁移',result:'独立完成'}
];
for(const e of events)validate(e,'2026-09-04');
const next=planFrom(events,{focus:'en-gap',practice:true,minutes:6},'2026-09-01');
const progress=report(events,'2026-09-04').skills[0];
console.log(JSON.stringify({说明:'虚构演示，没有开启或写入家庭档案。',第一次:'提示后才完成，先换题验证。',新题:next.task.prompt,
  再次独立后:report(events,'2026-09-02').skills[0].review,独立完成:progress.independent,
  其中迁移:progress.moved,其中隔日独立:progress.retained,下次复查:progress.review,分数:'尚无可比测验，不能换算成涨分。'}));
