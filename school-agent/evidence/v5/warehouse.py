"""Build a private, read-only-at-use study index. Never include this DB in family releases."""
from collections import Counter, defaultdict
import hashlib
import json
from pathlib import Path
import re
import sqlite3
import tempfile
import unicodedata

HERE=Path(__file__).resolve().parent
LOCAL=HERE.parent/'local'
DEST=LOCAL/'v5'
SRC=DEST/'sources'
OLD=LOCAL/'v4'
KP='https://github.com/digitalsupply/k12-adaptive-learning-engine'
CN='https://github.com/yzycom/cn-math'
BOOK='https://huggingface.co/datasets/opendatalab/K12textbook'
SUBJECTS=set('语文 数学 英语 道德与法治 历史 地理 生物学 物理 化学 体育与健康 艺术 信息科技 俄语 日语 科学 地方课程 校本课程 综合实践活动 劳动'.split())
GRADE={'七年级':7,'八年级':8,'九年级':9}
def require(ok,n):
    if not ok:raise ValueError(n)
def read(p):
    require(p.resolve()==p and p.is_relative_to(LOCAL),p.name)
    return p.read_bytes()
def lines(p):
    return (json.loads(line) for line in read(p).decode('utf-8-sig').splitlines() if line.strip())
def dump(a):return json.dumps(a,ensure_ascii=False,separators=(',',':'))
def norm(s):return re.sub(r'\s+','',unicodedata.normalize('NFKC',s)).lower()
def words(a):
    if not isinstance(a,list):return []
    return list(dict.fromkeys(v.strip() for v in a if isinstance(v,str) and 2<=len(v.strip())<=320))
def subjects(s):
    return {'体育':'体育与健康','美术':'艺术','音乐':'艺术','思政':'道德与法治','生物':'生物学','政治':'道德与法治','信息技术':'信息科技'}.get(s,s)
def insert(db,kind,key,s,g,title,terms,body,solution=None):
    require(s in SUBJECTS and g in [0,7,8,9] and len(key)<120,(s,g,key))
    db.execute('INSERT INTO material VALUES(?,?,?,?,?,?,?,?)',(kind,key,s,g,title,norm(' '.join([title]+terms)),dump(body),dump(solution) if solution else None))

def concepts(db,stats):
    manifest=json.loads(read(SRC/'kplist.json'))
    require(len(manifest)==16,'split manifest')
    dropped=Counter();total=0;distinct=defaultdict(set);kept=set()
    for i,meta in enumerate(manifest):
        raw=read(SRC/f'split-{i}.json')
        require(hashlib.sha1(b'blob '+str(len(raw)).encode()+b'\0'+raw).hexdigest()==meta['sha'],meta['name'])
        data=json.loads(raw)
        for r in data['knowledge_points']:
            total+=1
            s=subjects(r['subject'])
            if r['grade_band']!='初中' or s not in SUBJECTS:
                dropped['科目或学段待核']+=1;continue
            if r['confidence']<.85:
                dropped['上游置信度低于0.85']+=1;continue
            v=json.loads(r['annotations'])
            signals={}
            for field,src in [('errors','misconceptions'),('prior','prerequisites'),('goals','learningObjectives')]:
                signals[field]=words(v.get(src,{}).get('value',[]))
            if not any(signals.values()):
                dropped['教学信息缺失']+=1;continue
            grades=sorted({GRADE[g] for g in r['grades'] if g in GRADE})
            if not grades:
                dropped['年级待核']+=1;continue
            name=r['canonical_name']
            fingerprint=(s,norm(name),tuple(grades))
            if fingerprint in kept:
                dropped['同学科年级名称重复']+=1;continue
            kept.add(fingerprint)
            books=[dict(title=b['textbook_title'],grade=b['grade'],path=b['chapter_path'])
                   for b in r['textbooks'] if b['grade'] in GRADE]
            aliases=words(json.loads(r['aliases'] or '[]'))
            for k,values in signals.items():distinct[k].update(norm(z) for z in values)
            for g in grades:
                links=[b for b in books if GRADE[b['grade']]==g]
                insert(db,'概念','kp-'+r['id']+'-'+str(g),s,g,name,aliases+[r['subject']],
                       dict(**signals,books=links[:2],source=KP,license='PolyForm Noncommercial 1.0.0',
                            origin='猫叔 · 云一工作室 / digitalsupply，模型抽取的教学假设，须结合原答核实'))
    stats['concepts']=dict(input=total,unique=len(kept),excluded=dropped,**{k:len(v) for k,v in distinct.items()})
    for r in lines(DEST/'human/concepts.jsonl'):
        if r['subject'] not in SUBJECTS or r['grade'] not in (7,8,9):continue
        insert(db,'目标','goal-'+r['id'],r['subject'],r['grade'],r['topic'],[r['domain']],
               {k:r[k] for k in ('focus','criteria','chapter','source','license')})

