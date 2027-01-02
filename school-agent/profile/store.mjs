// This store is opt-in and separate from the old practice log. No implicit upgrade, no network.
import {DatabaseSync} from 'node:sqlite';
import {randomBytes,randomUUID,createCipheriv,createDecipheriv,scryptSync} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {join,resolve} from 'node:path';
import {homedir} from 'node:os';
import {existsSync,lstatSync,mkdirSync,realpathSync} from 'node:fs';
import {chinaDay,day,ensure,only,validate,childView,report,planFrom,lookupTask,analyze} from './model.mjs';
import {runMemory} from '../memory.mjs';
const base=join(homedir(),'.school-agent-local');
const format='learning-1';
const params={N:131072,r:8,p:1,maxmem:256*1024*1024};
const bytes=n=>randomBytes(n).toString('base64');
const derive=(secret,salt)=>{
  ensure(typeof secret==='string'&&secret.trim().length>=12&&secret.length<=512,'请在可信设备输入至少 12 个字符的独立长口令。');
  const s=Buffer.from(salt,'base64');ensure(s.length===16);
  return scryptSync(secret,s,32,params);
};
function seal(key,context,value){
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
  cipher.setAAD(Buffer.from(format+'/'+context));
  const data=Buffer.concat([cipher.update(JSON.stringify(value),'utf8'),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]);
}
function open(key,context,buf){
  try{
    const bytes=Buffer.from(buf),decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(0,12));
    decipher.setAAD(Buffer.from(format+'/'+context));
    decipher.setAuthTag(bytes.subarray(12,28));
    return JSON.parse(Buffer.concat([decipher.update(bytes.subarray(28)),decipher.final()]).toString('utf8'));
  }catch{throw Error('无法解锁，用户、口令或文件完整性不匹配。')}
}
function dbFor(directory,create=false){
  const dir=resolve(directory??base),path=join(dir,'learning-v1.sqlite');
  if(create&&!existsSync(dir))mkdirSync(dir,{mode:0o700,recursive:true});
  ensure(existsSync(dir)&&realpathSync(dir)===dir&&!lstatSync(dir).isSymbolicLink(),'档案尚未建立或目录不可用。');
  if(!create)ensure(existsSync(path),'尚未启用本机档案。');
  for(const f of [path,path+'-journal',path+'-wal',path+'-shm']){
    if(existsSync(f))ensure(lstatSync(f).isFile()&&!lstatSync(f).isSymbolicLink()&&realpathSync(f)===f);
  }
  const db=new DatabaseSync(path,{timeout:5000});
  try{
    db.exec('PRAGMA foreign_keys=ON; PRAGMA secure_delete=ON;');
    if(create)db.exec(
      'CREATE TABLE IF NOT EXISTS homes(alias TEXT PRIMARY KEY, token TEXT NOT NULL, rev INTEGER NOT NULL, salt TEXT NOT NULL, state BLOB NOT NULL, viewSalt TEXT, child BLOB) STRICT;'+
      'CREATE TABLE IF NOT EXISTS entries(alias TEXT REFERENCES homes(alias) ON DELETE CASCADE, n INTEGER, body BLOB NOT NULL, PRIMARY KEY(alias,n)) STRICT;');
    return db;
  }catch(e){db.close();throw e}
}
function tx(db,write,fn){
  db.exec(write?'BEGIN IMMEDIATE':'BEGIN');
  try{const result=fn();db.exec('COMMIT');return result}
  catch(e){db.exec('ROLLBACK');throw e}
}
const checkAlias=x=>ensure(typeof x==='string'&&/^[A-Z]$/.test(x),'请选择家庭内的一个字母代号。');
const get=(db,alias)=>db.prepare('SELECT * FROM homes WHERE alias=?').get(alias);
const keyName=(alias,token)=>alias+'/'+token+'/';
function requireConsent(opt){
  ensure(opt.guardianConsent===true&&opt.studentAgrees===true,
    '新档案需要监护人明确同意并尊重学生意愿，未开启时照常学习。');
}
function grant(options,events=[],chain={head:randomUUID(),parents:[]}){
  requireConsent(options);
  const {alias,secret,studentSecret,directory,today=chinaDay()}=options;
  checkAlias(alias);day(today);
  ensure(studentSecret===undefined||secret!==studentSecret,'两个角色须用不同口令。');
  const ids=new Set();
  for(const event of events){validate(event,today);ensure(!ids.has(event.id));ids.add(event.id)}
  const salt=bytes(16),viewSalt=studentSecret?bytes(16):null;
  const key=derive(secret,salt),vk=viewSalt?derive(studentSecret,viewSalt):null;
  const token=randomUUID(),prefix=keyName(alias,token);
  const body={chain,consent:today,viewer:vk?.toString('base64')??null,high:events.length,count:events.length};
  const db=dbFor(directory,true);
  try{
    tx(db,true,()=>{
      ensure(!get(db,alias),'代号已存在。禁止静默覆盖，请使用空代号。');
      db.prepare('INSERT INTO homes VALUES(?,?,?,?,?,?,?)').run(alias,token,0,salt,seal(key,prefix+'root/0',body),
        viewSalt,vk?seal(vk,prefix+'student/0',childView(events,today)):null);
      const put=db.prepare('INSERT INTO entries VALUES(?,?,?)');
      events.forEach((v,i)=>put.run(alias,i+1,seal(key,prefix+'event/'+(i+1),v)));
    });
  }finally{db.close();key.fill(0);vk?.fill(0)}
  return {enabled:true,imported:events.length};
}
export function enroll(options){return grant(options)}
export function readStudent({directory,alias,secret,today=chinaDay()}){
  checkAlias(alias);day(today);
  const db=dbFor(directory);
  try{
    const v=get(db,alias);
    ensure(v?.viewSalt,'未开启该学生的独立只读视图。');
    const key=derive(secret,v.viewSalt);
    try{
      const view=open(key,keyName(alias,v.token)+'student/'+v.rev,v.child);
      return {...view,reviews:view.reviews.map(row=>({...row,due:row.day<=today}))};
    }finally{key.fill(0)}
  }finally{db.close()}
}
export function guardian({directory,alias,secret,today=chinaDay()}){
  checkAlias(alias);day(today);
  const db=dbFor(directory);
  let key,prefix,rev,token,viewKey,closed=false;
  try{
    const v=get(db,alias);ensure(v,'尚未建立这个代号的档案。');
    token=v.token;prefix=keyName(alias,token);rev=v.rev;
    key=derive(secret,v.salt);
    const root=open(key,prefix+'root/'+rev,v.state);
    ensure(today>=root.consent,'请核对本机日期。');
    if(root.viewer)viewKey=Buffer.from(root.viewer,'base64');
  }catch(e){db.close();key?.fill(0);throw e}
  function close(){if(!closed){closed=true;key.fill(0);viewKey?.fill(0);db.close()}}
  function access(write,fn){
    ensure(!closed,'档案已锁定。');
    const value=tx(db,write,()=>{
      const active=get(db,alias);
      ensure(active?.token===token&&active.rev===rev,'授权或档案版本已变化，请重新打开，勿自动重试。');
      const root=open(key,prefix+'root/'+rev,active.state);
      const rows=db.prepare('SELECT n,body FROM entries WHERE alias=? ORDER BY n').all(alias);
      ensure(rows.length===root.count,'档案不完整，请使用已验证的备份。');
      const items=new Map();
      for(const r of rows){
        const event=open(key,prefix+'event/'+r.n,r.body);
        ensure(!items.has(event.id));
        items.set(event.id,{n:r.n,event});
      }
      const list=()=>Array.from(items.values(),({event})=>event);
      const result=fn({root,items,list});
      if(write&&result?.deleted!==true){
        const viewer=viewKey?seal(viewKey,prefix+'student/'+(rev+1),childView(list(),today)):null;
        if(!result?.synchronized&&result?.saved!==0){
          root.chain.parents=[...root.chain.parents.slice(-4095),root.chain.head];
          root.chain.head=randomUUID();
        }
        root.count=items.size;
        db.prepare('UPDATE homes SET rev=?,state=?,child=? WHERE alias=?').run(
          rev+1,seal(key,prefix+'root/'+(rev+1),root),viewer,alias);
      }
      return result;
    });
    if(write)rev++;
    return value;
  }
  const read=fn=>access(false,({list})=>fn(list()));
  function commit(events,{replace=false,confirm=false}={}){
    ensure(Array.isArray(events)&&events.length>0&&events.length<=10000);
    const batch=events.map(e=>validate(structuredClone(e),today));
    ensure(new Set(batch.map(e=>e.id)).size===batch.length,'同一批学习记录中编号重复。');
    if(replace)ensure(confirm===true&&batch.length===1,'更正需单条确认。');
    return access(true,({items,root})=>{
      const put=db.prepare('INSERT INTO entries VALUES(?,?,?)');
      const del=db.prepare('DELETE FROM entries WHERE alias=? AND n=?');
      let saved=0,duplicates=0;
      for(const e of batch){
        const prior=items.get(e.id);
        if(replace){
          ensure(prior&&prior.event.kind===e.kind,'没有可更正的同类学习记录。');
          del.run(alias,prior.n);
        }else if(prior){
          ensure(isDeepStrictEqual(prior.event,e),'编号冲突，不会覆盖旧记录。');
          duplicates++;continue;
        }
        const n=++root.high;
        put.run(alias,n,seal(key,prefix+'event/'+n,e));items.set(e.id,{n,event:e});saved++;
      }
      return {saved,duplicates};
    });
  }
  return Object.freeze({
    commit,close,
    report:()=>read(events=>report(events,today)),
    plan:opts=>read(events=>planFrom(events,opts,today)),
    history:({skill,kind,from,to}={})=>read(events=>events.filter(e=>
      (!skill||e.skill===skill)&&(!kind||kind===e.kind)&&(!from||e.day>=day(from))&&(!to||e.day<=day(to)))),
    mistakes:skill=>read(events=>(analyze(events,today).find(g=>g.skill===skill)?.mistakes??[])
      .map(m=>({...m,question:lookupTask(skill,m.task)}))),
    undo:(id,confirm)=>access(true,({items})=>{
      const item=items.get(id);ensure(item&&confirm===true,'请确认要撤销的单条记录。');
      db.prepare('DELETE FROM entries WHERE alias=? AND n=?').run(alias,item.n);
      items.delete(id);return {removed:true};
    }),
    revoke:confirm=>{
      ensure(confirm===true,'撤销授权将清空本代号的本机档案，需明确确认。');
      const result=access(true,()=>{
        db.prepare('DELETE FROM homes WHERE alias=?').run(alias);
        return {deleted:true};
      });
      close();return result;
    },
    backup:confirm=>{
      ensure(confirm===true,'加密备份需监护人主动确认。');
      return access(false,({root,list})=>{
        const salt=bytes(16),backupKey=derive(secret,salt);
        try{return Buffer.from(JSON.stringify({format,salt,payload:seal(backupKey,'backup',{events:list(),chain:root.chain}).toString('base64')}))}
        finally{backupKey.fill(0)}
      });
    },
    // Only accept a direct descendant of this snapshot. A fork, rollback or unrelated family is never merged.
    sync:(bytesIn,{confirm=false,backupSecret}={})=>{
      ensure(confirm===true,'请确认以同一份档案的后续版本更新本机，包含已更正或已撤回的条目。');
      const {events,chain}=unpack(bytesIn,backupSecret??secret);
      for(const e of events)validate(e,today);
      ensure(new Set(events.map(e=>e.id)).size===events.length);
      return access(true,({root,items})=>{
        if(chain.head===root.chain.head)return {synchronized:true,changed:false};
        ensure(chain.parents.includes(root.chain.head),'不是当前进度的后续版本。可能是旧备份、另一份档案、两端分别做过修改，或间隔过长。未覆盖本机。');
        const incoming=new Map(events.map(e=>[e.id,e]));
        const remove=db.prepare('DELETE FROM entries WHERE alias=? AND n=?');
        const insert=db.prepare('INSERT INTO entries VALUES(?,?,?)');
        let removed=0;
        for(const [id,item] of items){
          if(isDeepStrictEqual(item.event,incoming.get(id))){incoming.delete(id);continue}
          remove.run(alias,item.n);items.delete(id);removed++;
        }
        for(const [id,event] of incoming){
          const n=++root.high;
          insert.run(alias,n,seal(key,prefix+'event/'+n,event));items.set(id,{n,event});
        }
        root.chain=chain;
        return {synchronized:true,changed:true,removed,saved:incoming.size};
      });
    },
    importPractice:(opt,confirm)=>{
      ensure(confirm===true&&opt.alias===alias,'导入旧记录需监护人单独确认。');
      const legacy=runMemory(['export',alias,'--confirm'],{directory:opt.directory,epoch:opt.epoch,today});
      ensure(legacy.ok,'旧记录未获授权或批次失效。');
      const batch=legacy.events.map(e=>({
        id:e.id.slice(0,9)+'8'+e.id.slice(9).padStart(3,'0'),day:e.id.slice(0,4)+'-'+e.id.slice(4,6)+'-'+e.id.slice(6,8),
        skill:e.topic,task:1+Number(e.id.slice(9)),kind:'work',source:'旧库',
        form:e.kind==='correction'?'订正':'原题',
        result:({independent:'独立完成',retry:'待辨',guided:'提示完成',skipped:'跳过'})[e.result],...(e.cause?{cause:e.cause}:{})
      }));
      return batch.length?commit(batch):{saved:0,duplicates:0};
    }
  });
}
function unpack(bytesIn,secret){
  ensure(Buffer.isBuffer(bytesIn)&&bytesIn.length<=64*1024*1024);
  let archive;
  try{archive=JSON.parse(bytesIn.toString('utf8'))}catch{throw Error('备份文件不是有效的加密档案。')}
  only(archive,['format','salt','payload']);ensure(archive.format===format&&typeof archive.payload==='string'&&typeof archive.salt==='string');
  const key=derive(secret,archive.salt);
  try{
    const state=open(key,'backup',Buffer.from(archive.payload,'base64'));
    ensure(Array.isArray(state.events)&&state.events.length<=100000);
    ensure(typeof state.chain?.head==='string'&&Array.isArray(state.chain.parents)&&state.chain.parents.length<=4096);
    return state;
  }finally{key.fill(0)}
}
export function restore(bytesIn,options){
  requireConsent(options);ensure(options.confirm===true);
  const state=unpack(bytesIn,options.backupSecret??options.secret);
  return grant(options,state.events,state.chain);
}
