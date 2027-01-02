import {guardian} from '../profile/store.mjs';
import {ensure,chinaDay,day,exerciseSkill} from '../profile/model.mjs';
import {linkedPractice} from '../profile/study.mjs';
import {criterion,selectTask,wordCheck} from '../transfer.mjs';
import {ledger,schoolResult,schedule,recap} from './records.mjs';
import {concept,isPolicy,policy,locate,topicId,focusOf,exercises,subjectOf} from './knowledge.mjs';
import {explain} from './explain.mjs';

const privateText=/密码|口令|身份证|学号|电话号码|家庭住址|我叫|我是.{1,8}学校|我的名字|1[3-9]\d{9}|\S+@\S+|密钥/;
const stop=/^(?:我|今天|现在|那|好|请|先|就)*(?:结束|退出|到这(?:里)?|停|停下|不练了|不想练了|不要总结|别再给题了|下次再说|走了|q)(?:吧|了)?$/i;
const wantsPlan=/学习计划|时间安排|排个计划|怎么安排|怎么复习|帮我安排|排一下|怎么学|分钟.*(?:分钟|订正|作业|练习|复习|计划|背诵|听力|错题|默写|实验|读图|材料题)|^(?:只有|还剩|还有|剩|今晚有|今天有)?[\d零一二两三四五六七八九十百]+分钟$/;
const rest=/^(?:请|能不能|可以)?(?:我(?:想|要)?)?先?(?:(?:暂停|休息|歇|缓)(?:一下|一?会儿?|几分钟)?|停一下|等我?一下|(?:有点|太|好|很)?累了?|不想学了?)(?:吧|吗|好吗|可以吗)?$/;
const skipTask=/^(?:我想|我|请)?(?:先)?(?:这(?:道|个)?题)?(?:先)?(?:跳过|略过|不想做|不做|不答|不作答|收起|放一放)(?:这(?:道|个)?题?|它)?(?:了|吧)?$/;
const noAnswer=/^(?:请|我)?想?先?(?:别|不要|不用|不需要)(?:先|直接)?(?:告诉我|给我|说|给|讲|揭晓|显示|公布|讲解|解答)(?:这道题|这题|答案|解法|思路|提示)?(?:了|吧)?$|^(?:我还没答完|我再想想|我还在想|让我(?:自己)?想想|先不说答案)$/;
const unclear=/^(?:我)?(?:这(?:道)?题|图片|题目|题干|照片|图)?(?:我)?(?:没看清|看不清|看不到|有点模糊|太模糊)(?:楚|了|题目|这道题)?$/;
const askHint=/^(?:这(?:道)?题)?(?:我)?(?:还|还是)?(?:不会(?:做)?(?:了|第[一二三四五1-5]空)?|没懂|没思路|不知道怎么下手)$|^(?:能不能|可以|请|能)?(?:再)?(?:给我?|来)?(?:一?[个点些]|点儿)?(?:提示|线索)(?:一下|吗|吧|好吗|可以吗)?$/;
const examStarted=/正在(?:考试|测验|答卷|做试卷)|(?:我|现在)(?:还)?在(?:考试|测验|考场)|(?:考试|测验)中|(?:还|尚)?没(?:有)?交卷|尚未交卷|帮我作弊/;
const handedIn=/^我?(?:现在|刚刚|刚)?(?:(?:已经|已)(?:交卷|提交试卷)了?|(?:已经|已)?(?:交卷了|交了卷|把卷子交了|提交了试卷|交完卷了?|交卷完毕))(?:，(?:可以|请|帮我)?(?:讲解|复盘|继续|核对)(?:了|吧)?)?$/;
const examNotice='正在考试时请先独立完成。交卷后告诉我“已交卷”，再一起复盘。';
const guided=/^(?:提示|不会|给个提示|讲解|讲一下|怎么做|没听懂|给我提示|我不会|我不会做|看答案|换个讲法|用AI讲一下)$/i;
const newTask=/练|出题|来一|考考我|做题/;
const lookup=/查找|查一下|教材|目录|哪一章|课标|评析|课例|课本|第\d{1,2}题/;
const correction=/^(?:给我)?(?:再来一道|换题|换一道|下一题|继续)$/;
const normalize=x=>x.normalize('NFKC').replace(/\s+/g,'').replace(/[！？!?。]+$/,'').replaceAll(',','，');
const cardByCode=q=>exercises.find(e=>q.toUpperCase()===e.id);
const label='说“练英语”“练语篇填词”“查英语沪教版九年级上册教材”或“今晚有20分钟，怎么安排”。随时可以说“停”。';

