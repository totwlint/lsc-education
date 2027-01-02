// Local terminal only. A new process starts without any persistent login.
import {stdin,stdout} from 'node:process';
import {hidden,localLine,releaseTerminal,run as maintenance} from '../profile/host.mjs';
import {enroll,readStudent} from '../profile/store.mjs';
import {ensure} from '../profile/model.mjs';
import {openFamily} from './conversation.mjs';
import {configuredModel} from './explain.mjs';

const help='广州学伴 2.0 · 家庭整合试用\n直接说“练英语”可以不留记录体验。\n使用本机档案时，家长输入“建档 A”“学习 A”或“家长 A”。A 是家庭内代号，可换成 B 等字母。\n也可输入“只读 A”“备份 A”“恢复 A”或“撤销授权 A”。口令只在隐藏提示中输入。';
function cleanPrint(s){
  stdout.write(String(s).replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,'')+'\n');
}
const intake=()=>localLine('你　',{visible:true,timeout:600000});
async function welcome(){
  cleanPrint(help);
  const q=(await intake()).trim().normalize('NFKC');
  const m=q.match(/^(新建档案|建档|学习|家长|只读|备份|恢复|撤销授权)\s*([a-z])$/i);
  if(!m){
    if(/^(建档|新建档案|学习|家长|只读|备份|恢复|撤销授权)\s*$/i.test(q)){
      cleanPrint('请在操作后加一个字母代号，例如“学习 A”。');return;
    }
    if(/^(退出|停|结束)$/.test(q))return;
    return {role:'guest',line:/^(访客|体验|开始|不保存)$/.test(q)?'':q};
  }
  const action=m[1],alias=m[2].toUpperCase();
  if(['备份','恢复','撤销授权'].includes(action)){
    const r=await maintenance([{备份:'backup',恢复:'restore',撤销授权:'revoke'}[action],alias]);
    if(r)cleanPrint({备份:'已另存加密备份。',恢复:'已恢复到新代号。',撤销授权:'已清除此代号的本机档案。其他设备和备份需另外处理。'}[action]);
    return;
  }
  if(action==='只读'){
    const view=readStudent({alias,secret:await hidden('输入学生只读口令')});
    cleanPrint(view.reviews.map(e=>e.subject+' · '+e.label+'　'+e.progress+'，'+(e.due?'可以复查':'下次 '+e.day)).join('\n')||'还没有待复查的内容。');
    return;
  }
  const fresh=action==='建档'||action==='新建档案';
  if(fresh){
    cleanPrint('本机加密保存学习日期、题号、提示和作答情况，以及家长确认的成绩和目标。可随时撤销。备份单独保管，遗失口令无法恢复。');
    ensure(await hidden('请由监护人确认同意且孩子愿意，输入 YES 建档')==='YES','未建档。');
  }
  const secret=await hidden('本机家长口令，至少 12 个字符');
  if(fresh){
    ensure(secret===await hidden('再次输入家长口令'),'两次口令不同。');
    const child=await hidden('另设学生只读口令，不需要可按回车跳过');
    if(child)ensure(child===await hidden('再次输入学生只读口令'),'两次口令不同。');
    enroll({alias,secret,studentSecret:child||undefined,guardianConsent:true,studentAgrees:true});
    cleanPrint('已建档。之后从同一入口输入“学习 '+alias+'”。');
  }
  if(action==='家长')return {role:'parent',access:{alias,secret}};
  ensure(await hidden('确认孩子愿意，监护人允许记录本轮练习请输入 YES')==='YES','本轮未开始。');
  return {role:'study',access:{alias,secret},confirmStudy:true};
}
async function run(){
  ensure(stdin.isTTY&&stdout.isTTY,'请在本机独立终端运行。');
  const opts=await welcome();
  if(!opts)return;
  const chat=openFamily({...opts,model:configuredModel()});
  const send=async text=>{
    const r=await chat.send(text);
    cleanPrint('\n学伴　'+r.reply+'\n');return r.ended;
  };
  try{
    cleanPrint(chat.intro);
    if(opts.line&&await send(opts.line))return;
    while(!await send(await intake())){}
  }finally{chat.close()}
}
try{await run()}catch(e){
  cleanPrint(e instanceof RangeError&&/^[\u4e00-\u9fff]/.test(e.message)?e.message:'本轮未完成。请在本机核对代号、口令、记录或文件。');
  process.exitCode=1;
}finally{releaseTerminal();if(stdin.isTTY)stdin.unref?.()}
