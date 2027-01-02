// Match only ephemeral, anonymised learning terms. No session storage.
const fold=s=>s.normalize('NFKC').toLowerCase().replace(/[\s，。？！、,.!?“”‘’]/gu,'');
const clues={
 s05:/顶点.*(?:范围|区间|最[大小]|答案|算不算|能不能)|(?:范围|区间|最值).*顶点/,
 s11:/平方厘米.*平方米|cm2.*m2|压强.*面积/,
 s23:/降温.*(?:结晶|析出|几克|多少克)|晶体.*析出/,
 h03:/(?:这个词|限定词|大约|这两个字|这个字|可能).{0,9}(?:删|去掉|拿掉)|删掉.*(?:词|意思)/,
 h09:/(?:漏|忘|名词|复数).{0,6}(?:加|写|填)?s$|名词.*复数/,
 h12:/(?:词|空|动词).*(?:过去式|忘.*时态)/,
 s02:/两段.*速度.*平均/,s12:/抽.*不放回|不放回.*概率/,s17:/切线.*垂直|直角.*切线/,
 s20:/移项.*变号/,s22:/边.*比.*面积.*比/,s25:/末温.*温升/,
 h10:/听.*改口|改口.*时间/,h11:/被动.*分词/,h06:/作文.*跑题/,h07:/时间表.*条件/,
 o07:/等高线.*陡/,o20:/累计.*用时/
};
const analogies={
 s05:'比如只在第 2 到第 4 站之间找最低处。全线最低处在第 6 站，你能选它吗？先划出允许的那一段。',
 s11:'想象一块边长 1 米的方砖。每边分成 100 格，一共 100 行，每行 100 格。一小格占整块的几分之一？',
 s23:'把水想成一排座位。降温后座位减少，先算剩下多少座位，再看原来坐着的人有没有多出来。',
 h03:'“大约十分钟”和“十分钟”都能用来描述九分半吗？试着找一个只符合其中一种说法的情况。',
 h09:'把 one book 换成 two books。数量变了，名词尾巴也要跟着检查。换成 water 就不能照搬。',
 h12:'先遮住空格，看故事发生在昨天还是现在。把 I walk to school 改成昨天发生的事，哪个词要变？'
};
export function match(rows,topic){
 if(!topic)return rows;
 const t=fold(topic);
 if(!t)return [];
 const exact=rows.filter(r=>[r.topic,r.goal,...r.aliases].some(s=>fold(s)===t));
 if(exact.length)return exact;
 if(/第三人称|三单|求根公式|顶点式|顶点坐标/.test(t))return [];
 const keyed=rows.filter(r=>clues[r.id]?.test(t));
 if(keyed.length)return keyed;
 return rows.filter(r=>[r.topic,...r.aliases].some(s=>fold(s).length>=3&&t.includes(fold(s))));
}
export function help(r,level){
 if(level===1)return {hint:r.hint};
 if(level===2)return {hint:analogies[r.id]??r.rule,style:'换一种说法，联系学生已写的一步'};
 return {hint:analogies[r.id]?r.rule:r.probe,style:'用不同材料演示第一步，保留原题最后一步给孩子，不继续反问'};
}