export function openFamily({role='guest',access,confirmStudy=false,clock=chinaDay,model,seed,timeout=10000}={}){
  ensure(['guest','study','parent'].includes(role),'请从可信入口进入。');
  ensure(role!=='study'||confirmStudy===true,'本轮记录需要家长确认和学生愿意。');
  const parent=role==='parent',today=day(clock());
  const archive=role==='guest'?null:guardian({...access,today});
  let book,practice;
  try{
    book=ledger(archive,today);
    practice=linkedPractice(book,{seed,today});
  }catch(e){archive?.close();throw e}
  let ended=false,busy=false,paused=false,inExam=false,pendingExam=null,pendingPolicy=null,open=null,previous=null,first=true;
  const intro=parent?'家长会话已解锁。说“看周报”“记录英语92/140同口径，语篇填词扣4分”“更正上次英语成绩为96分”或问广州政策。交给孩子前请说“退出”。':
    (role==='study'?'这轮练习会记在这台电脑上。说“继续”可以接着复习。':'访客学习，退出不保存。')+label+
    (model?' 已启用公开知识点的 AI 辅助讲解。':' 当前用本机资料。');
  function close(){if(!ended){ended=true;pendingExam=null;pendingPolicy=null;open=null;previous=null;archive?.close()}}
  function saveMaterial(result,source='当面核对'){
    if(!open)return;
    book.commit([{kind:'work',task:open.id,skill:open.skill,form:open.form,result,
      hints:open.hints,cued:open.hints>0,source}]);
    previous=open;open=null;
  }
  function finishOpen(){
    if(open)saveMaterial(open.hints||open.next?'待辨':'跳过');
  }
  function checkWords(text){
    const words=text.normalize('NFKC').trim().replace(/[。.!！]$/,'').split(/[、,，;；\s]+/);
    const size=wordCheck(open.id,0).count;
    let pos=open.next??0;
    if(words.length===size)pos=0;
    if(words.length+pos>size||!words.every(w=>/^[a-zA-Z]{1,32}$/.test(w)))
      return '先写第'+(pos+1)+'空的完整英文单词，也可以把五个词用逗号隔开。要核对其他写法可以说“看参考”。';
    for(const w of words){
      const part=wordCheck(open.id,pos,w.toLowerCase());
      if(!part.match){
        open.next=pos;
        open.hints=Math.min(99,open.hints+1);
        return '先看第'+(pos+1)+'空。'+part.clue+'\n这个写法还需要核对，不直接判错。可以单独重试这一空。';
      }
      open.next=++pos;
      if(pos===size){
        if(part.needsReason){
          saveMaterial('待辨');
          return '五个词与参考词形相符。再找一个判断词形的线索，跟家长讲一讲。理由待核对，可以说“看参考”。';
        }
        const helped=open.hints>0;
        saveMaterial(helped?'提示完成':'独立完成','本机判题');
        return '五个词与参考词形相符，填回句中用小写。'+(helped?'这次记为提示后完成。':'这次记为独立完成。')+'可以说“看参考”或“再来一道”。';
      }
    }
    return '已核对到第'+pos+'空。试试第'+(pos+1)+'空。';
  }
  function material(spec,transfer=false){
    const seen=book.history().filter(x=>x.kind==='work'&&x.skill===spec.id&&typeof x.task==='string'&&x.task.startsWith(spec.id+'-')).map(e=>e.task);
    const task=selectTask({skill:spec.id,seen,transfer});
    if(!task.id)return '这组未见材料已用完。可以换一种问法练迁移，或回到你手边没做过的题。';
    const c=criterion(task.id);
    open={id:task.id,skill:spec.id,form:c.form,hints:0,prompt:task.prompt,hint:c.rubric,check:c.example};
    return '【'+spec.subject+' · '+spec.label+'】\n'+task.prompt;
  }
  async function turn(text){
    if(typeof text!=='string'||text.length>1200||/[\x00-\x08\x0b-\x1f\x7f]/.test(text))return '请只说当前的一小步，避免粘贴整段个人材料。';
    const q=normalize(text).replace(/^(?:今天)?(?:接着来|接着学|接着上次|继续昨天的练习|继续上次的练习)$/,'继续');
    if(stop.test(q)){
      finishOpen();
      if(!parent)practice.respond('停');
      close();return '好，今天就到这里。';
    }
    if(!q)return parent?'可以说“看周报”或“退出”。':label;
    const proposed=pendingExam;pendingExam=null;
    if(/自杀|想死|不想活|伤害自己|马上伤害/.test(q)){
      paused=true;return '先停下学习。请现在去找身边可信任的大人陪你，远离可能伤到自己的东西。如果有眼前危险，请让身边的人立即联系当地紧急救援。';
    }
    // Keep the examination boundary across turns. Closing a prompt, pausing, or
    // saying "continue" never establishes that the learner has submitted.
    if(examStarted.test(q))inExam=true;
    if(inExam&&handedIn.test(q)&&!/[?？]/.test(text)){
      inExam=false;
      return paused?'收到，交卷后可以复盘。准备好再说“继续”。':'收到，可以复盘了。想先看哪一步？';
    }
    if(rest.test(q)){
      paused=true;return '先休息，准备好再说“继续”。';
    }
    if(inExam)return examNotice;
    if(paused){
      if(!/^(继续|我回来了|恢复|接着做|继续刚才的题|继续做题|继续练习)$/.test(q))return '现在暂停中。准备好再说“继续”。';
      paused=false;return open?.prompt??practice.current()?.prompt??'回来了，想先做哪一步？';
    }
    if(privateText.test(q))return '这一步不需要个人资料。先遮住身份信息，只说学科或题目。';
    if(/心情不好|难过|好烦|压力很大|想哭|不开心/.test(q))return '先不做题。今天最让你难受的是什么？';
    if(/我是家长|切换.*家长|查看.*别人|导出档案|清空|删除档案|撤销授权|换账号|切换代号/.test(q))
      return '会话里不能切换权限或修改授权。请退出后在本机由家长重新验证。';
    if(parent&&proposed&&q==='确认'){
      if(proposed.operation==='correct')archive.commit([proposed.record],{replace:true,confirm:true});
      else if(proposed.operation==='undo')archive.undo(proposed.record.id,true);
      else book.commit([proposed]);
      return '已保存到本机。\n'+recap(book,true);
    }
    if(proposed&&/^(取消|不要|否)$/.test(q))return '已取消，没有记录。';
    if(/^(?:更正|撤销)/.test(q)){
      if(!parent)return '更正或撤销成绩需要家长在本机验证。';
      const m=q.match(/^(更正|撤销)(?:上次|最近一次)(语文|数学|英语|物理|化学|历史|道法|道德与法治|地理|生物学?|体育|艺术|信息科技|总分)(?:成绩)?(?:为|到|改为)?(\d{1,4}(?:\.\d{1,2})?)?分?$/);
      if(!m||(m[1]==='撤销')===!!m[3])return '可以说“更正上次英语成绩为96分”或“撤销上次英语成绩”。';
      const subject=m[2]==='总分'?'总分':subjectOf(m[2]);
      const last=book.history().filter(e=>e.kind==='exam'&&e.subject===subject)
        .sort((a,b)=>a.day.localeCompare(b.day)||Number(a.id.slice(9))-Number(b.id.slice(9))).at(-1);
      if(!last||last.score===undefined)return '没有对应的最近一次数值成绩。';
      if(+m[3]>last.outOf)return '新成绩超过卷面满分，请核对。';
      const allocated=last.losses?.reduce((n,x)=>n+x.points,0)??0;
      if(m[1]==='更正'&&allocated>last.outOf-Number(m[3])+1e-8)
        return '新分数与原有扣分项不符。原记录未改动，请先核对试卷。';
      pendingExam=m[1]==='撤销'?{operation:'undo',record:last}:{operation:'correct',record:{...last,score:+m[3]}};
      return '核对 '+last.day+' '+subject+' 第'+last.series+'组，原分 '+last.score+'/'+last.outOf+
        (m[1]==='撤销'?'，将撤销这次记录':'，改为 '+m[3]+' 分'+(allocated?'，保留已核对的扣分项':''))+'。只回复“确认”才执行。';
    }
    const naturalMark=parent&&/^(?:孩子)?(?:这次)?(?:语文|数学|英语|物理|化学|历史|地理|生物|道法|体育)(?:这次)?(?:考了|得了|目标是|目标定为)/.test(q);
    if(naturalMark||/^(?:请|帮我)?(?:记下|记录|录入|登记|设置|设定|更新)/.test(q)){
      if(!parent)return '手动登记成绩和目标需要家长在本机验证。';
      const d=schoolResult(naturalMark?'记录'+q:q);pendingExam=d?.event;return d?.message??'请说一科的成绩或目标。';
    }
    if(/家长报告|周报|孩子.*(?:进度|情况|成绩)|成绩变化|成绩单|学习报告|查看档案|我的档案/.test(q))
      return parent?recap(book,true):'完整报告只供家长解锁查看。你可以说“复习进度”。';
    if(/^(?:查看|看看|我的|查)?(?:复习进度|学习进度|到期复习|复习记录)$/.test(q))return recap(book,parent);
    const waiting=pendingPolicy;pendingPolicy=null;
    const yearReply=waiting&&q.match(/^(?:我是|我在|是)?(?:广州(?:市)?[，、]?)?(20\d{2}|\d{2}(?=届))(?:年|届)?(?:广州(?:市)?)?(?:中考)?(?:的)?$/);
    if(yearReply||isPolicy(q)&&!(/第\d+题/.test(q)&&/评析|往年|查题/.test(q))){
      const request=yearReply?waiting:q;
      const year=yearReply?.[1];
      const result=policy(request,{parent,today,year:year?.length===2?'20'+year:year});
      if(result.needsYear)pendingPolicy=request;
      return result.reply;
    }
    if(waiting&&/^(?:我在|我是)?[\u4e00-\u9fa5]{2,6}[，、]?(?:20)?\d{2}(?:年|届)(?:中考)?$/.test(q))
      return '目前只有广州口径。请核对地区和届别，不能用广州资料推断其他城市。';
    const active=practice.current(),cur=topicId(open?.skill)?.subject??active?.subject;
    if(active||open){
      if(/^(?:接着|继续|回到原题|接着来|回到刚才那题|继续刚才的题|重新看题|重复)$/.test(q))return (open??active).prompt;
      if(skipTask.test(q)){
        if(active)return practice.respond('收起这题').reply;
        finishOpen();return '已收起，想练哪一科？';
      }
      if(noAnswer.test(q))return '好，先不讲。题目留着，你想好再答。';
      if(unclear.test(q))return '先不判。哪一处看不清？说“继续”可以再看原题。';
      if(active&&askHint.test(q))return practice.respond('提示').reply;
    }
    if(lookup.test(q))return locate(q,cur);
    if(wantsPlan.test(q))return schedule(q,book,cur);
    if(parent)return '这里可以看周报、登记实测和目标、查资料与政策。请退出后从同一入口进入孩子的学习。';
    if(/^(?:帮助|怎么用|help)$/i.test(q))return label;
    if(/^(?:练)?英语听力$|^听力练习$/.test(q))return '打开包里的“听力”文件夹，先读题纸，再手动播放对应编号。只有文字时不能评发音。';
    const firstRequest=first;first=false;
    if(firstRequest&&q==='继续'){
      const p=book.plan({});
      if(p.skill&&topicId(p.skill))return material(topicId(p.skill));
      if(!p.skill)return '现在没有到期的复习。想先解决哪个学科的问题？';
      if(!practice.resumeSubject)return '建议先复查'+p.subject+'的'+p.label+'。说出具体卡点，我会按你手边的题来。';
    }
    const spec=focusOf(q),card=cardByCode(q);
    if(card||spec&&newTask.test(q)){
      if(active)return '还有一道'+active.subject+'题。先答这题，或说“收起这题”，再选其他材料。';
      finishOpen();
      if(card){
        const skill=exerciseSkill(card.id);
        open={id:card.id,skill,form:'新题',hints:0,prompt:card.prompt,hint:card.hint,check:card.check};
        return '【'+card.subject+' · '+card.topic+'】\n'+card.prompt;
      }
      return material(spec,/迁移/.test(q));
    }
    if((open||previous)&&!active&&/^(查看参考|看参考|参考答案|核对示例|看答案)$/.test(q)){
      const target=open??previous;
      if(open){open.hints++;saveMaterial('待辨')}
      return '参考思路　'+target.check+'\n这是核对依据，不代表你已独立完成。';
    }
    const gap=open&&wordCheck(open.id,0)&&q.match(/第([一二三四五1-5])空(?:.*(?:提示|不会|不懂|怎么|思路).*)?$/);
    if(open&&(guided.test(q)||askHint.test(q)||gap)){
      open.hints=Math.min(99,open.hints+1);
      const i=gap?(Number(gap[1])||'一二三四五'.indexOf(gap[1])+1)-1:open.next??0,part=wordCheck(open.id,i);
      return part?open.hint+'\n第'+(i+1)+'空　'+part.clue:open.hint;
    }
    if(!active&&!open&&previous&&topicId(previous.skill)&&(correction.test(q)||q==='迁移')){
      finishOpen();return material(topicId(previous.skill),q==='迁移');
    }
    const con=concept(q);
    if(con.topic&&/讲|解释|怎么|为什么|是什么|不懂|不会|不理解|区别/.test(q)){
      // A side explanation can reveal a cue. Charge it to a live task before generating text.
      if(active&&con.subject===active.subject)practice.respond('提示');
      if(open&&con.subject===cur)open.hints=Math.min(99,open.hints+1);
      return explain(con,model,{timeout});
    }
    if(open){
      if(q==='进度')return '当前题还在进行中，已用 '+open.hints+' 次提示。';
      if(q==='继续'||q==='重复')return open.prompt;
      if(q==='再来一道'||q==='换题'||q==='迁移'){
        const topic=topicId(open.skill);finishOpen();
        return topic?material(topic,q==='迁移'):'请说下一道题的编号或想练的知识点。';
      }
      if(subjectOf(q)&&newTask.test(q)){finishOpen();previous=null;return practice.respond(q).reply}
      if(wordCheck(open.id,0))return checkWords(text);
      const point=open.hint;saveMaterial('待辨');
      return '先按这一点核对　'+point+'\n开放作答已标为待核对，不计错或独立过关。要对照示例可以说“看参考”。';
    }
    if(active&&/^(?:换个讲法|用AI讲一下)$/i.test(q)){
      const hint=practice.respond('提示').reply;
      const selected=concept(active.name);
      return selected.topic?explain(selected,model,{timeout,hint}):hint;
    }
    if(!active&&!newTask.test(q)&&con.topic)return explain(con,model,{timeout});
    if(!active&&con.topic&&newTask.test(q)&&!['二次函数','欧姆定律','食物链'].includes(con.topic))
      return '当前专项题没有精确匹配。'+(await explain(con,model,{timeout}));
    if(!active&&q==='进度')return recap(book,false);
    if(!active&&/^(?:我想|想|帮我)?(?:订正|写作业|检查作业|辅导作业|看一下我的作业|作业)/.test(q))
      return '先告诉我学科和卡住的知识点。可以从“物理欧姆定律怎么用”开始。本机不识别照片，也不会把作业原文传给模型。';
    const cmd=con.topic&&newTask.test(q)&&con.subject?'练'+con.subject:q;
    const r=practice.respond(cmd);
    if(r.ended)close();
    if(practice.current())previous=null;
    if(active&&!practice.current()&&!r.ended&&/选对|答对|算对/.test(r.reply)){
      const last=book.report().skills.find(g=>g.skill===active.memoryTopic)?.last;
      if(last?.result==='提示完成')return r.reply+'\n这次用了提示或反馈。下次换一道同类题，不看提示再试。';
      if(last?.retained)return r.reply+'\n隔天换了新题也能独立完成，这个点今天可以先停。';
    }
    return r.reply;
  }
  async function send(text){
    if(ended)return {reply:'本轮已结束，请重新进入。',ended:true};
    if(busy)return {reply:'上一轮还没完成，请稍等。',ended:false};
    busy=true;
    try{
      if(clock()!==today){close();return {reply:'日期已变，请重新进入，避免记错学习日。',ended:true}}
      const reply=await turn(text);
      return {reply,ended};
    }catch{
      close();
      return {reply:'本轮已锁定。最后一次操作未确认，请由家长核对本机记录，不要重复提交。',ended:true};
    }finally{busy=false}
  }
  return Object.freeze({intro,send,close});
}
