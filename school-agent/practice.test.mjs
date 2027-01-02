import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { listTopics, createQuestion, getHint, checkAnswer, nextQuestion } from './practice.mjs';
import { mathProblem } from './bank/math.mjs';
import { languageProblem } from './bank/language.mjs';
import { subjectProblem } from './bank/subjects.mjs';

const expected = (q, input, status = 'correct') => {
  const result = checkAnswer(q, input);
  assert.deepEqual(Object.keys(result).sort(), ['correct','feedback','status']);
  assert.equal(result.status, status, q.id + ' ' + input + ' ' + q.prompt);
  assert.equal(result.correct, status === 'correct');
  assert.ok(result.feedback.length > 0);
};

test('九年级十二科默认题，按题意独立核对答案', () => {
  const key = {
    数学: 'm=2', 语文: '小读者踩上去刚好够到上层的书', 英语: 'were taken',
    物理: '4A', 化学: '2个', 历史: '美国发表《独立宣言》',
    道德与法治: '了解不同年级的借阅需求和管理员排班',
    体育与健康: '交接点的录像', 生物学: '食虫鸟', 地理: '27km',
    信息科技: 'x=14', 艺术: '把窗画成浅色，保留周围的深灰色'
  };
  assert.deepEqual(new Set(listTopics({grade:9}).map(t => t.subject)), new Set(Object.keys(key)));
  const letters = new Set();
  for (const [subject, answer] of Object.entries(key)) {
    const q = createQuestion({grade:9, subject});
    expected(q,answer);
    if (q.prompt.includes('A. ')) letters.add('ABC'.split('').find(c => checkAnswer(q,c).correct));
  }
  assert.equal(letters.size, 3);
  for (let grade = 1; grade <= 9; grade++) {
    for (const subject of ['数学','语文','英语']) assert.equal(createQuestion({grade,subject}).subject,subject);
  }
});

test('扩容后的七个初三题型，多起点连续8题的去选项题干都不同',()=>{
  const topics=['reading','en-passive','participation','fairness','composition','ecology','atoms'];
  for(const topic of topics)for(const difficulty of [1,2,3])for(const seed of [0,1,5,8,11,14,23]){
    let q=createQuestion({grade:9,topic,difficulty,seed});
    const stems=new Set();
    for(let i=0;i<8;i++){
      assert.match(q.id,/^p2:/);
      const stem=q.prompt.split('\nA. ')[0].replace(/\s+/g,'');
      assert(!stems.has(stem),'重复题干 '+q.id);
      stems.add(stem);
      q=nextQuestion(q);
    }
  }
});

test('扩容前的231个 p1 题目，公开对象、提示和判分字节摘要不变',()=>{
  // Recorded from the previous local generator before editing the seven banks.
  const recorded={
    'reading':'207db34bdbc296a51c19026d9118b026cc56f3a3e04a6a4ab77366e5db4e1855',
    'en-passive':'550d4108a03c15fef3c760033af9ef4ad2c7fa854b0569f8b6bc398b35eef039',
    'participation':'311990af7c819e541a6a1f83a3a3ac543299eb45f477e3fbce177ef55330191e',
    'fairness':'009535ba2be9434b692c081f220e1b6c1264e259dc4a85b1fbf1359b80d4c56c',
    'composition':'b917eef5129bf4e8885e30a94f75f99fd310fc6959fa572354341309f3b4fbf1',
    'ecology':'1766b49c0e14554bd41d0467673ad9b1c2f3bbfed87bdbb93467a05f041cfe9a',
    'atoms':'ef88e87732272fd766797631e88e67de578bd60a9b3ac380f31d606952a7b835'
  };
  for(const [topic,digest] of Object.entries(recorded)){
    const hash=createHash('sha256');
    for(const difficulty of [1,2,3])for(const seed of [0,1,5,6,7,8,9,10,11,42,2147483647]){
      const id='p1:9:'+topic+':'+difficulty+':'+seed;
      const q=createQuestion({grade:9,topic,difficulty,seed,id});
      const feedback=['A','B','C','1','2','3','4','5','6','10','15'].map(value=>checkAnswer(q,value));
      hash.update(JSON.stringify([q,getHint(q,1),getHint(q,2),feedback]));
    }
    assert.equal(hash.digest('hex'),digest,topic);
  }
});

