"""Build the junior curriculum from public metadata and authored tasks only."""
import sqlite3
from pathlib import Path
from hashlib import sha256
import json
import re

ROOT = Path(__file__).resolve().parents[2]
folder = ROOT/'school-agent/evidence/v4'
extras = {
 'MOE-ACT':('综合实践活动','中小学综合实践活动课程指导纲要','https://www.moe.gov.cn/srcsite/A26/s8001/201710/t20171017_316616.html'),
 'GZ-COURSE':('地方课程 校本课程','广州市义务教育课程计划（2025年修订）','https://jyj.gz.gov.cn/yw/tzgg/content/post_10364458.html'),
 'GZ-AI':('地方课程','广州人工智能教育实践','https://jyj.gz.gov.cn/yw/jyyw/content/post_10796030.html')}
def check(ok, detail):
    if not ok: raise ValueError(detail)

def text(name):
    p=folder/name
    check(p.resolve()==p, name)
    return p.read_text(encoding='utf-8-sig')

def records(name):
    return [json.loads(x) for x in text(name+'.jsonl').splitlines() if x.strip()]

def subject(s):
    return '艺术' if s.startswith('艺术') or s in ('音乐','美术','戏剧','舞蹈','影视') else s

def augment(data):
    db=sqlite3.connect((ROOT/'school-agent/evidence/local/school.sqlite').as_uri()+'?mode=ro',uri=True)
    try:
        standards=dict(db.execute("SELECT id,body FROM entry WHERE kind='课标'"))
    finally: db.close()
    sources={r['id']:r for r in data['来源']}
    refs={}
    pool={}
    for k in ['课标','课例','章节','评析','实验','试题讲解','教材讲解','公开题卷']:
        for r in data[k]:
            if r.get('stage','初中')!='初中' or r.get('system')=='五四学制':continue
            s=subject(r['subject'])
            url=r.get('url') or sources[r['sid']]['url']
            anchor=dict(ref=r['id'],kind=k,loc=r.get('loc',''),url=url)
            refs[r['id']]=([s],anchor)
            if k in ['课标','课例','章节','试题讲解','教材讲解','公开题卷']:
                terms=standards.get(r['id']) or ' '.join(r.get(n,'') for n in ('label','body','topic'))
                pool.setdefault(s,[]).append((anchor,terms,r.get('grade')))
    for key,(subjects,title,url) in extras.items():
        refs[key]=(subjects.split(),dict(ref=key,kind='课程依据',loc=title,url=url))
        data['来源'].append(dict(id=key,title=title,url=url,checked='2027-01-02'))
    books=records('scibooks')+records('books')
    check(len({b['isbn'] for b in books})==len(books)==len({b['id'] for b in books}),'重复书目')
    for b in books:
        i=b['isbn']
        check(re.fullmatch(r'97[89][0-9]{10}',i) and sum(int(n)*(1 if k%2==0 else 3) for k,n in enumerate(i))%10==0,i)
        check(set(b)==set('id subject grade volume title publisher isbn url edition topics checked'.split()) and
              b['grade'] in (7,8,9) and b['topics'] and b['url'].startswith('https://'),b['id'])
    topics={}
    for line in text('topics.txt').splitlines():
        if not line.strip():continue
        s,g,*items=line.split()
        for t in items:
            key=(s,int(g),t)
            check(key not in topics,key)
            topics[key]=[]
    pairs={(s,g) for s,g,_ in topics}
    check(all((b['subject'],b['grade']) in pairs for b in books),'书目超出课程范围')
    cards=[]
    questions=set()
    used=set()
    for name in ['stem','human','other','extended']:
        for r in records(name):
            check(set(r)==set('id subject grade topic tags ref focus error hint prompt retry transfer verify'.split()),r.get('id'))
            key=r['id']
            check(key not in used and re.fullmatch('[a-z0-9-]{2,35}',key),key)
            used.add(key)
            s,g=r['subject'],r['grade']
            check((s,g) in pairs,(s,g,key))
            check(all(isinstance(v,str) and v.strip() for k,v in r.items() if k not in ('grade','tags')),key)
            check(isinstance(r['tags'],list) and 2<=len(r['tags'])<=5 and all(isinstance(v,str) and v.strip() for v in r['tags']),key)
            for field in ('prompt','retry','transfer'):
                q=re.sub(r'\s','',r[field])
                check(q not in questions,(key,q))
                questions.add(q)
            ref=r.pop('ref')
            check(ref in refs and s in refs[ref][0],(key,s,ref))
            r['basis']=refs[ref][1]
            r.pop('verify') # all three solutions stay with the maintainers
            cards.append(r)
            topics.setdefault((s,g,r['topic']),[]).append(key)
    check(pairs=={(r['subject'],r['grade']) for r in cards},pairs-{(r['subject'],r['grade']) for r in cards})
    index=[]
    for (s,g,t),ids in topics.items():
        label='七八九'[g-7]+'年级'
        hits=[a for a,terms,grade in pool.get(s,[]) if grade in (None,'未标明',label,'7-9年级') and
              t in terms]
        relevant=[b['id'] for b in books if b['subject']==s and b['grade']==g and t in b['topics']]
        uid=sha256(f'{s}|{g}|{t}'.encode()).hexdigest()[:16]
        index.append(dict(id='unit-'+uid,subject=s,grade=g,topic=t,groups=ids,books=relevant,
                          anchors=hits[:3],matches=len(hits)))
    check(len({r['id'] for r in index})==len(index),'重复主题编号')
    papers=records('papers')
    regional=sum((records('regions-'+n) for n in ('stem','human','other')),[])
    for collection in (regional,papers):
        check(len(collection)==len({a['id'] for a in collection}),'重复记录')
    for a in regional:
        check(set(a)==set('id subject region year number topic summary action loc url title checked'.split()) and
              a['region']!='广州' and a['url'].startswith('https://') and isinstance(a['year'],int) and
              a['summary'] and a['action'] and a['loc'],a['id'])
    for a in papers:
        check(set(a)==set('id province city subject category period files sourceRows url'.split()) and
              a['url']=='https://github.com/huyue-yue/zhongkao-gaokao-zhenti' and len(a['sourceRows'])==a['files'],a['id'])
    data.update(学习主题=index,分层练习=cards,出版书目=books,试卷索引=papers,跨区选题=regional)

def local():
    from index_v3 import public_index
    data=public_index(ROOT)
    for k,n in [('试题讲解','paper-notes'),('教材讲解','book-notes'),('公开题卷','views')]:
        data[k]=[json.loads(x) for x in (folder.parent/(n+'-v3.jsonl')).read_text('utf8').splitlines() if x.strip()]
    augment(data)
    dest=folder.parent/'local/v4'
    check(dest.resolve()==dest,'路径异常')
    dest.mkdir(exist_ok=True,parents=True)
    for k in ('学习主题','分层练习','出版书目','试卷索引','跨区选题'):
        p=dest/(k+'.jsonl')
        body=''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in data[k]).encode()
        check(p.resolve()==p,'本地路径异常')
        if not p.exists() or p.read_bytes()!=body:p.write_bytes(body)
        print(k,len(data[k]))
if __name__=='__main__': local()
