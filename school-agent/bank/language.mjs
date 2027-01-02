import { select } from './common.mjs';

const stories = [
  ['旧阅览室要搬家了。志愿者给书贴上编号，装进纸箱。门口那张掉漆的小凳没有编号。管理员把它搬进新馆，仍放在最下面一排书架旁。第二天，一个小读者踩着它，刚好够到了上层的书。',
    ['小凳最后放在哪里？','新馆书架旁','旧馆门口','纸箱里'],
    ['哪处细节最能说明保留小凳的用意？','小读者踩上去刚好够到上层的书','大家给书贴上编号','小凳的漆掉了'],
    ['结尾写小读者的动作，有什么表达效果？','用使用场景点明没有编号的旧物仍有价值','强调搬迁工作没有按计划完成','说明所有儿童都需要同样高度的凳子']],
  ['试种时，两组同学各栽下十株花苗。甲组的花盆在南窗边，乙组的在走廊里。两组浇水次数一样。一个月后甲组开花的多。小宁准备给记录表加一栏，写下每天见到阳光的时间。',
    ['两组明确相同的条件是什么？','浇水次数','摆放地点','开花数量'],
    ['哪处内容最能解释小宁为什么要增加记录？','两组的摆放位置不同','两组都栽了花苗','同学们用了表格'],
    ['以下结论中，哪一项没有超出材料？','开花数量有差别，但原因仍需更多证据','南窗是所有植物生长的最佳位置','两组浇水次数相同，说明所有生长条件相同']],
  ['巷口的修伞摊收摊了。老人转过街角，发现脚边还跟着一个孩子。孩子递来一把完好的小伞，说想看看昨夜折断的伞骨是怎么接上的。老人又走回去，铺开了工具布。',
    ['孩子递来的小伞当时怎样？','完好','少了伞柄','还在漏水'],
    ['老人为什么重新铺开工具布？','准备给孩子演示修伞的方法','打算丢掉工具','要把完好的伞退给商店'],
    ['文中“又走回去”在叙事上有什么作用？','照应开头的收摊，用行动回应孩子的好奇','揭示老人一直在等顾客来买伞','表明街角就是老人居住的地方']],
  ['同学们给校园小径画地图。第一稿只画了道路，试走的人却在岔路口犯了难。第二稿添上两棵榕树和一面红墙。再试走时，大家很快就找到了目的地。',
    ['第二稿增加了什么？','榕树和红墙','道路的长度','试走者的名字'],
    ['哪条信息最能说明第一稿还可以改进？','试走的人在岔路口犯了难','同学们在画地图','小径在校园里'],
    ['两次试走的对比主要说明什么？','恰当的参照物可以帮助使用者认路','所有地图都应该画同一种树','道路越多，地图就越容易读懂']],
  ['班报上刊出一条调查结论，称“全校同学最喜欢午间广播”。编辑翻看原始问卷，发现填写者全部来自广播站。下一期，这条结论的开头变成了“在本次填写问卷的广播站同学中”。',
    ['谁填写了问卷？','广播站同学','全校师生','全体家长'],
    ['编辑修改开头的主要原因是什么？','填写者的范围比最初结论所说的范围小','广播时间改变了','班报改成了月刊'],
    ['这次修改怎样影响了结论的表达？','限定结论适用范围，让表述与证据相符','扩大了调查规模，提高了回收率','证明其他同学都不喜欢广播']],
  ['大雨过后，石桥边的刻度线又露了出来。小朴翻开爷爷的笔记，每一页都画着这座桥，桥下的水线却忽高忽低。他把今天的水线画在了新的一页上。',
    ['笔记里每一页都画了什么？','石桥','雨伞','街灯'],
    ['哪处细节表现出小朴接着做爷爷做过的事？','他把今天的水线画在新的一页上','大雨已经过去','刻度线露了出来'],
    ['反复写桥和变化的水线，最能突出什么？','在固定地点持续观察和记录的意义','所有大雨都使水位上升相同的高度','爷爷经常修补损坏的石桥']]
];