test('所有年级、学科、题型、难度，固定种子重现、提示、判分与变式', () => {
  const fields = ['id','grade','subject','topic','difficulty','seed','name','memoryTopic','prompt','unit','maxHints'].sort();
  const seeds = [...Array.from({length:24},(_,i)=>i), 42, 99, 2147483647];
  for (const t of listTopics()) {
    for (const grade of t.grades) for (const difficulty of [1,2,3]) for (const seed of seeds) {
      const q = createQuestion({grade,topic:t.id,difficulty,seed});
      assert.deepEqual(Object.keys(q).sort(),fields);
      assert.match(q.memoryTopic,/^[a-z]+\.[a-z]+$/);
      assert.equal(q.memoryTopic,t.memoryTopic);
      assert.equal(q.maxHints,2);
      assert.equal(q.subject,t.subject);
      assert.ok(q.prompt.length > 6);
      assert.doesNotMatch(q.prompt,/undefined|NaN|Infinity|正确答案/);
      assert.deepEqual(createQuestion(q),q);
      const q2 = nextQuestion(JSON.parse(JSON.stringify(q)));
      assert.notEqual(q2.prompt,q.prompt);
      assert.equal(q2.topic,q.topic);
      assert.equal(q2.difficulty,q.difficulty);
      assert.equal(q2.grade,q.grade);
      const generate = q.subject === '数学' ? mathProblem :
        ['语文','英语'].includes(q.subject) ? languageProblem : subjectProblem;
      const p = generate(q);
      assert.equal(getHint(q),p.hints[0]);
      assert.equal(getHint(q,'2'),p.hints[1]);
      assert.ok(p.hints.every(h => h.length > 5 && !/undefined|正确答案/.test(h)));
      assert.notEqual(...p.hints);
      if (p.choices) {
        assert.equal(new Set(p.choices.map(v => v.toLowerCase())).size, 3);
        for (const [index, option] of p.choices.entries()) {
          const status = index === p.correctIndex ? 'correct' : 'incorrect';
          expected(q,'ABC'[index],status);
          expected(q,option,status);
        }
        expected(q,'D','invalid');
      } else {
        const den = p.denominator;
        assert.ok(Number.isSafeInteger(p.numerator) && Number.isSafeInteger(den) && den > 0);
        expected(q,p.numerator * 3 + '/' + den * 3 + q.unit);
        expected(q,p.numerator + 1 + '/' + den,'incorrect');
      }
    }
  }
});

test('五年级分数应用题，整根、每份、错误倍率和迁移', () => {
  const q = createQuestion({grade:5,topic:'fraction-whole'});
  assert.match(q.prompt,/绳子.*1\/4.*12 米/);
  for (const input of ['１６ 米。','16','32/2','16.00 m','+16.0','48/3米',16]) expected(q,input);
  expected(q,'48','incorrect');
  assert.match(checkAnswer(q,'48').feedback,/一份/);
  assert.doesNotMatch(checkAnswer(q,'48').feedback + getHint(q) + getHint(q,2),/16/);
  expected(q,'4','incorrect');
  const next = nextQuestion(q);
  assert.match(next.prompt,/书.*2\/5.*60 页/);
  expected(next,'100 页');
  for (let seed=0; seed<200; seed++) for (let difficulty=1; difficulty<=3; difficulty++) {
    const v = createQuestion({...q,seed,difficulty});
    const [a,b,c] = v.prompt.match(/\d+/g).map(Number);
    expected(v,c*b/(b-a));
  }
});

test('独立读题复核分数、二次函数和欧姆定律', () => {
  for (let seed=0; seed<80; seed++) for (let difficulty=1; difficulty<=3; difficulty++) {
    const create = topic => createQuestion({topic,seed,difficulty,grade:topic==='fraction-sum'?5:9});
    const q = create('fraction-sum');
    const [a,b,c,d] = q.prompt.match(/\d+/g).map(Number);
    const sign = q.prompt.includes('−') ? -1 : 1;
    expected(q, (a*d+sign*b*c)+'/'+(b*d));
    const p = create('quadratic');
    const equation = p.prompt.replaceAll('−','-').replaceAll(' ','');
    if (difficulty === 1) {
      const offset = Number(equation.match(/x([+-]\d+)\)/)[1]);
      expected(p, -offset);
      expected(p, offset, 'incorrect');
    } else if (difficulty === 2) {
      const [a,b,c,lo,hi] = equation.match(/-?\d+/g).map(Number);
      const evaluate = x => a*(x+b)**2+c;
      expected(p, (a>0 ? Math.min : Math.max)(evaluate(lo),evaluate(hi)));
    } else {
      const [a,b,c] = equation.match(/-?\d+/g).map(Number);
      expected(p,(4*a*c-b*b)/(4*a));
    }
    const r = create('ohm');
    const [u,n,u2] = r.prompt.match(/\d+/g).map(Number);
    expected(r,difficulty===3 ? (u2 * n / u) : (u / n));
  }
});

