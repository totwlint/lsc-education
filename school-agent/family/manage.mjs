// Guardian only, no model or network. Grade input never travels via the command line.
import {localLine,run,releaseTerminal} from '../profile/host.mjs';
import {guardian} from '../profile/store.mjs';
import {ensure,chinaDay} from '../profile/model.mjs';
import {ledger,schoolResult,recap} from './records.mjs';
const input=(label,visible=false)=>localLine(label,{visible,timeout:120000});
async function manage(){
  const m=(await input('仅限家长。可输入 成绩 A、周报 A、备份 A、恢复 A、撤销授权 A、撤销记录 A。',true)).trim().match(/^(成绩|周报|备份|恢复|撤销授权|撤销记录)\s*([A-Z])$/);
  ensure(m);
  const [,action,alias]=m,tool={备份:'backup',恢复:'restore',撤销授权:'revoke',撤销记录:'undo'}[action];
  if(tool){const result=await run([tool,alias]);if(result)console.log('本机操作完成。已有备份需另行处理。');return}
  const day=chinaDay();
  const a=guardian({alias,secret:await input('本机家长口令'),today:day});
  try{
    const log=ledger(a,day);
    if(action==='周报'){console.log(recap(log,true));return}
    const q=await input('说一科成绩或目标，不含姓名。例：记录英语92/140同口径，语篇填词扣4分，英语阅读扣2分',true);
    const result=schoolResult(q.normalize('NFKC').replaceAll(',','，').replace(/\s+/g,'').replace(/[。！]$/,''));
    console.log(result?.message??'未识别。没有记录。');
    if(result?.event&&await input('核对后输入 确认',true)==='确认'&&day===chinaDay()){
      log.commit([result.event]);
      console.log('本机已保存。记录编号 '+log.history().at(-1)?.id);
    }
  }finally{a.close()}
}
if(import.meta.main)manage().catch(()=>{console.error('操作未确认，请检查本机档案、口令或权限。');process.exitCode=1}).finally(releaseTerminal);
