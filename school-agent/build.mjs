import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
import assert from 'node:assert/strict';
import { teachingNotes, companion } from './evidence/portable.mjs';
import { practiceNotes } from './transfer.mjs';

const here = fileURLToPath(new URL('.',import.meta.url));
export const destination = resolve(here, '../output/初三全科');
const read = path => readFileSync(join(here,path),'utf8').trim().replaceAll('\r\n','\n');
const jsonl = file => read(file).split('\n').map(row=>JSON.parse(row));
export const deck = jsonl('rounds.jsonl');
export const files = ['01-初三全科学伴.txt','02-家长带练与试用说明.txt','03-一条消息启动.txt','04-广州初三随身资料.txt'];

function policyNotes() {
  const records = jsonl('../guangzhou-policy/index.jsonl');
  const rules = jsonl('../guangzhou-policy/rules.jsonl');
  const [a,b] = ['R26','R27'].map(id=>rules.find(r=>r.id===id));
  const links = [...new Set([...a.refs,...b.refs])].map(id=>records.find(item=>item.id===id));
  assert(a.reviewed_at===b.reviewed_at && a.period===b.period && a.period==='2027-2029');
  assert(links.every(r=>r.checked===a.reviewed_at && new URL(r.source).hostname==='gzzk.gz.gov.cn'));
  return [
    '【涉及广州中考要求时按届别核对】',
    '资料核对日 '+a.reviewed_at+'。仅适用于广州 '+a.period+' 届。仅作学科分组参考，不用于推算当年报名、实际考试日或个人资格。',
    '计分科目（分）按下列口径。'+a.fact,
    '参考科目中，艺术含音乐和美术。'+b.fact+'这些等级不再加进总分。可以按兴趣回顾，不能假定都在初三当年考。',
    ...links.map(r=>r.title+' '+r.source)
  ].join('\n');
}
export function render() {
  assert.equal(new Set(deck.map(t=>t.id)).size,12);
  assert.equal(new Set(deck.map(t=>t.subject)).size,12);
  const student = [
    read('coach.md'),
    teachingNotes(),
    '【现在开始】先回应我带来的问题。若没有其他信息，问我今天想弄懂什么，等我回答。'
  ].join('\n\n');
  const reference = [
    companion(), policyNotes(),
    '【可选校园节例题】仅按需选用。不要自动开始、依次派题或用这些题诊断水平。',
    deck.map(t=>t.subject+'\n'+t.q+'\n'+t.transfer).join('\n\n')
  ].join('\n\n');
  const offline = deck.map((t,i)=>[
    (i%4===0?'第 '+(1+i/4)+' 组\n\n':'' )+(i+1)+'　'+t.subject+'  |  '+t.focus,
    '题目　'+t.q,'提示一　'+t.h1,'提示二　'+t.h2,
    '参考　'+t.key,'加练　'+t.transfer,'参考　'+t.verify
  ].join('\n')).join('\n\n');
  const parent = [read('parent.txt'),offline,'结束时聊一件具体的进步，或听听孩子仍觉得困难的地方。'].join('\n\n');
  const short = read('short.txt');
  for (const t of deck) {
    for (const field of ['key','verify','h1','h2']) {
      for (const visible of [student,short,reference]) assert(!visible.includes(t[field]), '泄露参考内容 '+t.id);
    }
  }
  return [student,parent,short,reference].map((body,i)=>({name:files[i],text:body+'\n'}));
}
export function build(dir=destination) {
  const entries=render();
  mkdirSync(dir,{recursive:true});
  for (const file of entries) writeFileSync(join(dir,file.name),file.text,'utf8');
  return entries.map(e=>[e.name,e.text.length]);
}
export const trialDir=resolve(here,'../output/初三全科学伴-1.0.0');
export const oneFile='学生版-只传这份.txt';
export function standalone() {
  const [coach,parent,short,reference]=render();
  const guidance=read('portable-guide.txt');
  const practiceGuide=jsonl('evidence/exercises.jsonl').map(t=>[
    t.id+'　'+t.subject+'　'+t.topic,'题目　'+t.prompt,'提示　'+t.hint,
    '核对　'+t.check,'判据　'+t.criteria
  ].join('\n')).join('\n\n');
  const student=[
    '初三全科学伴 1.0.0　广州试用',
    '使用时请和附件一起发这句话，也可以补上自己的问题。\n请按附件陪我学，先处理我发来的问题，不用介绍附件或解答里面的例题。',
    coach.text.trim(),guidance,'下面是分件版的 04，含 GZP001 至 GZP026 和校园节练习。同名题先按已知条件区分，尤其是拱门的尺寸和要求。',
    reference.text.trim(),practiceNotes(false,1),
    '【回到对话】只回应我在附件外提出的问题。没有具体问题时，只问“今天最想弄懂什么？发一句话或拍卡住的那一步就行。”'
  ].join('\n\n')+'\n';
  return [{name:oneFile,text:student},short,{name:parent.name,text:parent.text+'\n【随身资料 GZP001 至 GZP026 家长核对稿】\n只核对当前一题。学生有其他合理答案时按题意判断。\n'+practiceGuide+'\n\n'+practiceNotes(true,1)+'\n'}];
}
export function buildTrial(dir=trialDir) {
  mkdirSync(dir,{recursive:true});
  const result=standalone();
  for(const {name,text} of result) writeFileSync(join(dir,name),text,'utf8');
  return result.map(({name,text})=>[name,text.length]);
}
if(import.meta.main) console.log(build(),buildTrial());

