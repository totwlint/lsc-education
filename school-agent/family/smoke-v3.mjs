// Run only against the extracted release. No personal data or network.
import {strict as a} from 'node:assert';
import {readFileSync} from 'node:fs';
import {handle,search} from './school-agent/family/assistant.mjs';
import {prepare} from './school-agent/family/bridge.mjs';
const role=readFileSync('./school-agent/family/role.txt','utf8');
const get=(kind,subject,opts={})=>search({op:'search',kind,subject,...opts});
a.equal(get('学科','英语').rows[0].total,140);
a.equal(get('教材','英语',{grade:'九年级',edition:'沪教',volume:'上册'}).total,2);
a.ok(get('课标','数学',{topic:'相似三角形'}).total>0);
a.equal(get('课例','物理',{topic:'欧姆定律'}).total,1);
a.equal(get('课标','英语',{topic:'构图'}).total,0);
a.match(get('试题讲解','数学',{year:2025,number:24}).rows[0].summary,/隧道/);
a.match(get('公开题卷','语文',{year:2024,number:5}).rows[0].topic,/综合/);
a.match(get('评析','物理',{year:2024,number:7}).notes.join(''),/出入/);
a.ok(get('教材讲解','物理',{topic:'欧姆定律'}).rows.length);
a.match((await handle({op:'policy',year:2027,subject:'英语',topic:'语篇填词多少分'})).answer,/不能把10分/);
a.equal((await handle({op:'learn',tracks:[{skill:'en-context',history:[{task:'en-context-a',result:'提示完成',hints:1}]}],minutes:8})).task.id,'en-context-b');
a.equal((await handle({op:'plan',minutes:30,tasks:[{subject:'数学',kind:'作业',minutes:20},{subject:'英语',kind:'听说',minutes:8}]})).unfinished[0].minutes,1);
if(role==='study'){
  a.equal(get('备选练习','英语',{topic:'语篇填词'}).total,3);
  a.throws(()=>prepare(role,{op:'week'}));
}else{
  a.equal(role,'parent');
  a.throws(()=>get('备选练习','英语'));
  a.throws(()=>prepare(role,{op:'record'}));
}
