import { number, select } from './common.mjs';
import { scenarioExtension } from './scenarios.mjs';

// The supplied materials are classroom scenarios, not advice about real cases.
const events = [
  ['英国议会通过《权利法案》',1689], ['美国发表《独立宣言》',1776], ['法国大革命爆发',1789],
  ['《南京条约》签订',1842], ['日本明治维新开始',1868], ['《马关条约》签订',1895],
  ['辛亥革命爆发',1911], ['第一次世界大战爆发',1914], ['五四运动爆发',1919],
  ['中国共产党成立',1921], ['联合国成立',1945], ['中华人民共和国成立',1949]
];

function timeline(seed, level) {
  const start = seed % (events.length - 3);
  const cards = events.slice(start, start + 4);
  const rows = cards.map(([name, year]) => name + '（' + year + '年）');
  const [a,b,c,d] = cards.map(r => r[0]);
  const intro = '根据展板资料作答。\n' + [rows[1],rows[3],rows[0],rows[2]].join('，') + '。';
  if (level === 1) return select(seed, intro + '哪一项发生最早？', [a,c,d],
    ['找出各项对应的年份。','这些都是公元后的年份，先对比世纪，再比较具体年份。'],
    '展板的排列顺序不代表时间顺序。');
  if (level === 2) return select(seed, intro + '哪一项发生在“' + b + '”之后、“' + d + '”之前？',
    [c,a,d], ['先圈出两个时间界限。','时间正好等于某个界限，也不符合“之后”或“之前”。'],
    '对照时间轴检查两个条件是否同时满足。');
  return select(seed, intro + '只根据这些资料，哪一项判断有足够依据？',
    [b + '早于' + c, a + '直接导致' + d, c + '与' + b + '发生在同一年'],
    ['区分材料直接给出的信息和需要补充的证据。','先后顺序能单独证明因果关系吗？再核对各事件的年份。'],
    '把选项逐一对照年份，看看哪些判断超出了材料。');
}

const participation = [
  ['延长阅览室开放时间','不同年级的借阅需求和管理员排班','只问每天最后离开的同学','只统计书架上的书有多少本'],
  ['把闲置空地改成球场','附近居民与运动者的意见及高峰时段的使用情况','只询问校队队员','只参考别的城市球场的照片'],
  ['调整社区巴士班次','早晚各站客流与不同出行者的意见','只统计一个站在中午的客流','只比较车身颜色'],
  ['给教学楼增设饮水点','各层课间排队时间和不同楼层的需求','只询问自己班的同学','只统计教学楼外的树木数量']
];
const sports = [
  ['接力赛','交接是否在规定区域内','交接点的录像','用最终成绩判断交接位置','询问没有看见交接的队友'],
  ['篮球赛','投篮出手是否早于终场信号','带有同步计时信息的投篮录像','按谁的得分多来判断','只看球落入篮筐后的画面'],
  ['跳远比赛','起跳时脚是否越过起跳线','拍清脚和起跳线的录像','根据落点远近反推脚的位置','只看落地时的照片'],
  ['羽毛球比赛','球落地的位置是否在界内','清晰记录首次落点和边线的录像','按观众的欢呼声大小决定','只看发球前的站位']
];
const art = [
  ['在一排深灰色屋顶中突出一扇窗','明暗对比','把窗画成浅色，保留周围的深灰色','让窗和屋顶的明暗更接近','让每一扇窗都同样明亮'],
  ['让目光沿小路移向远处的塔','引导线','让路的两条边线朝塔的方向延伸','让道路在画面外侧结束并远离塔','把路完全藏在草丛中'],
  ['让一只纸船在大片水面上显得孤单','留白','让小船周围保留大面积简洁的水面','让同样大小的船排满画面','用密集花纹填满每一处水面'],
  ['用大小变化表现同样高的路灯向远处延伸','近大远小','把近处的灯画得大些，远处的灯逐渐变小','让所有灯的大小完全一样','让远处的灯比近处更大']
];

