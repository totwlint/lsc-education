// Deliberately separate the interactive guardian process from the model. Windows local named pipe only.
// No files or network listeners. A foreground adult inspects every request before release.
import {createServer,createConnection} from 'node:net';
import {createHash,randomInt} from 'node:crypto';
import {resolve} from 'node:path';
import {homedir} from 'node:os';
import {readFileSync} from 'node:fs';
import {guardian,enroll} from '../profile/store.mjs';
import {chinaDay,validate,ensure,skillsIndex,only,lookupTask} from '../profile/model.mjs';
import {localLine,releaseTerminal} from '../profile/host.mjs';
import {ledger,recap} from './records.mjs';
const roleName={study:'孩子学习',parent:'家长复盘'};
const identities=skillsIndex();
const role=()=>readFileSync(new URL('./role.txt',import.meta.url),'utf8').trim();
const idFor=(who)=>createHash('sha256').update([homedir(),resolve(import.meta.dirname),who].join('\n')).digest('hex').slice(0,32);
export const address=(who)=>'\\\\.\\pipe\\gz-study-v3-'+idFor(who);
const outcomes=['独立完成','提示完成','自行订正','待辨','跳过','审题','运算','建模','依据','概念','时间','前提','听懂'];
export function prepare(who,req,day=chinaDay()){
  ensure(['study','parent'].includes(who));
  if(req?.op==='week'){
    only(req,['op']);ensure(who==='parent');
    return {note:'向本次家长对话返回近七天学习统计和最近试卷分数、目标差距，不含作答原文。',
      apply:book=>({text:recap(ledger(book,day),true)})};
  }
  if(req?.op==='next'){
    only(req,['op','minutes']);ensure(Number.isInteger(req.minutes)&&req.minutes>=1&&req.minutes<=180);
    return {note:'向本次对话返回复习主题、匿名进度及下一步，不含试卷分数。',apply:book=>{
      const record=ledger(book,day),p=record.plan({minutes:req.minutes,practice:true});
      return {summary:recap(record,false),subject:p.subject,skill:p.skill,label:p.label,reason:p.reason??p.notice,
        minutes:p.micro?.minutes??p.used,smallStep:p.micro?.action,task:p.task?.id?{id:p.task.id,prompt:p.task.prompt}:undefined};
    }};
  }
  ensure(who==='study'&&req?.op==='record');
  only(req,['op','id','skill','task','result','hints','form']);
  ensure(typeof req.id==='string'&&req.id.startsWith(day.replaceAll('-','')+'-')&&/^\d{8}-[1-9]\d{4}$/.test(req.id));
  const topic=identities.find(a=>a.id===req.skill);
  ensure(topic&&outcomes.includes(req.result)&&Number.isInteger(req.hints)&&req.hints>=0&&req.hints<=20);
  const q=lookupTask(req.skill,req.task);
  ensure(q.source==='材料题'||q.source==='随身题'||q.source==='自留题号');
  ensure(!q.form||req.form===q.form||req.form==='订正');
  ensure(!req.task.toString().startsWith('GZP')||['新题','订正'].includes(req.form));
  const result=req.result==='独立完成'&&req.hints>0?'提示完成':req.result;
  const entry=validate({kind:'work',day,id:req.id,skill:req.skill,task:req.task,form:req.form,result,hints:req.hints,
    cued:req.hints>0,source:'家长核对'},day);
  return {note:'请当面核对后再批准写入 '+day+' '+topic.subject+' '+topic.label+' '+req.task+' '+req.form+' '+result+'，帮助 '+req.hints+' 次。编号 '+req.id,
    apply:book=>book.commit([entry])};
}
export const issue=()=>({id:chinaDay().replaceAll('-','')+'-'+randomInt(10000,100000),task:randomInt(1,1000000)});
// Requester cannot choose a learner, change role, unlock, export, erase, or query history.
export function serve(endpoint,who,book,confirm,{day=chinaDay(),ttl=600000,clock=chinaDay}={}){
  let busy=false,expired=false;
  const sockets=new Set();
  const server=createServer(socket=>{
    socket.on('error',()=>{});socket.setTimeout(90000,()=>socket.destroy());
    if(expired||busy||sockets.size>2){socket.destroy();return}
    sockets.add(socket);socket.on('close',()=>sockets.delete(socket));
    socket.setEncoding('utf8');
    let raw='',started=false;
    socket.on('data',async chunk=>{
      raw+=chunk;
      if(started||raw.length>1200||busy){socket.destroy();return}
      if(!raw.includes('\n'))return;
      busy=true;started=true;
      try{
        ensure(clock()===day);
        const cmd=prepare(who,JSON.parse(raw),day);
        const yes=await confirm(cmd.note);
        ensure(yes===true&&!expired&&!socket.destroyed&&clock()===day);
        const result=cmd.apply(book);
        socket.end(JSON.stringify({ok:true,result})+'\n');
      }catch{socket.end(JSON.stringify({ok:false,message:'未获批准、输入无效或档案已变化。请在本机核对，不自动重试。'})+'\n')}
      finally{busy=false}
    });
  });
  function close(){
    if(expired)return;
    expired=true;clearTimeout(timer);for(const s of sockets)s.destroy();
    server.close();book.close();
  }
  const timer=setTimeout(close,ttl);
  server.on('error',close);
  server.listen(endpoint);
  return {server,close};
}
export function ask(endpoint,request,timeout=75000){
  return new Promise(resolve=>{
    const socket=createConnection(endpoint);
    const stop=()=>{socket.destroy();resolve({ok:false,message:'本机授权未连接或已结束。没有确认写入，继续普通学习。'})};
    socket.setTimeout(timeout,stop);socket.on('error',stop);socket.on('close',stop);
    socket.on('connect',()=>socket.write(JSON.stringify(request)+'\n'));
    socket.setEncoding('utf8');let raw='';
    socket.on('data',s=>{
      raw+=s;if(raw.length>12000)return stop();
      if(raw.endsWith('\n')){try{resolve(JSON.parse(raw))}catch{}stop()}
    });
  });
}
export async function sendLocal(req){
  const who=role();ensure(process.platform==='win32');prepare(who,req);
  return ask(address(who),req);
}
const line=(label,timeout=60000)=>localLine(label,{timeout});
async function main(){
  ensure(process.platform==='win32'&&process.stdin.isTTY&&process.stderr.isTTY);
  const who=role();ensure(['study','parent'].includes(who));
  console.log('广州学伴 · '+roleName[who]+' · 仅限受信任的私人电脑。只批准自己刚发出的请求。请勿在聊天中输入口令。');
  const alias=(await line('家长输入已有代号 A 至 Z，首次使用请输入 新建A')).toUpperCase();
  ensure(/^(新建)?[A-Z]$/.test(alias));
  const account=alias.at(-1),day=chinaDay();
  ensure(await line('监护人同意且孩子愿意，允许本轮按次核实。批准的匿名记录在本机加密保存，撤销须通过档案管理。输入 YES')==='YES');
  const secret=await line('家长口令，至少 12 个字符');
  if(alias.startsWith('新建')){
    ensure(secret===await line('再次输入家长口令'));
    enroll({alias:account,secret,guardianConsent:true,studentAgrees:true,today:day});
  }
  const book=guardian({alias:account,secret,today:day});
  console.log('已打开 '+account+'，10 分钟后自动锁定。请回到 Codex 发送请求，在这个窗口逐次确认。关闭本窗口即结束。');
  // Drain idle input. A previously typed confirmation must never authorize a later request.
  const idle=data=>{if(data.includes('\u0003')||data.includes('\u001b')) host.close()};
  const listen=()=>{process.stdin.on('data',idle);process.stdin.resume()};
  const host=serve(address(who),who,book,async note=>{
    process.stdin.off('data',idle);
    const pin=String(randomInt(1000,10000));
    try{
      const response=await line(note+'\n确认这是本人刚发出的请求且范围正确，输入 '+pin+' 批准本次，其他输入拒绝');
      return response===pin;
    }finally{listen()}
  },{day});
  listen();
  host.server.on('error',()=>console.error('无法开启，请关闭已有的本项目授权窗口。'));
  host.server.on('close',()=>{releaseTerminal();console.log('授权结束。');process.exit(0)});
}
if(import.meta.main)main().catch(()=>{releaseTerminal();console.error('未能开启，核对代号、授权和口令。请只在可信的本机独立终端操作。');process.exitCode=1});
