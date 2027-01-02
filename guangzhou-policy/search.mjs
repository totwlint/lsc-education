// Offline search, no role or eligibility decisions.
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
process.chdir(path.dirname(fileURLToPath(import.meta.url)));
const [op,...terms]=process.argv.slice(2);
const src=readFileSync('index.jsonl','utf8'),data=src.trim().split(/\r?\n/).map(JSON.parse);
const digest=v=>createHash('sha256').update(v).digest('hex');
const db=new DatabaseSync('snapshots/policy.db',{readOnly:op!=='build'});
const chunks=(s)=>s.split(/\r?\n/).map((v,i)=>[i+1,v.replace(/\s+/g,' ').trim()]).filter(a=>a[1].length>=2);
if(op==='build'){
 db.exec("BEGIN;CREATE TABLE IF NOT EXISTS version(id TEXT PRIMARY KEY, hash TEXT NOT NULL);CREATE VIRTUAL TABLE IF NOT EXISTS content USING fts5(doc UNINDEXED,line UNINDEXED,body,tokenize='trigram');");
 const up=db.prepare('INSERT OR REPLACE INTO version VALUES (?,?)'),insert=db.prepare('INSERT INTO content(doc,line,body) VALUES (?,?,?)'),del=db.prepare('DELETE FROM content WHERE doc=?');
 const old=new Map(db.prepare('SELECT id,hash FROM version').all().map(x=>[x.id,x.hash]));
 let updated=0;
 for(const v of data.filter(x=>x.text&&x.canonical===x.id)){
   const s=readFileSync(v.text,'utf8'),h=digest(s),prev=old.get(v.id);old.delete(v.id);
   if(h===prev)continue;
   if(prev)del.run(v.id);
   for(const [n,t] of chunks(s))insert.run(v.id,n,t);
   up.run(v.id,h);updated++;
 }
 for(const id of old.keys())if(id!=='@index'){del.run(id);db.prepare('DELETE FROM version WHERE id=?').run(id)}
 up.run('@index',digest(src));db.exec('COMMIT');
 console.log({updated,...db.prepare('SELECT count(*) AS lines,count(distinct doc) AS docs FROM content').get()});
}else if(op==='query'&&terms[0]){
 if(db.prepare("SELECT hash FROM version WHERE id='@index'").get()?.hash!==digest(src))throw Error('需要刷新索引');
 const [s,area]=terms;
 const docs=new Map(data.filter(v=>!area||v.area.includes(area)).map(v=>[v.id,v]));
 const query=s.length>=3?'content MATCH ?':'instr(body,?)>0';
 const hits=[];let seen=new Set();
 for(const x of db.prepare('SELECT doc,line,body FROM content WHERE '+query).iterate(s.length>=3?'"'+s.replaceAll('"','""')+'"':s)){
   if(!docs.has(x.doc)||seen.has(x.doc))continue;
   const v=docs.get(x.doc),i=Math.max(0,x.body.indexOf(s)-42);
   seen.add(x.doc);hits.push([v.id,v.area,v.period,v.use,v.state,v.alias,x.line,x.body.slice(i,i+138),v.source]);
   if(hits.length===12)break;
 }
 console.log(JSON.stringify({usage:'按行召回候选，不跨行。非穷尽，OCR、年度与有效性需回看原件。',hits},null,2));
}else throw Error('build | query 关键词 [地区]');
db.close();