// Avoid reusing the same answer set across four unrelated cases at level 3.
// Index by the issue in the legacy arrays above so the supplied facts fit it.
const consultationReview = [
  ['会上只有经常晚归还书的同学。哪种记录更准确？','注明到会者范围，再核对其他读者的需要和排班','写成所有读者一致同意延长时间','把希望延长的时长直接当成已确定的开放时间'],
  ['球员赞成改建，附近住户担心噪声。怎样记录有利于下一次协商？','分别列出两方理由和待核实的噪声影响','只记录球员人数，省去居民的顾虑','把担心噪声写成已经发生的超标事实'],
  ['现有数据只有周末乘客量。要调整工作日早班车，先补什么？','补查工作日早高峰各站候车人数','把周末客流直接当作工作日客流','只增加周末晚班车的调查次数'],
  ['新饮水点启用后，怎样评估原有的排队问题是否缓解？','比较启用前后相同课间的排队时长','数一数新设备有几个出水口','询问安装人员机器外观是否美观']
];
const contestReview = [
  ['有两段录像，一段只拍到终点。怎样复核？','对照标线检查完整交接过程','按终点冲线先后判断交接位置','由两队支持者各投一次票'],
  ['赛前约定以实际出手时刻为准。哪项做法最符合规则？','把球离手的画面和终场信号对时','一律用球落入篮筐的时间','只听看台何时开始欢呼'],
  ['助理记录员发现本班选手的起跳录像也有争议，应该怎么做？','同样提交能看清起跳线的完整片段','只提交对手脚步的录像','只给本班队员增加一次机会'],
  ['双方已约定裁判可看录像复核，但唯一录像被人挡住了。哪种记录最准确？','说明画面遮挡，无法据此核实落点','把没有拍到界外写成确定界内','把没有拍到界内写成确定界外']
];

function situation(topic, seed, level, slot, legacy) {
  const i = (slot + 3) % 4;
  if (topic === 'participation') {
    const [issue, evidence, bias, irrelevant] = participation[i];
    const title = `模拟议事会正在讨论是否${issue}。`;
    const [review,...reviewOptions]=consultationReview[i];
    const [ask, options] = [
      ['哪种调查更能反映实际需要？',['了解' + evidence, bias, irrelevant]],
      ['已有一组同学提交了支持意见。下一步怎样提高建议的代表性？',
        ['补查' + evidence, '直接用支持者人数代表所有人的意见', '再找几位立场相同的人重复发言']],
      !legacy?[review,reviewOptions]:['第一次讨论只有支持者到场，怎样形成便于继续协商的纪要？',
        ['标明样本局限，整理理由并列出待核实事项','将到场者一致同意写为全体一致同意','只写结论，省略仍待收集的意见']]
    ][level-1];
    return select(seed, title + ask, options,
      ['想想谁会受影响，谁的声音可能还没有出现。','把已知事实和推测分开，检查样本能代表哪些人。'],
      '比较调查范围和结论的范围，它们相称吗？');
  }
  if (topic === 'fairness') {
    const [sport, issue, record, bias, irrelevant] = sports[i];
    const title = `校内${sport}中，双方对“${issue}”意见不同。`;
    const [review,...reviewOptions]=contestReview[i];
    const [ask, options] = [
      ['哪项证据最直接？',[record,bias,irrelevant]],
      ['赛前约定由裁判按同一标准复核。队长该怎样做？',
        ['按流程说明争议并提交' + record,'由两队人气投票代替复核','请本队自行宣布结果']],
      !legacy?[review,reviewOptions]:['按赛前公布的办法，双方可提交资料，由裁判统一复核。若本队领先，哪种处理仍体现公平？',
        ['即使对本队不利也按同一办法提交完整记录','只提交有利片段并隐去前后画面','请裁判只对落后的队伍使用复核程序']]
    ][level-1];
    return select(seed, title + ask, options,
      ['分清需要核实的事实和双方希望得到的结果。','交换双方立场，这种做法仍然站得住脚吗？'],
      '检查证据是否直接，标准对双方是否一致。');
  }
  const [goal, technique, right, wrong, other] = art[i];
  if (level === 1) return select(seed, `美术课要${goal}。哪一项更符合要求？`, [right,wrong,other],
    ['先确定观众要看见的重点。','想象三种画面的视线落点，哪一种与目标吻合？'],
    '逐项对照题目指定的画面效果。');
  if (level === 2) return select(seed, `为了${goal}，小组决定${right}。主要运用了什么方法？`,
    [technique,art[(i+1)%4][1],art[(i+2)%4][1]],
    ['画面主要改变了明暗、方向、空间还是大小？','把画面发生的变化与构图术语逐个配对。'],
    '找出题干中最具体的画面变化。');
  return select(seed, `创作目标是${goal}。草图的做法是${wrong}。哪一项修改更切合目标？`,
    [right,other,'保留原有关系，只改画框颜色'],
    ['判断现有草图与目标冲突在哪里。','比较各项对画面主体和环境关系的影响。'],
    '先忽略个人喜好，根据创作目标判断。');
}

