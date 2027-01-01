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

const characters = [
  ['蓝蓝的（　）空','天','大','太'],['阳光照在（　）面上，水波闪闪。','河','何','和'],
  ['我用耳朵（　）声音。','听','吃','叫'],['小鸟在树上唱（　）。','歌','哥','个'],
  ['小鱼在水里（　）来游去。','游','油','邮'],['小草从土里长出（　）芽。','新','心','星'],
  ['我（　）家里读书。','在','再','才'],['明天我们（　）见。','再','在','才'],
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
  return select(seed, `选出最合适的一项。${noun} ____ ${ending}`, options,
    ['先找时间线索，再看主语执行动作还是承受动作。', level === 3 ?
      '区分两个过去动作的先后，并检查过去完成时中的被动结构。' : '被动语态里要检查 be 动词的时态、主语的单复数和过去分词。'],
    '分别核对时间、语态和动词形式。');
}

export function languageProblem({ grade, topic, difficulty: level, seed: s }) {
  switch (topic) {
    case 'reading': {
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
      return select(s,`选词填空。${subject} ____ ${object} every afternoon.`,
        [single ? third : base,single ? base : third,'to '+base],
        ['找出表示习惯的时间短语。','判断主语是不是第三人称单数，再检查词尾。'],
        '用主语和动词搭配着读一遍，检查是否要改变动词形式。');
    }
    case 'en-passive': return passive(s,level);
    default: throw new RangeError('暂不支持这个语言题型。');
  }
}
