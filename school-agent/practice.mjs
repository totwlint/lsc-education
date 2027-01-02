// Closed, offline practice. Rebuild the solution locally for each turn.
// Only the fields in publicQuestion may cross into a child's chat.
import { languageProblem } from './bank/language.mjs';
import { mathProblem } from './bank/math.mjs';
import { subjectProblem } from './bank/subjects.mjs';

const catalogue = [
  ['number-bonds', '整数加减', '数学', 1, 2, 'math.arithmetic'],
  ['compare', '比较多少', '数学', 1, 4, 'math.comparison'],
  ['equal-groups', '等组与平均分', '数学', 2, 4, 'math.groups'],
  ['rectangle', '长方形的周长', '数学', 3, 6, 'math.geometry'],
  ['decimal', '小数加减', '数学', 4, 6, 'math.decimals'],
  ['fraction-sum', '分数加减', '数学', 5, 6, 'math.fractions'],
  ['fraction-whole', '已知一部分求整体（五年级拓展）', '数学', 5, 6, 'math.fractions'],
  ['percentage', '求一个数的百分之几', '数学', 6, 7, 'math.percent'],
  ['signed', '有理数加减', '数学', 7, 9, 'math.signed'],
  ['equation', '一元一次方程', '数学', 7, 9, 'math.equations'],
  ['quadratic', '二次函数与顶点', '数学', 9, 9, 'math.quadratic'],
  ['hanzi', '选字填空', '语文', 1, 2, 'chinese.characters'],
  ['reading', '短文阅读与证据', '语文', 3, 9, 'chinese.reading'],
  ['en-word', '英语启蒙选词', '英语', 1, 2, 'english.vocabulary'],
  ['en-be', '一般现在时的 be 动词', '英语', 3, 6, 'english.be'],
  ['en-verb', '一般现在时的动词形式', '英语', 5, 9, 'english.verbs'],
  ['en-passive', '时态与被动语态', '英语', 9, 9, 'english.verbs'],
  ['ohm', '欧姆定律（纸面计算）', '物理', 9, 9, 'physics.ohm'],
  ['atoms', '化学式与原子计数', '化学', 9, 9, 'chemistry.atoms'],
  ['timeline', '历史时序与材料推断', '历史', 9, 9, 'history.timeline'],
  ['participation', '理性参与公共事务', '道德与法治', 9, 9, 'civics.participation'],
  ['fairness', '体育精神与公平竞赛', '体育与健康', 9, 9, 'pe.fairness'],
  ['scale', '地图比例尺（复习）', '地理', 9, 9, 'geography.scale'],
  ['ecology', '食物链与食物网（复习）', '生物学', 9, 9, 'biology.ecology'],
  ['algorithm', '算法与变量（复习）', '信息科技', 9, 9, 'it.algorithm'],
  ['composition', '画面构图与视觉重点（复习）', '艺术', 9, 9, 'art.composition']
].map(([id, name, subject, first, last, memoryTopic]) => ({
  id, name, subject, grades: Array.from({ length: last - first + 1 }, (_, i) => i + first), memoryTopic
}));

const maxSeed = 2147483647;
const subjects = [...new Set(catalogue.map(t => t.subject))];
const defaults = {
  数学: ['number-bonds', 'equal-groups', 'compare', 'rectangle', 'fraction-sum', 'percentage', 'signed', 'equation', 'quadratic'],
  语文: ['hanzi', 'hanzi', ...Array(7).fill('reading')],
  英语: ['en-word', 'en-word', 'en-be', 'en-be', ...Array(4).fill('en-verb'), 'en-passive']
};

function integer(value, min, max, label) {
  if (typeof value === 'string' && /^\d{1,10}$/.test(value)) value = Number(value);
  if (!Number.isInteger(value) || value < min || value > max) {
    throw new RangeError(`${label}请用 ${min} 到 ${max} 之间的整数。`);
  }
  return value;
}

export function listTopics({ grade, subject } = {}) {
  if (grade !== undefined) grade = integer(grade, 1, 9, '年级');
  if (subject !== undefined && !subjects.includes(subject)) throw new RangeError('请用 topics 查看可选学科。');
  return catalogue.filter(t => (grade === undefined || t.grades.includes(grade)) &&
    (subject === undefined || t.subject === subject)).map(t => ({ ...t, grades: [...t.grades] }));
}

