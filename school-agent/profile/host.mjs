// Prefer direct imports in a trusted host. This command does not accept secrets, names or schoolwork in argv.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {enroll,guardian,readStudent,restore} from './store.mjs';
import {ensure,skillsIndex} from './model.mjs';

export function execute(request,access){
  const {action,alias,confirm=false}=request;
  ensure(typeof alias==='string'&&/^[A-Z]$/.test(alias));
  const options={...access,alias};
  if(action==='student')return readStudent(options);
  if(action==='enroll'||action==='restore'){
    const opt={...options,guardianConsent:request.guardianConsent,studentAgrees:request.studentAgrees,confirm};
    if(action==='enroll')return enroll(opt);
    ensure(typeof request.archive==='string');
    return restore(Buffer.from(request.archive,'base64'),opt);
  }
  const a=guardian(options);
  try{
    switch(action){
      case 'record':return a.commit(request.events);
      case 'correct':return a.commit(request.events,{replace:true,confirm});
      case 'undo':return a.undo(request.id,confirm);
      case 'report':return a.report();
      case 'history':return a.history(request.filter);
      case 'review':return a.mistakes(request.skill);
      case 'plan':return a.plan(request.options);
      case 'backup':return {archive:a.backup(confirm).toString('base64')};
      case 'sync':return a.sync(Buffer.from(request.archive,'base64'),{confirm,backupSecret:access.backupSecret});
      case 'revoke':return a.revoke(confirm);
      default:throw new RangeError('未知操作。');
    }
  }finally{a.close()}
}

// No shell history or echo. Never prompt when launched via a pipe or background job.
let terminalMode;
export function releaseTerminal(){
  if(terminalMode===undefined)return;
  process.stdin.pause();
  process.stdin.setRawMode(terminalMode);
  terminalMode=undefined;
}
export function localLine(label,{visible=false,timeout=0}={}){
  const {stdin,stderr}=process;
  ensure(stdin.isTTY&&stderr.isTTY&&stdin.setRawMode,'需在本人可信的本机终端操作。');
  return new Promise((accept,reject)=>{
    let value='';
    // On Windows, toggling line mode between questions can echo the next line.
    if(terminalMode===undefined){
      terminalMode=!!stdin.isRaw;
      stdin.setEncoding('utf8');stdin.setRawMode(true);
    }
    let timer;
    const stop=()=>{
      clearTimeout(timer);stdin.pause();stdin.off('data',read);stderr.write('\n');
    };
    function read(data){
      for(const c of data){
        if(c==='\u0003'||c==='\u001b'){stop();reject(new RangeError('已取消。'));return}
        if(c==='\r'||c==='\n'){stop();accept(value);return}
        if(c==='\b'||c==='\x7f'){
          if(visible&&value)stderr.write(/[\u3000-\u9fff\uff00-\uffef]$/.test(value)?'\b\b  \b\b':'\b \b');
          value=value.slice(0,-1);
        }else if(c>=' '&&value.length<65536&&!/[\x80-\x9f\u202a-\u202e\u2066-\u2069]/.test(c)){
          value+=c;if(visible)stderr.write(c);
        }
      }
    }
    if(timeout)timer=setTimeout(()=>{stop();reject(new RangeError('本轮已超时锁定，请重新打开。'))},timeout);
    stderr.write(visible?label:label+'（输入不显示，回车确认，Esc 取消）\n');
    stdin.on('data',read);stdin.resume();
  });
}
export const hidden=label=>localLine(label);
export async function run(args=process.argv.slice(2)){
  const [action,alias,...extra]=args;
  if(action==='catalog')return skillsIndex();
  if(!action||action==='help')return {message:'本地档案默认关闭。仅在可信本机使用，口令不发给聊天工具。用法见 profile/README.md。',actions:
    ['catalog','enroll','study','student','plan','review','report','history','record','correct','undo','backup','restore','sync','revoke']};
  if(action==='--private-pipe'){
    ensure(!process.stdin.isTTY&&!process.stdout.isTTY&&!alias,'只能由可信本地宿主使用独立管道。');
    const {request,secret,studentSecret,backupSecret}=JSON.parse(readFileSync(0,'utf8'));
    return execute(request,{secret,studentSecret,backupSecret});
  }
  ensure(!extra.length&&/^[A-Z]$/.test(alias??''),'只允许操作名和当前代号，勿用参数传入学习内容或口令。');
  const req={action,alias};
  if(action==='enroll'||action==='restore'){
    process.stderr.write('将加密保存学习日期、题号、学习情况、成绩和目标，直到家长撤销。只记录约定范围。备份不会随本机删除，忘记口令无法代找。请勿在共享屏幕或聊天中输入。仅在监护人明确同意且学生愿意时启用。\n');
    ensure(await hidden('确认以上范围和意愿请输入 YES')==='YES','已取消。');
    req.guardianConsent=true;req.studentAgrees=true;
  }
  const secret=await hidden(action==='student'?'本机学生只读口令':'本机家长口令');
  const access={secret};
  if(action==='study'){
    ensure(await hidden('本轮向本机加密档案写入题号、日期、提示和结果。孩子愿意且监护人确认请输入 YES')==='YES','已取消。');
    const {runPractice}=await import('./study.mjs');
    releaseTerminal();
    return runPractice({alias,secret});
  }
  if(req.guardianConsent){
    ensure(secret===await hidden('再次输入本机家长口令'),'两次口令不同。');
    const child=await hidden('另设学生只读口令，不启用可直接回车');
    if(child){
      ensure(child===await hidden('再次输入学生只读口令'),'两次口令不同。');
      access.studentSecret=child;
    }
  }
  if(['undo','correct','backup','restore','sync','revoke'].includes(action)){
    const notice={undo:'撤销一条记录',correct:'更正一条记录',backup:'另存加密备份',restore:'恢复到空代号',sync:'接收同档后续修订，包括更正和撤销',revoke:'撤回授权并清空本代号全部记录'};
    ensure(await hidden('确认'+notice[action]+'，请输入 YES')==='YES','已取消。');
    req.confirm=true;
  }
  if(['backup','restore','sync'].includes(action)){
    const path=resolve(await hidden('输入本机 .schoolvault 文件路径'));
    ensure(path.endsWith('.schoolvault'));
    if(action==='backup'){
      const data=execute(req,access);
      writeFileSync(path,Buffer.from(data.archive,'base64'),{flag:'wx',mode:0o600});
      return {saved:true};
    }
    req.archive=readFileSync(path).toString('base64');
    access.backupSecret=await hidden('创建该备份时的家长口令');
  }
  if(action==='undo')req.id=await hidden('输入已核对的记录编号');
  if(action==='review')req.skill=await hidden('输入助手给出的目标代号');
  if(action==='record'||action==='correct'){
    const raw=JSON.parse(await hidden('本机助手准备的匿名记录，一行 JSON。不要粘贴聊天原文'));
    req.events=Array.isArray(raw)?raw:[raw];
  }
  if(action==='plan'){
    const n=await hidden('可用分钟，直接回车按已有计划');
    req.options=n?{minutes:Number(n)}:{};
  }
  return execute(req,access);
}
if(import.meta.main){
  try{const data=await run();if(data!==undefined)console.log(JSON.stringify(data))}
  catch(e){
    const safe=e instanceof RangeError&&/^[\u4e00-\u9fff]/.test(e.message)?e.message:'未完成，请核对授权、口令、记录和本机文件。';
    console.error(safe);process.exitCode=2;
  }finally{releaseTerminal();if(process.stdin.isTTY)process.stdin.unref?.()}
}