const readingExtension = [
  ['若删去“小凳没有编号”，哪一层意味会变淡？','没有列入清单的东西，也可能被细心留意','搬迁路线经过很多街区','读者帮助志愿者打包所有的书'],
  ['有人说“只需增加两组的花苗数，就能确定开花差异是光照造成的”。怎样评议最合理？','样本变大仍不能排除温度等其他条件的影响','样本越多，原因就越不需要核实','多种花苗就能确保两处的日照时间一样'],
  ['文章停在“铺开了工具布”，没有再写演示过程。怎样理解这种收束？','动作已经暗示下文，留给读者想象的空间','缺少演示过程就无法判断老人愿不愿意帮助孩子','作者想让读者掌握完整的修伞步骤'],
  ['若要进一步检验第二稿的效果，哪一项能更好地排除熟悉路线的影响？','请两组没走过小径的人分别试用两稿','让同一组人只反复使用第二稿','询问画图的人第二稿是否更漂亮'],
  ['有人把修改后的结论改成“除了广播站同学，其余人都不喜欢午间广播”。这一改动的问题是什么？','把调查未覆盖的人群也纳入了结论','遗漏了填写问卷的具体日期','没有列出广播站所有节目的名称'],
  ['把“他把今天的水线画在了新的一页上”改成“他合上笔记走了”，原文哪层意思最受影响？','两代人的观察通过同一个动作延续','桥边的刻度线在雨后重新露出来','桥下水位曾有明显变化']
];

// These additional passages are for grades 7–9. Each asks for a different
// kind of evidence at the three levels. Keep legacy story indices unchanged.
const closeReading = [
  ['图书角把午休借书的时间从二十分钟延长到三十分钟。上周借出九十本书，本周借出一百二十本。登记员把“借书的同学多了”改成了“借出的书多了”。',
    ['哪个数字直接支持修改后的说法？','两周借出量从九十本增至一百二十本','借书时长多了十分钟','两次记录相隔一周'],
    ['原来的表述有什么问题？','一个人可能借多本，借出量不能直接代表人数','一百二十本比九十本少','借书时间和借书人数是同一个指标'],
    ['要检验原来的说法，最应补充哪项记录？','每周去重后的借书人数','每天借出的图书类别','两周的平均排队时间']],
  ['剧场要拆旧幕布。裁缝沿着布边慢慢拆线，几次走到磨破的地方都停一停。次日，孩子们领到一只只布袋，每只袋口都留着一小段金边，和旧幕布上的一样。',
    ['哪处细节把布袋和旧幕布联系起来？','袋口留下的金边','裁缝拆线的速度','孩子领袋子的时间'],
    ['从拆线时的停顿和结尾的金边，最能看出什么？','裁缝珍惜旧物，制作时用心保留它的特点','裁缝一直没有想好如何拆线','孩子们事先商定了布袋的颜色'],
    ['若结尾只写“孩子们领到了布袋”，哪一层联系最容易丢失？','旧舞台的印记随布袋留在孩子身边','拆线发生在领取布袋之前','剧场已经决定更换旧幕布']],
  ['展览说明写着“这条街一直没有变”。两张同一街角的照片相隔三十年，老榕树和骑楼都在，路面却从石板换成了沥青。讲解员在“一直”下面画了个问号。',
    ['讲解员画问号最直接的依据是什么？','路面的材料不同','街角仍有老榕树','两张照片拍的是同一处'],
    ['哪条新说明最符合照片能支持的范围？','两张照片中，骑楼仍在，路面材料不同','三十年里所有房子都原封不动','街道在拍第二张照片那年才铺沥青'],
    ['要把路面改造精确到某一年，现有照片还缺什么？','标明该路段改造日期的施工记录','老榕树的树龄测量结果','同一时刻从反方向拍的街景']],
  ['长跑最后一圈，跑道外的加油声渐渐低了。最后一名经过看台时，刚刚冲过终点的第一名折回来，隔着跑道边线，陪他跑完最后一百米。看台上又响起掌声。',
    ['哪一处动作最能支持“第一名主动陪伴”的判断？','折回来，隔着边线一起跑','刚刚冲过终点','经过看台'],
    ['“又响起掌声”与开头的声音变化有什么联系？','由低到响的变化突出了陪跑带来的触动','说明比赛重新计时','说明看台上的人只在意第一名的成绩'],
    ['哪一条短评既有材料依据，又没有替人物编造想法？','折返陪跑让人看到竞赛中的关照','第一名因为后悔夺冠才折返','最后一名在心里许下了夺冠的誓言']],
  ['公告说：“周六上午开放修理教室，参加者须提前一天登记。”周五晚上又贴出补充通知：“本周六因检修改在一楼大厅，时间和登记要求不变。”',
    ['已登记的同学本周六应去哪里？','一楼大厅','原来的修理教室','登记处'],
    ['依据两张通知，哪一项没有变化？','仍需提前一天登记','仍在原教室集合','今后每周都改到大厅'],
    ['有人把补充通知改成“周六改在大厅”。删去“本”字最容易带来哪种误解？','将临时调整理解为每个周六都调整','把上午理解为晚上','认为必须在大厅进行登记']],
  ['小舟在校报上写：“村里的老井已经干了。”采访录音里，村民说的是：“前两天我去打水，桶放到底也没打上来。”编辑把小舟的句子改成了村民的原话。',
    ['村民亲自观察到了什么？','那次水桶放到底没打上水','老井以后都不会有水','全村所有井都缺水'],
    ['改用引语的好处是什么？','区分受访者的经历和作者的概括','证明井水已经彻底消失','说明其他村民持相反看法'],
    ['进一步查证“老井长期无水”，最合适的证据是哪一项？','不同时段连续记录的该井水位','同一段录音的另一份文字稿','另一口井当天的照片']]
];