function build({ id: sourceId, grade, subject, topic, difficulty = 1, seed = 1 } = {}) {
  grade = integer(grade, 1, 9, '年级');
  difficulty = integer(difficulty, 1, 3, '难度');
  seed = integer(seed, 0, maxSeed, '种子');
  const topics = listTopics({ grade, subject });
  if (topic === undefined) topic = defaults[subject ?? '数学']?.[grade - 1] ?? topics[0]?.id;
  const spec = topics.find(t => t.id === topic);
  if (!spec) throw new RangeError('当前年级或学科没有这一练习。请先用 topics 查可选知识点。');
  const options = { grade, subject: spec.subject, topic, difficulty, seed };
  const generate = spec.subject === '数学' ? mathProblem :
    ['语文', '英语'].includes(spec.subject) ? languageProblem : subjectProblem;
  const version = typeof sourceId === 'string' && sourceId.startsWith('p1:') ? 'p1' : 'p2';
  const id = `${version}:${grade}:${topic}:${difficulty}:${seed}`;
  const problem = generate({ ...options, id });
  const publicQuestion = {
    id, ...options, name: spec.name,
    memoryTopic: spec.memoryTopic, prompt: problem.prompt, unit: problem.unit ?? '',
    maxHints: problem.hints.length
  };
  return { publicQuestion, problem };
}

export function createQuestion(options) { return build(options).publicQuestion; }

// Shuffling the same choices does not give the student a new question.
export function questionStem(question) {
  return question.prompt.split('\nA. ')[0].replace(/\s/g,'');
}

function recover(question) {
  const { publicQuestion, problem } = build(question);
  if (Object.keys(publicQuestion).some(k => publicQuestion[k] !== question[k])) {
    throw new Error('题目与原记录不一致，请重新出题。');
  }
  return problem;
}

export function nextQuestion(question) {
  recover(question);
  for (let step = 1; step <= 20; step++) {
    const next = createQuestion({ ...question, seed: (question.seed + step) % (maxSeed + 1) });
    if (questionStem(next) !== questionStem(question)) return next;
  }
  throw new Error('暂时没有合适的新题。');
}

export function getHint(question, level = 1) {
  const { hints } = recover(question);
  return hints[integer(level, 1, hints.length, '提示级别') - 1];
}

// Only for an explicit explanation request in the local drill. Never put in publicQuestion.
export function explainQuestion(question) {
  const p=recover(question);
  const answer=p.choices?p.choices[p.correctIndex]:
    (p.denominator===1?String(p.numerator):p.numerator+'/'+p.denominator)+(p.unit||'');
  const relation=question.topic==='quadratic'&&question.difficulty===1 ?
    '对称轴经过顶点。把 x 换成 '+answer+'，括号内刚好等于 0，所以对称轴是 x = '+answer+'。':
    p.hints.join(' ')+' 这道题的参考结果是 '+answer+'。';
  return relation;
}

