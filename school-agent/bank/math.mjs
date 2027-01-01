import { number } from './common.mjs';

const signedTerm = n => n < 0 ? ' − ' + (-n) : ' + ' + n;
const decimal = (n, places) => String(n).padStart(places + 1, '0').slice(0, -places)
  + '.' + String(n).padStart(places + 1, '0').slice(-places);

export function mathProblem({ grade, topic, difficulty: level, seed: s }) {
  const minus = s % 2 === 0;
  switch (topic) {
    case 'quadratic': {
      const h = (s % 7 + 1) * (minus ? -1 : 1);
      const k = ((s * 5) % 13 - 6) || 7;
      const a = (level === 1 ? 1 : 2 + s % 3) * (s % 3 === 0 ? -1 : 1);
      const vertex = `y = ${a === 1 ? '' : a === -1 ? '−' : a}(x${signedTerm(-h)})²${signedTerm(k)}`;
      const extreme = a > 0 ? '最小' : '最大';
      if (level === 1) {
        return number(`二次函数 ${vertex} 的图像的对称轴为 x = m。求 m 的值。`, h,
          ['对称轴经过顶点。试着找出哪一个 x 能让平方项等于零。', '把括号内的式子写成一个等于零的一元一次方程。'],
          '把你写的数代入括号，结果是零吗？', '', 1, [[-h, '再看括号里的符号。代入后，括号里的两项要恰好抵消。']]);
      }
      if (level === 2) {
        const lo = h + 1 + (s % 3), hi = lo + 2;
        return number(`二次函数 ${vertex} 在 ${lo} ≤ x ≤ ${hi} 时，y 的${extreme}值是多少？`,
          a * (lo - h) ** 2 + k,
          ['先找对称轴，再检查顶点是否在给定的区间内。', '比较两端点到对称轴的距离，再结合开口方向判断。'],
          '题目限定了 x 的范围。把符合条件的端点代入再比较。');
      }
      const formula = `y = ${a}x²${signedTerm(-2 * a * h)}x${signedTerm(a * h ** 2 + k)}`;
      return number(`已知二次函数 ${formula}，x 可以取任意实数。求 y 的${extreme}值。`, k,
        ['由二次项系数判断开口方向。最值出现在顶点。', '先提取二次项系数再配方，或者用 x = −b/(2a) 找到对称轴，再代回。'],
        '确认写的是顶点的纵坐标，并复核负数平方和括号。');
    }
    case 'fraction-whole': {
      const pairs = [[[1,4],[2,5],[1,3],[3,5]], [[3,7],[5,8],[4,9],[5,6]], [[7,12],[8,15],[7,10],[9,14]]][level - 1];
      const i = (s + 3) % 4;
      const [n,d] = pairs[(i + Math.floor(s / 4)) % pairs.length];
      const each = [4,20,6,8][i] + (Math.floor(s / 4) % 6);
      const left = (d - n) * each;
      const [start, unit, end] = [
        ['一根绳子，用去了它的','米','这根绳子原来长多少米？'],
        ['一本书已经读了全书的','页','这本书一共有多少页？'],
        ['一盒彩纸，用去了总数的','张','这盒原来有多少张彩纸？'],
        ['一袋大米，吃掉了原来的','千克','这袋大米原来重多少千克？']
      ][i];
      return number(`${start} ${n}/${d}，还剩 ${left} ${unit}。${end}`, each * d,
        ['画一条线段表示全部，按分母分成同样长的几份，再涂去用掉的几份。',
         `剩下的 ${left} ${unit}对应几份？先想每一份是多少，再想整条线段有几份。`],
        '用你的答案算一算，拿走题目说的那部分后，剩下的量对得上吗？', unit, 1,
        [[left * d,'你把剩下的量当成一份了吗？数一数没有涂掉的部分。'],[each, '你算到的是一份，题目问的是全部。']]);
    }
    case 'fraction-sum': {
      const pairs = [[[5,5],[7,7],[8,8],[9,9]], [[6,3],[8,4],[10,5],[12,4]], [[3,5],[5,7],[8,9],[7,9]]][level - 1];
      const [b,d] = pairs[s % pairs.length];
      let a = 1 + (s * 3) % (b - 1), c = 1 + (s * 7) % (d - 1);
      if (minus && a * d === b * c) a = a === 1 ? 2 : 1;
      const values = [a + '/' + b, c + '/' + d];
      if (minus && a * d < c * b) values.reverse();
      const n = minus ? Math.abs(a * d - c * b) : a * d + c * b;
      return number(`算一算，${values[0]} ${minus ? '−' : '+'} ${values[1]} 等于多少？可以写分数。`, n,
        ['先看看每一份的大小相同吗？', b === d ? '每一份的大小不变，只计算有多少份。' : '找到两个分母的公倍数，把两个分数化成同分母分数再算。'],
        '再检查两项的分母和运算符。通分时分子也要乘相同的数。', '', b * d);
    }
    case 'number-bonds': {
      const cap = grade === 1 ? [10,20,100][level-1] : [20,100,1000][level-1];
      const a = 1 + s % (cap / 2), b = 1 + (s * 3 + 2) % (cap / 2);
      return number(`${minus ? a + b : a} ${minus ? '−' : '+'} ${b} = ？`, minus ? a : a + b,
        ['先看符号。结果应该变大还是变小？', '可以画一排小圆点，或者先算到最接近的整十数。'],
        '可以用相反的运算检查。');
    }
    case 'compare': {
      const base = (grade === 1 ? 4 : 13) + (s * 5) % (grade === 1 ? 5 : 26);
      const diff = 1 + (s + 4) % (grade === 1 ? 4 : 9);
      const liang = minus ? base + diff : base, jie = minus ? base : base + diff;
      const statement = `小亮有 ${liang} 张画片，比小洁${minus ? '多' : '少'} ${diff} 张。`;
      const prompt = level === 1 ? statement + '小洁有几张？' : level === 2 ?
        statement + '两人一共有几张？' : statement + '小洁又得到了 2 张。现在两人一共有几张？';
      return number(prompt, level === 1 ? jie : jie + liang + (level === 3 ? 2 : 0),
        ['谁的画片多？给多的人画一条更长的线。', '先求小洁原来的张数，再看看问题问一个人还是两个人。'],
        '把两个人的张数分别写在名字下面，再读一遍问题。', '张');
    }
    case 'equal-groups': {
      const groups = 2 + (s % 8), each = 2 + (s * 5 + 2) % 8;
      const left = 1 + (s % (groups - 1));
      const prompt = level === 1 ? `有 ${groups} 个盒子，每盒有 ${each} 枚贴纸，一共有多少枚？` :
        level === 2 ? `把 ${each * groups} 枚贴纸平均放进 ${groups} 个盒子，每盒有多少枚？` :
        `把 ${each * groups + left} 枚贴纸尽量平均分给 ${groups} 人，每人分得一样多，剩下的不分。每人最多得多少枚？`;
      return number(prompt, level === 1 ? each * groups : each,
        ['题目告诉你的是总数还是每份的数量？', '想一想，份数乘每份的数量等于分出去的总数。'],
        '画几个小圈表示各组，再核对每组数量和总数。','枚');
    }
    case 'rectangle': {
      const w = 2 + s % 7, l = w + 1 + (s * 3) % 9, perimeter = 2 * (w + l);
      const prompt = level === 1 ? `长方形长 ${l} 厘米，宽 ${w} 厘米，周长是多少厘米？` :
        level === 2 ? `长方形周长 ${perimeter} 厘米，长 ${l} 厘米，宽是多少厘米？` :
        `把两个长 ${l} 厘米、宽 ${w} 厘米的长方形，沿一整条长边无重叠地拼在一起。新长方形的周长是多少厘米？`;
      return number(prompt, [perimeter,w,perimeter+2*w][level-1],
        ['先画出长方形，用手指沿着外圈走一遍。',level === 3 ? '两块拼在一起的边在里面，外圈的边一共有几段？' : '周长的一半等于一条长加一条宽。'],
        '只数图形外圈的边，别漏掉相对的另一条边。','厘米');
    }
    case 'decimal': {
      const places = level === 1 ? 1 : level, factor = 10 ** places;
      const a = 1 + (s * 41) % (factor * 8), b = 1 + (s * 17) % (factor * 4);
      return number(`${decimal(minus ? a + b : a, places)} ${minus ? '−' : '+'} ${decimal(b, places)} 等于多少？`,
        minus ? a : a + b, ['先把两个数的小数点对齐。', '从最右边算起，注意进位或借位。'],
        '检查个位和十分位有没有对齐。','',factor);
    }
    case 'percentage': {
      const rates = [[10,20,25,50],[15,35,45,65],[12,28,64,84]][level-1];
      const total = (1 + s % 8) * 100, rate = rates[(s + Math.floor(s / 8)) % 4];
      return number(`图书角共有 ${total} 本书，其中科普书占 ${rate}%。科普书有多少本？`, total * rate / 100,
        ['这里的百分比是把什么看作全部？', '想一想每一百本中有多少本科普书，再数有几个一百。'],
        '科普书的数量除以总本数，得到的比率和题里一致吗？','本');
    }
    case 'signed': {
      const a = 2 + s % 23, b = 1 + (s * 9) % 25, c = 1 + s % 11;
      const prompt = [`−${a} + ${b}`,`−${a} − (−${b})`,`−${a} − (${b} − ${c})`][level-1];
      return number(`计算 ${prompt}。`,level === 3 ? -a-b+c : -a+b,
        ['画一条数轴，标出起始位置。','先处理括号，再把减法写成加相反数。'],
        '留意减去的是正数还是负数，检查移动方向。');
    }
    case 'equation': {
      const x = (1 + s % 8) * (level > 1 && minus ? -1 : 1);
      const a = 3 + s % 5, b = 1 + (s * 5) % 9, c = level === 3 ? a - 1 : 0;
      const left = level === 2 ? `${a}(x − ${b})` : `${a}x + ${b}`;
      const right = c ? `${c}x${signedTerm((a - c) * x + b)}` : String(level === 2 ? a*(x-b) : a*x+b);
      return number(`解方程 ${left} = ${right}，求 x。`,x,
        ['观察等号两边，先把含 x 的项集中在一边。', '等式两边做相同的运算，最后把 x 的系数化为 1。'],
        '把你得到的 x 分别代入两边，看看两边的值相等吗？');
    }
    default: throw new RangeError('暂不支持这个数学题型。');
  }
}