test('严格数值、单位、文本格式，未识别的表达不计错', () => {
  const q = createQuestion({grade:5,topic:'fraction-whole'});
  for (const value of ['',null,{},NaN,true,undefined,'16千米','16米米','1600厘米','16-0','2 ** 4','16e0',
    '32/0','16,0','16^1','1⁶','process.exit(0)','16'+' '.repeat(127),'16又1/0','16又2/2','16又0/2','请给答案']) {
    expected(q,value,'invalid');
  }
  expected(q,'16.000000000001','incorrect');
  const sum = createQuestion({grade:5,topic:'fraction-sum',seed:9});
  expected(sum,'1 又 1/7');
  expected(sum,'1又1/7');
  expected(sum,'1 1 / 7');
  expected(sum,'1.142857','incorrect');
  expected(sum,'８／７。');
  const ohm = createQuestion({grade:9,topic:'ohm',difficulty:2});
  expected(ohm,'3Ω');
  expected(ohm,'3 欧姆');
  expected(ohm,'3安','invalid');
  const eq = createQuestion({grade:9,topic:'equation',difficulty:2,seed:2});
  expected(eq,'Ｘ ＝ −３');
  const en = createQuestion({grade:9,subject:'英语'});
  expected(en,'ＷＥＲＥ ＴＡＫＥＮ');
});

test('拒绝不匹配的学科、题目改写、越界参数和错误提示级别', () => {
  const q = createQuestion({grade:9});
  for (const options of [
    {}, {grade:10}, {grade:-1}, {grade:0}, {grade:1.5}, {grade:'1e0'}, {grade:NaN},
    {grade:8,topic:'atoms'}, {grade:9,topic:'atoms',subject:'数学'}, {grade:4,subject:'物理'},
    {grade:3,subject:'__proto__'}, {grade:9,topic:'toString'}, {grade:4,difficulty:4},
    {grade:9,difficulty:null}, {grade:9,seed:2147483648}, {grade:9,seed:-1}
  ]) assert.throws(()=>createQuestion(options),RangeError);
  assert.deepEqual(listTopics({grade:8,subject:'物理'}),[]);
  for (const level of [-1,0,3,1.1,'1e0']) assert.throws(()=>getHint(q,level));
  for (const field of ['prompt','id','name','unit','memoryTopic','maxHints']) {
    const altered = {...q,[field]:'changed'};
    assert.throws(()=>checkAnswer(altered,'2'));
    assert.throws(()=>nextQuestion(altered));
    assert.throws(()=>getHint(altered));
  }
  const topics = listTopics();
  topics[0].grades.splice(0);
  assert.ok(listTopics()[0].grades.length);
});

test('命令行 JSON 输出与参数拒绝', () => {
  const cli = (expectedExit,...args) => {
    const child = spawnSync(process.execPath,[fileURLToPath(new URL('./practice.mjs',import.meta.url)),...args],{
      encoding:'utf8',windowsHide:true,shell:false
    });
    assert.equal(child.status,expectedExit,child.stderr + child.stdout);
    return JSON.parse(child.stdout);
  };
  const args = ['--grade','9','--subject','数学'];
  assert.deepEqual(cli(0,'topics',...args),listTopics({grade:9,subject:'数学'}));
  const q = createQuestion({grade:9});
  assert.deepEqual(cli(0,'ask',...args),q);
  assert.deepEqual(cli(0,'next',...args),nextQuestion(q));
  assert.equal(cli(0,'hint',...args,'--level','2').hint,getHint(q,2));
  assert.equal(cli(0,'check',...args,'--answer','2').status,'correct');
  assert.equal(cli(0,'check',...args,'--answer','-2').status,'incorrect');
  assert.ok(cli(2,'ask',...args,'--grade','7').error);
  assert.ok(cli(2,'ask',...args,'--key','1').error);
  assert.ok(cli(2,'__proto__').error);
});
