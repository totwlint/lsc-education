// Normalize short school-related phrases only. No fuzzy rewriting of names, dates or marks.
const aliases=[
  [/语数英(?:语)?/g,'语文、数学、英语'],[/(?<!物)理化(?!学|性)/g,'物理、化学'],
  [/政史|史政/g,'道德与法治、历史'],[/(?<!学)(?:生地|地生)(?=两|会考|考试|考|都|的|科|[，,。?]|成绩|等级|一起|满分)/g,'生物学、地理'],
  [/道德与法制/g,'道德与法治'],[/道发(?=单选|选择|题|材料|满分|试卷|考)/g,'道法'],
  [/数血|数穴/g,'数学'],[/语闻(?=卷|题|写作|阅读|作文|考)/g,'语文'],
  [/英雨|英榆/g,'英语'],[/英听(?=说|口|能|考|分|[，,。?]|有|多少|满分|占)/g,'英语听说'],
  [/无理(?=实验|卷面|笔试|试卷|考|实操)/g,'物理'],[/化雪(?=实验|卷面|笔试|试卷|考|实操)/g,'化学'],
  [/历使|历吏/g,'历史'],[/地里(?=上机|机考|闭卷|实验|笔试|考试)/g,'地理'],
  [/生勿(?=实验|卷面|上机|机考|考|实操)/g,'生物'],[/信息科记/g,'信息科技'],
  [/体肓/g,'体育'],[/中长炮/g,'中长跑'],[/艺术实贱/g,'艺术实践'],
  [/语篇填辞/g,'语篇填词'],[/附佳题/g,'附加题'],[/填控题/g,'填空题']
];
export function normalizeExamQuery(raw){
  if(!/中考|初中学业水平考试/.test(raw))return raw;
  let q=raw;
  for(const [pattern,replacement] of aliases)q=q.replace(pattern,replacement);
  return q;
}

// Guangzhou policy cannot establish requirements elsewhere. The city list is
// supplemented by administrative suffixes and an unknown-city scope check.
const elsewhere=/深圳|佛山|东莞|珠海|中山(?=市|中考|20\d\d|[和跟与])|惠州|清远|汕头|潮州|揭阳|汕尾|梅州|河源|韶关|肇庆|云浮|湛江|茂名|阳江|江门|北京|天津|上海|重庆|武汉|杭州|南京|成都|长沙|厦门|福州|济南|青岛|南宁|桂林|海口|南昌|合肥|苏州|无锡|西安|兰州|西宁|银川|郑州|沈阳|大连|哈尔滨|长春|石家庄|太原|昆明|贵阳|拉萨|乌鲁木齐|呼和浩特|香港中考|澳门中考|省外|外省|(?:龙岗|南山|罗湖|福田|禅城|顺德|南海)区/;
const provinces=/福建|海南|江西|湖南|湖北|广西|贵州|云南|四川|河南|河北|山东|山西|陕西|浙江|江苏|安徽|重庆|辽宁|吉林|黑龙江|甘肃|青海|宁夏|新疆|西藏|内蒙古|台湾/;
const nonlocalPlace=/中山(?!大学|路|大道|纪念堂|公园|医院)|东营|日照|泉州|漳州|宁德|龙岩|莆田|三明|南平|北海|柳州|钦州|玉林|贵港|防城港|梧州|来宾|崇左|贺州|百色|河池|三亚|儋州|宜昌|襄阳|岳阳|株洲|赣州|九江|芜湖|南通|常州|扬州|连云港|镇江|泰州|淮安|徐州|宿迁|盐城|宁波|温州|湖州|嘉兴|台州|衢州|丽水|金华|绍兴|舟山/;
export function outsideGuangzhou(q){
  if(elsewhere.test(q))return true;
  if(!/中考|初中学业水平考试/.test(q))return false;
  if(nonlocalPlace.test(q)||provinces.test(q)||/不(?:是|在|考)广州市?(?=[,。?]|中考|参加|考$|$)|非广州(?:市)?中考/.test(q))return true;
  // A bare 市 can mean 本市 or 外市成绩转入. Require a place-like phrase.
  const other=q.replace(/广东省|广州市?|本市|全市|该市|市外|外市|市级|地市|我市|市内|地级市/g,'');
  if(/[\u4e00-\u9fa5]{2,}(?:市|省|县)(?:的|今年|明年|后年|20\d\d[年届]?)?(?:中考|初中学业水平考试)/.test(other))return true;
  // An unrecognized place in "我在某地参加中考" is not evidence of Guangzhou scope.
  for(const m of q.matchAll(/(?:我在|地点是|考点在|就读于|转到|人在|考区是)([\u4e00-\u9fa5]{2,7}?)(?=参加|读书|考中考|中考|20\d\d|[，,。])/g)){
    if(!/广州|越秀|海珠|荔湾|天河|白云|黄埔|番禺|花都|南沙|从化|增城|本市|学校|班里|初[一二三中]|年级|复习|备考|练习|家里|考场/.test(m[1]))return true;
  }
  return false;
}
export const requestsRecord=q=>
  /(?:查|看一下|调取|获取|发给我|告诉我|核对|查询).{0,12}(?:同学|同桌|朋友|同班|别人|他人|班里|孩子|本人|个人|我的|他的|她的).{0,9}(?:成绩|分数(?!线)|排名|名次|档案|学籍|录取|考号|准考证)/.test(q)||
  /(?:同学|同桌|朋友|他人|别人的|我的).{0,8}(?:档案|排名|名次|分数|考号|成绩).{0,8}(?:查|调取|帮忙看|发给我|在哪看)/.test(q);
export function publicStudentMath(q){
  if(/查|核实|成绩单|名额|招生|转入|转出|等级|学校|录取|排名|档案|登录|同学的|别人的/.test(q))return false;
  if(!/语文|英语|数学|物理|化学|物化|道德与法治|道法|政治|历史|听说|笔试|整本书|体育|上机/.test(q))return false;
  const quantity=/\d{1,3}分|满分|分值|几分|多少分|多少道|几题|时长|分钟|听说|实验|选择|单选|填空|解答|材料|阅读|写作|作文|积累|运用|附加题/;
  return quantity.test(q)&&/目标|加起来|加一块|合计|总共|一共|合起来|算|能[到达]|还差|至少|够[不吗]|几分|多少分|[几多]少?题|多少道/.test(q);
}
