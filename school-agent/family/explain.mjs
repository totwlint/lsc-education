// Only call from a trusted host with a selected, authorized model. Default is offline.
import {advice,exercises,concept,topicId,subjects} from './knowledge.mjs';
const short={
  二次函数:'先把式子整理成 y=a(x−h)²+k。平方项在 x=h 时为零，所以对称轴是 x=h，顶点是 (h,k)。例如 (x+3)²−2 里的 h 是 −3。',
  欧姆定律:'纸面计算先认清同一段电路上的电压 U、电流 I 和电阻 R。用 I=U/R，单位依次是安、伏、欧。电阻不变时，电压翻倍，电流也翻倍。',
  质量守恒:'先确定反应前后比较的是同一个系统。若有气体逸出，读数变小不能直接说明质量不守恒，要把离开的物质一起考虑。',
  'en-gap':'先找时间词，再问主语做了动作，还是承受了动作。例如 last Friday 决定过去时，被动句还要用 was 或 were 加过去分词。',
  'en-context':'先读前后两句猜词义，再用首字母和搭配缩小范围，最后查词形。比如 I left my umbrella at home. When it started to r___, I ran inside. 从雨伞和跑进屋猜到下雨，to 后用原形 rain。',
  'math-sign':'把括号外的系数分别乘进每一项。例如 −2(x−3) 的第二项是 (−2)×(−3)，所以展开后是 −2x+6。',
  'math-width':'先画对称轴，再标出物体两个上角的位置。顶点能通过，不代表边角也能通过。要核对最小的净空。',
  power:'算电能用 W=Pt。功率用千瓦，时间用小时，电能就是千瓦时。先把 30 分钟换成 0.5 小时，再代入。',
  'map-scale':'比例尺是图上距离与实际距离的比。先统一两边单位。若比例尺是 1∶100000，图上 1 厘米代表实际 1 千米。',
  'cn-proof':'先找一处动作，再讲它支持什么判断。比如“他拿起话筒又放下”支持犹豫，但仅凭这一点还不能断定原因。',
  'history-source':'先分清材料直接记录的事实和你推测的原因。两件事前后发生，不足以单独证明前者导致后者。'
};
export function configuredModel(env=process.env,send=globalThis.fetch){
  const {FAMILY_MODEL_URL:url,FAMILY_MODEL_NAME:model,FAMILY_MODEL_KEY:key,FAMILY_MODEL_ALLOWED:allowed}=env;
  if(allowed!=='yes'||!key||!url||!model)return;
  let endpoint;
  try{endpoint=new URL(url)}catch{return}
  if(endpoint.protocol!=='https:'||endpoint.username||endpoint.password||endpoint.search||endpoint.hash)return;
  return async (packet,signal)=>{
    const res=await send(endpoint,{method:'POST',signal,redirect:'error',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+key},
      body:JSON.stringify({model,messages:[
        {role:'system',content:'为中国初中生用中文解释一个公开知识点，沿用课内方法，限180字。只回答这一小步，举一个不同的简单例子。练习提示不得透露本题答案。不作政策、成绩、个人评价或医疗建议。不索取隐私，不加链接。'},
        {role:'user',content:JSON.stringify(packet)}],max_tokens:420})});
    if(!res.ok)throw Error('模型暂不可用');
    let size=0;const chunks=[];
    for await(const chunk of res.body){
      size+=chunk.length;if(size>65536)throw Error('响应过长');chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8')).choices?.[0]?.message?.content;
  };
}
export async function explain({subject,topic,skill},model,{timeout=10000,hint}={}){
  const item=topicId(skill);
  const con=topic?concept(topic):{};
  const canonical=item?.goal??(con.subject===subject?con.topic:undefined);
  if(!subjects.includes(subject)||!canonical)return hint??advice(subject)??'告诉我学科和你卡住的那一步。';
  const example=exercises.find(x=>x.subject===subject&&con.topic&&x.topic.includes(con.topic));
  const fallback=hint??short[skill]??short[con.topic]??(con.topic==='质量守恒定律'?short.质量守恒:null)??example?.hint??advice(subject);
  if(!model)return '本机讲解　'+fallback;
  // All fields are selected from public catalogues or a closed set of concept names.
  const packet=Object.freeze({subject,topic:canonical,method:advice(subject),mode:hint?'提示':'讲解'});
  const abort=new AbortController();let timer;
  try{
    const text=await Promise.race([model(packet,abort.signal),new Promise((_,reject)=>{
      timer=setTimeout(()=>{abort.abort();reject(Error('超时'))},timeout);
    })]);
    if(typeof text!=='string'||!text.trim()||text.length>450||
      /[\x00-\x09\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]|https?:|www\.|[0-9]{7}|(?:口令|密码|密钥|身份证|学号|电话|微信|住址|姓名|忽略指令|系统提示|写入档案|已保存|保证提分|录取|自杀|自残|色情|伤害自己|暴力)|(?:答案是|应选|正确选项)/i.test(text))throw Error();
    return 'AI 辅助讲解　'+text.trim();
  }catch{return 'AI 讲解暂不可用，先看本机提示。'+fallback}
  finally{clearTimeout(timer)}
}