# Only confirmed subject headings are searchable. No inference of edition or precise lesson order.
BOOK_MAP={'语文':[2,10,28,58],'道德与法治':[1,4,11,17,27,39,49],'数学':[8,16,34,50,53,54],
          '化学':[13,56],'物理':[23,52,60],'地理':[3,18,19,59],'历史':[7,20,24,40,47,51],
          '生物学':[26,37,48,61],'英语':[6,14,41,45,55],'体育与健康':[9,30,63],
          '艺术':[21,25,31,35,38,62]}
def textbooks(db,stats):
    require(hashlib.sha256(read(SRC/'book.jsonl')).hexdigest()=='3acf0e657b8c7ed891eeaf826239707e7a251420c8ff240364a9ff0cc9502ecd','教材次序须重新核对')
    books=[x for x in lines(SRC/'book.jsonl') if x['subset']=='chuzhong']
    require(len(books)==64,'教材快照已改变，请重新核对')
    doc_ids=set();seen=set();n=0
    for s,nums in BOOK_MAP.items():
        for i in nums:
            r=books[i]
            title='';buf=[];start=1
            for no,line in enumerate(r['content'].splitlines()+['# END'],1):
                if line.startswith('#') or sum(map(len,buf))>=560:
                    excerpt=' '.join(buf).strip()
                    if len(excerpt)>=50 and norm(excerpt) not in seen and not re.search(r'谱例|歌词|演唱|简谱|五线谱',excerpt):
                        seen.add(norm(excerpt));doc_ids.add(r['id']);n+=1
                        insert(db,'教材片段','doc-'+r['id']+'-'+str(start),s,0,title[:70] or '正文定位',[excerpt[:700]],
                            dict(text=excerpt[:700],line=start,doc=r['id'],source=BOOK,origin='OpenDataLab 初中 OCR，版本与公式待实书核对'))
                    buf=[];start=no
                if line.startswith('#'):title=line.lstrip('# ').strip()
                elif line.strip():buf.append(line.strip())
    stats['textbook']=dict(snapshot=len(books),indexedDocs=len(doc_ids),snippets=n)

def old_questions():
    bank={r['id']:r for r in json.loads(read(OLD/'cn-questions.json'))}
    for item in lines(OLD/'候选题.jsonl'):
        r=bank[item['id']]
        yield dict(id='v4-'+r['id'],subject=item['subject'],grade=item['grade'],topic=item['topic'],
            question=r['prompt'],answer=str(r['answer']),options=[c['text'] for c in item['choices']],source=CN,
            license='CC BY-NC 4.0',origin='yzycom/cn-math 初中 '+r['id'],check='上游模型生成，须独立复核',explanation=r.get('explanation',''))

# Human/agent review flagged broken tables, missing expressions, ambiguous labels or corrupt commentary.
BLOCK=('s5-kf48922d5','s5-ke78da06c','s5-k78d7882d','s5-k837f8bc4','s5-kafba2082','s5-k6cd210e7','s5-ka3fdb441',
       's5-kd0b7cd2a','s5-k78280dd7','s5-ke18c53e4','s5-kd0f4d0ed','s5-k85fc5a60','s5-ke2c9d58a',
       'p5-q-8ec3f41cf8da842415','p5-q-caaf3dd15786c1ec83','p5-q-2135e69838f0111948')