function normalize(value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  const raw = String(value);
  if (raw.length > 128) return '';
  // Do not apply NFKC to arbitrary symbols such as superscript digits.
  return raw.replace(/[！-～]/g, c => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
    .trim().replace(/[。.]$/, '').trim().toLowerCase();
}

// Parse answer literals only. BigInt cross products make equality exact.
function parseAmount(raw, { unit, topic, difficulty }) {
  let s = raw.replaceAll('−', '-');
  if (topic === 'equation' || topic === 'algorithm') s = s.replace(/^x\s*=\s*/, '');
  if (topic === 'quadratic') s = difficulty === 1 ? s.replace(/^[mx]\s*=\s*/, '') : s.replace(/^y\s*=\s*/, '');
  const aliases = { 安: ['安培','a'], 欧: ['欧姆','ω'], 千米: ['公里','km'], 米: ['m'], 厘米: ['cm'], 千克: ['kg'] };
  if (unit) {
    const suffix = [unit, ...(aliases[unit] ?? [])].find(v => s.endsWith(v));
    if (suffix) s = s.slice(0, -suffix.length).trim();
  }
  const mixed = /^(\d{1,12})(?: *又 *| +)(\d{1,12})\s*\/\s*(\d{1,12})$/.exec(s);
  if (mixed) {
    const [whole, n, d] = mixed.slice(1).map(BigInt);
    if (n === 0n || n >= d) return null;
    return [whole * d + n, d];
  }
  const fraction = /^([+-]?\d{1,12})\s*\/\s*(\d{1,12})$/.exec(s);
  if (fraction) {
    const [n, d] = fraction.slice(1).map(BigInt);
    return d === 0n ? null : [n, d];
  }
  const number = /^([+-]?)(\d{1,12})?(?:\.(\d{1,12}))?$/.exec(s);
  if (!number || (!number[2] && !number[3])) return null;
  const digits = number[3] ?? '';
  return [(number[1] === '-' ? -1n : 1n) * BigInt((number[2] ?? '') + digits), 10n ** BigInt(digits.length)];
}

function reply(status, feedback) { return { status, correct: status === 'correct', feedback }; }

export function checkAnswer(question, input) {
  const p = recover(question);
  const raw = normalize(input);
  if (!raw) return reply('invalid', '还没读到有效答案。可以试着回答，或先要一个提示。');
  if (p.choices) {
    let index = p.choices.findIndex(v => normalize(v) === raw);
    if (index < 0 && /^[a-c]$/.test(raw)) index = raw.charCodeAt(0) - 97;
    if (index < 0 || index >= p.choices.length) return reply('invalid', '请填一个选项字母，或原样写出这个选项。');
    if (index !== p.correctIndex) return reply('incorrect', p.retry);
    return reply('correct', '这次选对了。');
  }
  const amount = parseAmount(raw, question);
  if (!amount) return reply('invalid', '只填最后的数值，可以用小数或分数。若写单位，要与题目一致。');
  const [n, d] = amount;
  const same = (num, den = 1) => n * BigInt(den) === d * BigInt(num);
  if (same(p.numerator, p.denominator)) return reply('correct', '这次的数值算对了。');
  const clue = p.traps?.find(([v]) => same(v))?.[1];
  return reply('incorrect', clue ?? p.retry);
}

// The literal parser above is the boundary for callers supplying a structured
// answer. The conversational entry point only removes an explicit answer frame.
// Never search free text for any letter/number that happens to fit a key.
export function checkSpokenAnswer(question, input) {
  const direct = checkAnswer(question,input);
  if (direct.status !== 'invalid' || typeof input !== 'string' || input.length>128) return direct;
  const phrase = normalize(input).replace(/[!?。]+$/u,'').trim().replace(/吧$/u,'');
  if (!phrase || /[\r\n]/u.test(phrase)) return direct;
  const choice = question.prompt.includes('\nA. ');
  const exact = text => {
    let s=text.trim().replace(/^(?:这题|这一题|本题)\s*/u,'')
      .replace(/^(?:我的答案是|答案是|我觉得是|我认为是|应该是|我填的是|我填|我答|我写的是|我写|我算出来是|我算的是|我算出|结果是|等于)\s*[:：]?\s*/u,'');
    if (choice) {
      s=s.replace(/^(?:我选的是|我选择|我选|应该选|选项是|选择|选)\s*[:：]?\s*/u,'')
        .replace(/^([abc])\s*(?:选项|项)$/u,'$1');
    }
    return checkAnswer(question,s);
  };
  const answer=exact(phrase);
  if(answer.status!=='invalid')return answer;
  // One explicit self-correction in a turn counts as one final attempt. Both
  // sides must parse, so a multi-answer, quoted narrative or expression is not
  // turned into a guess. A bare revision is also useful after earlier feedback.
  const pieces=phrase.replace(/^(?:这题|这一题|本题)\s*/u,'').split(/\s*[,，。]\s*/u);
  if (pieces.length>3 || pieces.some(x=>!x)) return direct;
  const final=pieces.pop();
  const retracted=/^(?:不对|我?(?:说|写|选|算)错了)$/u.test(pieces.at(-1));
  if(retracted)pieces.pop();
  if(pieces.length>1 || (pieces.length && exact(pieces[0]).status==='invalid'))return direct;
  const revised=/^(?:我(?:想|要)?)?(?:把答案|答案)?(?:改成|改为|改选|更正为|更正成|改答案为|改答案成|更正[:：])\s*(.+)$/u.exec(final);
  if(revised)return exact(revised[1]);
  return retracted?exact(final):direct;
}

function cli([action, ...args]) {
  const usage = '可用命令为 topics、ask、hint、check、next。';
  const keys = {
    topics: ['grade', 'subject'],
    ask: ['grade', 'subject', 'topic', 'difficulty', 'seed']
  };
  const extra = { hint: ['level'], check: ['answer'], next: [] };
  if (!Object.hasOwn(keys, action) && !Object.hasOwn(extra, action)) throw new Error(usage);
  const allowed = Object.hasOwn(keys, action) ? keys[action] : keys.ask.concat(extra[action]);
  const options = {};
  for (let i = 0; i < args.length; i += 2) {
    const key = args[i].slice(2);
    if (!args[i].startsWith('--') || !allowed.includes(key) || Object.hasOwn(options, key) || args[i + 1] === undefined) {
      throw new Error('请检查参数名称、重复项和取值。');
    }
    options[key] = args[i + 1];
  }
  if (action === 'topics') return listTopics(options);
  const q = createQuestion(options);
  switch (action) {
    case 'ask': return q;
    case 'hint': return { id: q.id, hint: getHint(q, options.level) };
    case 'check': return { id: q.id, ...checkAnswer(q, options.answer) };
    case 'next': return nextQuestion(q);
  }
}
if (import.meta.main) {
  try {
    console.log(JSON.stringify(cli(process.argv.slice(2))));
  } catch (error) {
    console.log(JSON.stringify({ error: error.message }));
    process.exitCode = 2;
  }
}