function extraPassive(seed, level) {
  // Each passage supplies its own time reference and agent. Distractors
  // contrast tense, subject agreement or voice without changing the event.
  const [context,noun,agent,part,past,plural]=[
    ['We are getting ready for a play.','The tickets','our class','sold','sold',true],
    ['The school has a reading club.','The book list','its members','made','made',false],
    ['Our sports day needs a lot of helpers.','The chairs','the volunteers','moved','moved',true],
    ['The school puts on a science show.','The hall','a local artist','decorated','decorated',false],
    ['The school collects used paper.','The boxes','two students','emptied','emptied',true],
    ['Our town has a flower festival.','The poster','the art club','drawn','drew',false]
  ][seed%12-6];
  const then=plural?'were':'was',now=plural?'are':'is';
  const [sentence,choices]=[
    [noun+' ____ by '+agent+' last Monday.',[then+' '+part,now+' '+part,past]],
    ['This is the usual practice now. '+noun+' ____ by '+agent+' each time.',
      [now+' '+part,(plural?'is':'are')+' '+part,then+' '+part]],
    ['When I arrived yesterday, the work was done. '+noun+' ____ by '+agent+' before I arrived.',
      ['had already been '+part,'had already '+part,'will be '+part]]
  ][level-1];
  return select(seed,'根据上下文选出恰当的一项。'+context+' '+sentence,choices,
    ['哪句话或哪个短语交代了动作发生的时间？',level===3?
      '先后发生的两个动作里，哪个更早？再分清执行者和承受者。':
      '看 by 后面的执行者，检查主语是单数还是复数。'],
    '把所选形式放回原句，核对动作的时间和执行者。');
}

const characters = [
  ['蓝蓝的（　）空','天','大','太'],['阳光照在（　）面上，水波闪闪。','河','何','和'],
  ['我用耳朵（　）声音。','听','吃','叫'],['小鸟在树上唱（　）。','歌','哥','个'],
  ['小鱼在水里（　）来游去。','游','油','邮'],['小草从土里长出（　）芽。','新','心','星'],
  ['我（　）家里读书。','在','再','才'],['我们挥手说“（　）见”，约好明天一起玩。','再','在','才'],
  ['小猫眨了眨眼（　）。','睛','晴','清'],['河水很（　），能看见水底的石头。','清','情','晴'],
  ['雨停了，天（　）了。','晴','睛','清'],['燕子（　）过河面。','飞','非','风']
];
const words = [
  ['猫','cat','dog','fish'],['苹果','apple','pear','orange'],['蓝色','blue','red','green'],['书','book','pen','bag'],
  ['鸟','bird','fish','cat'],['月亮','moon','sun','star'],['小狗','dog','tree','boy'],['牛奶','milk','water','tea'],
  ['一扇门','door','window','desk'],['一辆公交车','bus','bike','car'],['一把椅子','chair','table','desk'],['一朵花','flower','leaf','tree']
];

function passive(seed, level) {
  const [noun, plural, base, part, past] = [
    ['The notice',false,'write','written','wrote'], ['The pictures',true,'take','taken','took'],
    ['The song',false,'sing','sung','sang'], ['The letters',true,'send','sent','sent'],
    ['The flag',false,'make','made','made'], ['The books',true,'choose','chosen','chose']
  ][seed % 6];
  const pastBe = plural ? 'were' : 'was', presentBe = plural ? 'are' : 'is';
  const [ending, options] = [
    ['by our class last Friday.',[pastBe+' '+part,presentBe+' '+part,past]],
    ['by a different team every year.',[presentBe+' '+part,pastBe+' '+part,presentBe+' '+base]],
    ['by the students before the teacher arrived yesterday.', ['had already been '+part,'had already '+part,'will already be '+part]]
  ][level-1];
  const scene = level === 2 ? 'This is how we run our school festival these days. ' : '';
  return select(seed, `选出最合适的一项。${scene}${noun} ____ ${ending}`, options,
    [level === 2 ? '联系前一句，判断说的是哪段时间的做法。再看主语和动作的关系。' :
      '先找时间线索，再看主语执行动作还是承受动作。', level === 3 ?
      '区分两个过去动作的先后，并检查过去完成时中的被动结构。' : '被动语态里要检查 be 动词的时态、主语的单复数和过去分词。'],
    '分别核对时间、语态和动词形式。');
}