const extraWebs = [
  // One food source shared by two predators. All relationships used in the
  // question are printed, including the routes unaffected by a local absence.
  ['水稻','稻飞虱','蜘蛛','蛙','蛇'],
  ['浮游植物','水蚤','小鱼','虾','大鱼'],
  ['草','田鼠','蛇','猫头鹰','鹰'],
  ['菜叶','菜青虫','食虫鸟','螳螂','蛇'],
  ['树叶','毛毛虫','山雀','杜鹃鸟','鹰'],
  ['苹果树','蚜虫','瓢虫','草蛉幼虫','食虫鸟']
];

function webExtension(seed,level){
  const [plant,food,left,right,top]=extraWebs[seed%10-4];
  const chain=[plant,food,left,top].join(' → ');
  const stem='只根据这个简化食物网答题，箭头由被吃者指向取食者。\n'+
    chain+'\n'+[plant,food,right].join(' → ')+'\n';
  const [ask,options]=[
    [right+'直接取食哪一种生物？',[food,plant,left]],
    ['谁与'+left+'直接争夺同一种食物？',[right,food,top]],
    ['若'+right+'暂时消失，哪一条从生产者到'+top+'的完整路径仍然存在？',
      [chain,[plant,left,top].join(' → '),[plant,food,top].join(' → ')]]
  ][level-1];
  return select(seed,stem+ask,options,
    ['读清箭头方向，再沿每一条路径找直接相邻的生物。','只使用图中给出的箭头，核对每一步的食物来源。'],
    '检查是否跳过了一段取食关系。');
}

