"""Build only from the reviewed public snapshots. No crawling, code execution or student data."""
from pathlib import Path
from collections import Counter,defaultdict
import argparse,csv,json,hashlib,re,unicodedata

here=Path(__file__).resolve().parent
cache=here/'local/v4'
src='https://github.com/yzycom/cn-math'
index='https://github.com/huyue-yue/zhongkao-gaokao-zhenti'
labels={'cnm':'数学','cne':'英语','cnp':'物理'}
def check(ok):
    if not ok:raise ValueError('请核查公开快照、编号或索引')
def dump(dst,v):
    check(dst.resolve()==dst)
    b=(''.join(json.dumps(x,ensure_ascii=False,separators=(',',':'))+'\n' for x in v) if isinstance(v,list) else json.dumps(v,ensure_ascii=False,indent=2)).encode()
    if not dst.exists() or dst.read_bytes()!=b:dst.write_bytes(b)
def read(name):
    p=cache/name
    check(p.resolve()==p)
    return json.loads(p.read_bytes())
def build():
    check(cache==cache.resolve())
    manifest={x['name']:x for x in read('github-tree.json')}
    digests={}
    for file in ['cn-LICENSE','cn-topics.json','cn-questions.json','cn-verification_report.json','cn-dependencies.json','papers_catalog.csv']:
        p=cache/file
        check(p==p.resolve())
        b=p.read_bytes()
        digests[file]=hashlib.sha256(b).hexdigest()
        if file.startswith('cn-') and file.endswith('.json'):
            check(hashlib.sha1(b'blob '+str(len(b)).encode()+b'\0'+b).hexdigest()==manifest[file[3:]]['sha'])
        if file=='cn-LICENSE':check(b'Attribution-NonCommercial 4.0' in b)
    topics={t['id']:t for t in read('cn-topics.json') if t['grade'] in (7,8,9)}
    prereq=defaultdict(list)
    for edge in read('cn-dependencies.json'):
        a,b=edge['topicId'],edge['prerequisiteId']
        if a in topics and b in topics and topics[b]['grade']<=topics[a]['grade'] and edge['strength']=='hard':
            prereq[a].append(topics[b]['name'])
    items=[];seen=set();stats=Counter();rejected=Counter()
    for q in read('cn-questions.json'):
        key=q['topicId']
        if key not in topics:continue
        t=topics[key];s=labels[key[:3]]
        stats[s]+=1
        if q.get('figure') or q.get('hideChoiceText') or re.search(r'如图|见图|<svg|<script',q['prompt']):
            rejected['依赖图形']+=1;continue
        if not q.get('answer') or not q['prompt'].strip():
            rejected['信息缺失']+=1;continue
        opts=q.get('choices',[])
        if q['type']=='choice' and (len(opts)<2 or q['answer'] not in {c['key'] for c in opts}):
            rejected['选项待核']+=1;continue
        fingerprint=re.sub(r'\s+','',unicodedata.normalize('NFKC',q['prompt']))+json.dumps(sorted(c['text'] for c in opts))
        if fingerprint in seen:rejected['同题面及选项']+=1;continue
        seen.add(fingerprint)
        items.append(dict(id=q['id'],subject=s,grade=t['grade'],topic=t['name'],level=q['difficulty'],
            prior=prereq[key][:3],prompt=q['prompt'],choices=opts))
    check(len({a['id'] for a in items})==len(items))
    dump(cache/'候选题.jsonl',items)
    files={};counts=Counter();groups=defaultdict(list)
    with (cache/'papers_catalog.csv').open(encoding='utf-8-sig',newline='') as f:
        for i,r in enumerate(csv.DictReader(f),2):
            if r['年级'] not in ('中考','七年级','八年级','九年级'):continue
            counts['原始记录']+=1
            filename=r['文件路径']
            if filename in files:continue
            files[filename]=i
            if not r['科目']:counts['学科不明']+=1;continue
            name={'政治':'道德与法治','生物':'生物学'}.get(r['科目'],r['科目'])
            k=(r['省份'],r['城市'],r['年级'],name,r['年份'])
            check(all(re.fullmatch('[一-龥]*',x) for x in k[:4]) and re.fullmatch(r'20\d\d(-20\d\d)?',k[4]))
            groups[k].append(i)
    output=[]
    for (province,city,stage,s,y),lines in sorted(groups.items()):
        digest=hashlib.sha256('|'.join((province,city,stage,s,y)).encode()).hexdigest()[:16]
        output.append(dict(id='paper-'+digest,province=province,city=city,category=stage,subject=s,
             period=y,files=len(lines),sourceRows=lines,url=index))
    check(len(set(r['id'] for r in output))==len(output))
    dump(here/'v4/papers.jsonl',output)
    local=[x for x in output if x['city']=='广州' and x['category']=='中考']
    report=dict(checked='2027-01-02',sources=[src,index],license='yzycom/cn-math CC BY-NC 4.0，仅本机筛选与去重。保留原许可。',sha256=digests,
        topics=len(topics),questions=stats,filtered=rejected,remaining=Counter(r['subject'] for r in items),
        input=counts,distinctPaths=len(files),provinceLabels=len({a['province'] for a in output}),groups=len(output),
        guangzhou=dict(groups=len(local),files=sum(a['files'] for a in local)))
    dump(cache/'来源校验.json',report)
    print(json.dumps({k:v for k,v in report.items() if k!='sha256'},ensure_ascii=False))
def sample(args):
    check(args.grade in (7,8,9) and args.subject in labels.values() and bool(args.topic and args.topic.strip()))
    with (cache/'候选题.jsonl').open(encoding='utf8') as f:
        for line in f:
            r=json.loads(line)
            if r['grade']!=args.grade or r['subject']!=args.subject or args.topic not in r['topic']:continue
            if args.level and args.level!=r['level'] or r['id'] in args.skip:continue
            r.update(attribution='yzycom/cn-math，CC BY-NC 4.0，筛选整理，原题待独立验解',url=src)
            print(json.dumps(r,ensure_ascii=False));return
    print('没有匹配的候选题')
if __name__=='__main__':
    cli=argparse.ArgumentParser()
    cli.add_argument('action',choices=['build','sample'])
    cli.add_argument('--grade',type=int)
    cli.add_argument('--subject')
    cli.add_argument('--topic')
    cli.add_argument('--level',choices=['basic','standard','advanced'])
    cli.add_argument('--skip',nargs='*',default=[])
    args=cli.parse_args()
    if args.action=='build':build()
    else:sample(args)