export function languageProblem({ grade, topic, difficulty: level, seed: s, id }) {
  const legacy=id?.startsWith('p1:');
  switch (topic) {
    case 'reading': {
      if (!legacy && grade>=7 && s%12>=6) {
        const passage=closeReading[s%12-6];
        const [ask,...choices]=passage[level];
        return select(s,passage[0]+'\n'+ask,choices,
          ['先分清材料直接写出的事实和读者补充的推断。','对照原文中的时间、动作或范围，看哪个选项没有超出证据。'],
          '哪处原文能支持你的理解？再检查一遍说法的范围。');
      }
      const index = (s + stories.length - 1) % stories.length;
      const row = stories[index];
      const depth = grade >= 7 ? level + 1 : level;
      const [ask,...choices] = depth === 4 ? readingExtension[index] : row[depth];
      return select(s, row[0] + '\n' + ask,choices,
        ['先读问题，回到文中圈出相关的动作、数据或前后变化。','给每个选项找一句依据。删掉文中没有说过、也推不出的内容。'],
        '再读一遍转折和结尾，想想哪一项能用原文支持。');
    }
    case 'hanzi': {
      const [ask,...options] = characters[(4 * (level-1) + s % 4) % characters.length];
      return select(s,'选字填空。' + ask,options,
        ['先把整句话读一遍，想想空格里要说什么。','把备选字放回句中，看看读音和意思能不能都对上。'],
        '试着给这几个字组词，看看哪个能放在这里。');
    }
    case 'en-word': {
      const [chinese,...options] = words[4 * (level-1) + s % 4];
      return select(s,'哪个英文单词表示“' + chinese + '”？',options,
        ['在脑海里想一想它的样子。','读读三个单词，先排除你认识的其他意思。'],
        '试着说出一个你认识的选项的意思，再来选。');
    }
    case 'en-be': {
      const subjects = [
        [['I','am'],['You','are'],['He','is'],['We','are'],['She','is'],['They','are']],
        [['The boys','are'],['My friend','is'],['Tom and I','are'],['My classmates','are'],['This girl','is'],['That student','is']],
        [['One of the boys','is'],['The two students by the window','are'],['My friend with two books','is'],['Both of my sisters','are'],['Each of us','is'],['The players on the field','are']]
      ];
      const [subject, correct] = subjects[level-1][s % 6];
      return select(s,`选词填空。${subject} ____ happy today.`, [correct,...['am','is','are'].filter(v => v !== correct)],
        ['先圈出句子的主语。','看看主语的人称和单复数，修饰主语的词先放在一边。'],
        '注意主语是一个人还是多个人。');
    }
    case 'en-verb': {
      const [base,third,object] = [
        ['read','reads','books'],['play','plays','chess'],['watch','watches','birds'],
        ['do','does','homework'],['study','studies','English'],['go','goes','to the park']
      ][2*(level-1)+s%2];
      const single = (s + Math.floor(s/2)) % 2 === 0;
      const subject = single ? (s%3 ? 'She' : 'My brother') : (s%3 ? 'We' : 'My friends');
      const question = single && base === 'read' ?
        `What does ${subject === 'She' ? 'she' : 'your brother'} do after school these days? ` : '';
      return select(s,`选词填空。${question}${subject} ____ ${object} every afternoon.`,
        [single ? third : base,single ? base : third,'to '+base],
        [question ? '先读问句里的时间线索，再看答句描述的习惯。' : '找出表示习惯的时间短语。','判断主语是不是第三人称单数，再检查词尾。'],
        '用主语和动词搭配着读一遍，检查是否要改变动词形式。');
    }
    case 'en-passive': return !legacy && s%12>=6 ? extraPassive(s,level) : passive(s,level);
    default: throw new RangeError('暂不支持这个语言题型。');
  }
}