export function subjectProblem({topic, difficulty: level, seed: s, id}) {
  const legacy=id?.startsWith('p1:');
  switch (topic) {
    case 'timeline': return timeline(s, level);
    case 'participation':
    case 'fairness':
    case 'composition': {
      const slot=legacy?s%4:s%10;
      return slot<4?situation(topic,s,level,slot,legacy):scenarioExtension(topic,s,level);
    }
    case 'ohm': {
      const r = 2 + s % 9, i = 1 + (s * 7) % 4, u = r * i;
      const questions = [
        [`电压为 ${u} 伏，电阻为 ${r} 欧，电流是多少安？`,i,'安'],
        [`电压为 ${u} 伏，电流为 ${i} 安，电阻是多少欧？`,r,'欧'],
        [`第一次电压为 ${u} 伏，电流为 ${i} 安。第二次电压变为 ${u + r} 伏，电流是多少安？`,i+1,'安']
      ];
      const [prompt,n,unit] = questions[level-1];
      return number('纸面题。某定值电阻的阻值不变。' + prompt,n,
        ['将电压、电流、电阻分别标成 U、I、R，圈出要求的量。',
         level === 3 ? '先用第一次的数据求电阻，再用相同的电阻计算第二次的电流。' : '根据 U = IR，把要求的量单独放在等式一边。'],
        '检查电压是否等于电流与电阻的乘积。',unit);
    }
    case 'atoms': {
      const [formula, atom, count, total] = [
        ['H₂O','氢',2,3],['CO₂','氧',2,3],['NH₃','氢',3,4],['CH₄','氢',4,5],
        ['C₂H₆','氢',6,8],['C₆H₁₂O₆','氧',6,24],['N₂','氮',2,2],
        ['CO','氧',1,2],['H₂O₂','氢',2,4],['C₂H₅OH','氢',6,9],
        ['C₃H₈','碳',3,11],['CH₃COOH','氧',2,8]
      ][s % (legacy?6:12)];
      const copies = level === 1 ? 1 : 2 + (s * 7) % 5;
      const ask = level === 3 ? '各元素的原子总数是多少个' : '一共有多少个' + atom + '原子';
      return number(`只读化学式。${copies} 个 ${formula} 分子中，${ask}？`,(level === 3 ? total : count) * copies,
        ['先看一个分子。元素符号右下角的数表示该元素的原子个数，没有数字时记作 1。',
         level === 3 ? '先把一个分子中的各类原子个数相加，再考虑分子个数。' : '分清题目问的是哪一种原子，再看有几个分子。'],
        '再检查元素符号、下标和分子个数。','个');
    }
    case 'scale': {
      const cm = 2 + s % 8, ratio = (2 + (s * 7) % 8) * 100000;
      const km = cm * ratio / 100000, divisor = [1,2,4][level-1];
      const prompt = level === 1 ? `图上两地相距 ${cm} 厘米，实地直线距离是多少千米？` :
        level === 2 ? `两地实地直线距离为 ${km} 千米，图上相距多少厘米？` :
        `图上两地相距 ${cm} 厘米。改画到 1∶${ratio / divisor} 的地图上，两地相距多少厘米？`;
      return number(`地图比例尺为 1∶${ratio}，${prompt}`, level === 1 ? km : level === 2 ? cm : cm*divisor,
        ['先读比例尺，想一想图上 1 厘米在实地是多少厘米。',level === 3 ?
          '两幅图表示的实地距离相同，分别列式比较。' : '图上和实地的长度要先统一单位。1 千米等于 100000 厘米。'],
        '检查图上长度、实地长度和单位的关系。', level === 1 ? '千米' : '厘米');
    }
    case 'ecology': {
      if(!legacy && s%10>=4)return webExtension(s,level);
      const [producer,prey,other,predator,top] = [
        ['草','蝗虫','毛毛虫','食虫鸟','鹰'],['小麦','蚜虫','麦叶蜂幼虫','食虫鸟','鹰'],
        ['水草','螺','植食性小鱼','肉食性大鱼','水鸟'],['白菜','菜青虫','蝗虫','蛙','蛇']
      ][legacy?s%4:s%10];
      const intro = `简化食物网中，箭头由被吃者指向取食者。只考虑以下两条路径。\n${producer} → ${prey} → ${predator} → ${top}\n${producer} → ${other} → ${predator} → ${top}\n`;
      const [ask,options] = [
        ['谁直接取食' + prey + '？',[predator,producer,top]],
        [prey + '与哪一种生物直接竞争同一种食物？',[other,predator,top]],
        ['假如' + prey + '暂时消失，哪条完整路径仍存在？',[
          [producer,other,predator,top].join(' → '), [producer,predator,top].join(' → '),[producer,other,top].join(' → ')]]
      ][level-1];
      return select(s, intro + ask, options,
        ['先按箭头方向读出谁吃谁。','用手指沿路径逐段检查，不能凭空增加图中没有的连接。'],
        '分清直接取食与间接联系，再看每条箭头。');
    }
    case 'algorithm': {
      const start = 1 + s % 11, times = 3 + s % 4, add = 1 + (s * 7) % 5;
      const operation = level === 1 ? `把 x 加 ${add}` : level === 2 ? `先把 x 乘 2，再把 x 加 ${add}` :
        `如果本轮开始时 x 是偶数，就把 x 除以 2，否则把 x 加 ${2 * add + 1}`;
      let x = start;
      for (let i = 0; i < times; i++) {
        if (level === 1) x += add;
        else if (level === 2) x = 2 * x + add;
        else x = x % 2 === 0 ? x / 2 : x + 2 * add + 1;
      }
      return number(`x 初始为 ${start}。重复 ${times} 轮，每轮都执行以下操作并更新 x。${operation}。最后输出 x 的值是多少？`, x,
        ['列一张草稿表，记下轮次和当轮结束时的 x。','初始值放在第 0 轮。下一轮总是从上一轮的结果开始。'],
        '核对执行轮数，并检查每一轮使用的是不是最新的值。');
    }
    default: throw new RangeError('暂不支持这个题型。');
  }
}