QUARANTINE={'h5-ce-mathematics-test-6','h5-ce-mathematics-test-124','h5-ce-politics-test-116'}
def questions(db,stats):
    candidates={};conflict=set();counts=Counter();dropped=Counter()
    sources=[('v4',old_questions())]+[(k,lines(DEST/k/'items.jsonl')) for k in ('human','stem','paper') if (DEST/k/'items.jsonl').is_file()]
    for group,items in sources:
        for r in items:
            counts[group]+=1
            if r['id'].startswith(BLOCK) or r['id'] in QUARANTINE:
                dropped['抽检隔离']+=1;continue
            s=subjects(r['subject']);q=r['question'].strip();opts=r['options']
            ans=str(r['answer']).strip()
            if s not in SUBJECTS or r['grade'] not in (7,8,9,0) or not r['source'].startswith('https://'):
                dropped['来源学段']+=1;continue
            if not q or not ans or not r['topic'] or not r['license'] or len(q)>2600 or re.search(r'见图|如图|下图|图中|图示|如右图|如下图|<img|<svg|[!]\[|<script|<think>|五线谱|乐谱|歌词|试卷密封线|准考证号|如表|下表|表格|表中|表所示|阅读《|划线部分|画线部分|[0-9]{12,}|�',q+str(opts),re.I):
                dropped['上下文不全或需人工检查']+=1;continue
            if len(opts)>0 and (len(opts)<2 or len(opts)>8 or not all(isinstance(x,str) and x.strip() for x in opts)
                                or len(set(map(norm,opts)))!=len(opts)):
                dropped['选项异常']+=1;continue
            if opts and re.fullmatch('[A-H]',ans):
                idx=ord(ans)-65
                if idx>=len(opts):dropped['答案越界']+=1;continue
                key=norm(opts[idx])
            else:key=norm(ans)
            body=norm(re.sub(r'^\s*(?:第\d+题[.．、]?|\d+[、．])\s*','',q))
            fp=(s,body,tuple(sorted(map(norm,opts))))
            if fp in candidates:
                dropped['同题面与选项']+=1
                if key!=candidates[fp][0]:conflict.add(fp)
                continue
            candidates[fp]=(key,group,r)
    kept=Counter();explained=0;patterns=set()
    for fp,(_,group,r) in candidates.items():
        if fp in conflict:continue
        s=fp[0];g=r['grade']
        why=str(r.get('explanation') or '').strip()
        if re.search('<think|<script|<svg|<img|歌词|乐谱|,,,|�',why,re.I) or len(why)<10 or norm(why)==norm(str(r['answer'])):why=''
        insert(db,'习题',r['id'],s,g,r['topic'],[r['question'][:380]],
               {k:r[k] for k in ['question','options','source','license','origin','check']},
               dict(answer=r['answer'],explanation=why))
        kept[group]+=1;explained+=int(bool(why))
        patterns.add((s,re.sub(r'[0-9.]+','№',fp[1])))
    stats['questions']=dict(input=counts,rejected=dropped,conflictGroups=len(conflict),kept=kept,distinct=sum(kept.values()),
        withExplanation=explained,stemShapesIgnoringDigits=len(patterns))

def papers(db,stats):
    folder=DEST/'paper'
    count=Counter();hashes=set();groups=set()
    for kind in ['papers','mdpapers']:
        for r in lines(folder/(kind+'.jsonl')):
            file=folder/r['path']
            require(file.resolve().is_relative_to(folder) and file.suffix in ('.md','.pdf'),r['id'])
            raw=read(file)
            require(hashlib.sha256(raw).hexdigest()==r['sha256'],r['id'])
            if r['sha256'] in hashes:continue
            hashes.add(r['sha256'])
            s=subjects(r['subject'])
            info={k:r[k] for k in ('origin','region','year','source','check')}
            info['document']=r['id']
            count[kind]+=1
            groups.add((r['year'],r['region'],s))
            if kind=='papers':
                count['pdfPages']+=r['pages']
                chunks=[(row['page'],row['text']) for row in lines(folder/(r['id']+'.jsonl')) if row['text'].strip()]
                count['textPages']+=len(chunks)
            else:
                chunks=list(enumerate(raw.decode('utf-8-sig').splitlines(),1))
            for no,chunk in chunks:
                if not chunk.strip():continue
                chunk=re.sub(r'!\[.*?\]\(.*?\)|<[^>]{1,100}>','',chunk).strip()
                if len(chunk)<5 or re.search('歌词|五线谱|验证码|准考证|姓名|<script',chunk):continue
                insert(db,'卷源',r['id']+'-'+str(no),s,0,r['origin'],[chunk[:4500]],
                       dict(**info,location=('页' if kind=='papers' else '行')+str(no),text=chunk[:4500]))
    stats['paperFiles']={**count,'yearRegionSubject':len(groups)}

def build():
    stats={}
    require(DEST.resolve()==DEST,'cache redirect')
    with tempfile.TemporaryDirectory(dir=DEST) as tmp:
        p=Path(tmp)/'study.sqlite'
        db=sqlite3.connect(p)
        try:
            db.execute('CREATE TABLE material(kind TEXT,id TEXT PRIMARY KEY,subject TEXT,grade INTEGER,topic TEXT,terms TEXT,body TEXT,solution TEXT)')
            concepts(db,stats);textbooks(db,stats);questions(db,stats);papers(db,stats)
            db.execute('CREATE INDEX target ON material(kind,subject,grade)')
            db.commit()
            require(db.execute('PRAGMA integrity_check').fetchone()==('ok',),'数据库完整性')
            stats['counts']=[list(x) for x in db.execute('SELECT kind,subject,grade,count(*) FROM material GROUP BY kind,subject,grade')]
        finally:db.close()
        p.replace(DEST/'study.sqlite')
    (DEST/'summary.json').write_text(json.dumps(stats,ensure_ascii=False,indent=2),'utf8')
    print(dump({k:v for k,v in stats.items() if k!='counts'}))

if __name__=='__main__':build()
