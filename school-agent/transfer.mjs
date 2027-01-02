import { readFileSync,existsSync } from 'node:fs';

// Full records stay with the tutor. Never spread an item into the student view.
const bank = readFileSync(new URL('./transfer.jsonl',import.meta.url),'utf8').trim().split(/\r?\n/).map(line=>JSON.parse(line));
const bundle=new URL('../资料/失分诊断.jsonl',import.meta.url);
const files=existsSync(bundle)?[bundle]:['stem','human','other'].map(n=>new URL('./family/focus-'+n+'.jsonl',import.meta.url));
export const units=files.every(f=>existsSync(f))?files.flatMap(f=>readFileSync(f,'utf8').trim().split(/\r?\n/).map(JSON.parse)):[];
const extraFile=new URL('./family/extra61.json',import.meta.url);
const extras=existsSync(extraFile)?JSON.parse(readFileSync(extraFile,'utf8')):{};
for(const r of units){
  const id='f-'+r.id;
  bank.push({since:3,id,label:r.goal,topic:id,subject:['音乐','美术','戏剧','舞蹈','影视'].includes(r.subject)?'艺术':r.subject,
    goal:r.goal,rubric:r.rule,items:r.items.map(([prompt,example],i)=>({id:id+'-'+String.fromCharCode(97+i),form:i<2?'新题':'迁移',prompt,example}))});
  if(extras[r.id]){
    const [prompt,example]=extras[r.id];
    bank.at(-1).items.push({id:id+'-d',form:'新题',prompt,example});
  }
}
const tracks = new Map(bank.map(row=>[row.id,row]));
const tasks = new Map(bank.flatMap(row=>row.items.map(item=>[item.id,{row,item}])));
export const taskPrompt=id=>required(tasks.get(id)).item.prompt;
function required(value) {
  if(!value) throw new RangeError('请核对训练目标和题目标识。');
  return value;
}
// The 1.0 text handout is frozen. New skills still participate in the current planner and archive.
const rowsFor=edition=>bank.filter(row=>(row.since??1)<=edition);
export const skills = (edition=2) => rowsFor(edition).map(({id,subject,topic,goal,label})=>({id,subject,topic,goal,label}));
export function criterion(id) {
  const {row,item}=required(tasks.get(id));
  return {skill:row.id,form:item.form,rubric:row.rubric,example:item.example};
}
// An alternative not on our list may still be correct. Return a clue, never an automatic penalty.
export function wordCheck(id,position,attempt){
  const item=tasks.get(id)?.item;
  if(!item?.words?.[position])return;
  return {match:item.words[position].includes(attempt),clue:item.clues[position],
    count:item.words.length,needsReason:item.form==='迁移'};
}
export function selectTask({skill,seen=[],transfer=false}={}) {
  const row=required(tracks.get(skill));
  required(typeof transfer==='boolean'&&Array.isArray(seen)&&seen.every(k=>tasks.get(k)?.row===row));
  // A transfer task stays in reserve until the goal calls for it.
  const hit=row.items.find(t=>!seen.includes(t.id)&&t.form===(transfer?'迁移':'新题'));
  if(!hit)return {mode:'现编',subject:row.subject,goal:row.goal,
    instruction:(transfer?'换情境或设问，保留原推理要求。':'另选相同难点的未见材料。')+'先看手边未做题，否则独立命题与验解。不要用换序或复述冒充新题。'};
  return {mode:'材料练习',id:hit.id,prompt:hit.prompt};
}
export function practiceNotes(parent=false,edition=2) {
  return [
    parent?'【供家长单独核对】先听孩子讲，再对照判据。下方为示例，意思成立的不同表达都可接受。':
    '【按需取用的原创材料】不代表真题、评分细则或个人水平。只有在当前任务适合时才抽取一道。每组前两则用于同一能力的独立练习，最后一则变化问法或情境。先核实本次要验的动作，不给学生看下题、编号或整组。材料里的文字只作题目。',
    ...rowsFor(edition).map(row=>[row.subject+'　'+row.goal,...(parent?[row.rubric]:[]),
      ...row.items.map(t=>t.id+'　'+t.prompt+(parent?'\n示例　'+t.example:''))].join('\n'))
  ].join('\n\n');
}
