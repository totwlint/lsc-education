"""One local family distribution, built without teaching PDFs, stored chats, credentials or family databases."""
from pathlib import Path
from tempfile import TemporaryDirectory
import subprocess, sys, zipfile, hashlib, json, re, sqlite3, io

ROOT=Path(__file__).resolve().parents[2]
APP=ROOT/'school-agent'
OUT=ROOT/'output/家庭学伴-2.0.0'
TRIAL=ROOT/'output/初三全科学伴-1.0.0'
MODULES = '''
family/cli.mjs family/conversation.mjs family/explain.mjs family/records.mjs family/knowledge.mjs
profile/model.mjs profile/store.mjs profile/study.mjs profile/host.mjs
adaptive.mjs plan.mjs transfer.mjs transfer.jsonl rounds.jsonl session.mjs practice.mjs memory.mjs
bank/common.mjs bank/language.mjs bank/math.mjs bank/scenarios.mjs bank/subjects.mjs
exam-advice.mjs policy.mjs policy-input.mjs policy-admission.mjs policy-calculations.mjs
evidence/retrieve.mjs evidence/subjects.jsonl evidence/exercises.jsonl
'''.split()
GAZETTE=['index.jsonl','events.jsonl','rules.jsonl','panyu-diff.json']
def read(p):
    if not p.is_file() or p.absolute()!=p.resolve():raise ValueError('源文件异常 '+p.name)
    return p.read_bytes()
def dump(x):
    return (json.dumps(x,ensure_ascii=False,indent=2)+'\n').encode()
def slim(out):
    # Build a NEW database. Never copy an existing SQLite file or its unused pages.
    src=APP/'evidence/local/school.sqlite'
    assert src.is_file() and src.resolve()==src.absolute()
    source=sqlite3.connect(src.as_uri()+'?mode=ro',uri=True)
    db=sqlite3.connect(out)
    terms='二次函数 勾股定理 圆的切线 一元二次方程 反比例函数 一元一次方程 正负数 几何 欧姆定律 电流 电路 电阻 电压 力与运动 质量守恒定律 质量守恒 溶解度 经纬度 食物链 光合作用 工业革命 近代史 文言文 时态 被动语态 语篇 语境 主被动 英语阅读 代数式 去括号 电能 电功率 化学式 史料 民主参与 公平竞赛 比例尺 变量 算法 构图'.split()
    try:
        db.executescript("""
          CREATE TABLE source (sid TEXT PRIMARY KEY, title TEXT, url TEXT, checked TEXT, category TEXT);
          CREATE TABLE entry (id TEXT UNIQUE, kind TEXT, subject TEXT, period TEXT, sid TEXT REFERENCES source, loc TEXT, label TEXT, body TEXT, note TEXT);
          CREATE INDEX types ON entry(kind,subject,period);
          CREATE VIRTUAL TABLE search USING fts5(label,body,content=entry,content_rowid=rowid,tokenize='trigram');
        """)
        selected=set()
        for row in source.execute('select id,kind,subject,period,sid,loc,label,body,note from entry order by id'):
            i,k,sub,year,sid,loc,label,body,note=row
            if k not in {'课例','教材','章节','课标','评析','一模','实验'}:continue
            if k in {'评析','一模','实验'}:
                body='原文请查公开来源'
            elif k=='课标':
                body=' '.join(x for x in terms if x in body)
                if not body:continue
                note='仅按词定位文档页，不包含正文，不能据此推断考点。'
            db.execute('insert into entry values(?,?,?,?,?,?,?,?,?)',(i,k,sub,year,sid,loc,label,body,note))
            selected.add(sid)
        for sid in sorted(selected):
            row=source.execute('select sid,title,url,checked,category from source where sid=?',(sid,)).fetchone()
            assert row and row[2].startswith(('http://','https://'))
            db.execute('insert into source values(?,?,?,?,?)',row)
        db.execute("insert into search(search) values('rebuild')")
        db.commit()
        assert db.execute('pragma integrity_check').fetchone()[0]=='ok'
        counts=dict(db.execute('select kind,count(*) from entry group by kind'))
        assert counts['教材']==2233 and counts['课例']==4082
        return dict(snapshot='2027-01-01',mode='公开目录及关键词定位，未附教材正文',rows=counts)
    finally:
        source.close();db.close()

DIST='node-v24.24.0-win-x64'
DIST_SHA='97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc'
def runtime():
    path=ROOT/'tmp'/(DIST+'.zip')
    # Official Windows distribution. Never copy a locally installed or modified executable.
    if not path.exists() or hashlib.sha256(read(path)).hexdigest()!=DIST_SHA:
        raise ValueError('请核对 nodejs.org/dist/v24.24.0/ 官方 Windows x64 压缩包和校验清单。')
    with zipfile.ZipFile(path) as z:
        binary=z.read(DIST+'/node.exe')
        license=z.read(DIST+'/LICENSE')
        assert binary.startswith(b'MZ') and b'Copyright' in license
        return {'runtime/node.exe':binary,'runtime/LICENSE.txt':license}

def build():
    OUT.mkdir(exist_ok=True,parents=True)
    files={'启动学伴.cmd':read(APP/'family/start.cmd').replace(b'\r\n',b'\n').replace(b'\n',b'\r\n'),
           '先读我.txt':read(APP/'family/guide.txt'),'LICENSE':read(ROOT/'LICENSE')}
    files.update(runtime())
    for name in MODULES:files['school-agent/'+name]=read(APP/name)
    for name in GAZETTE:
        raw=read(ROOT/'guangzhou-policy'/name)
        if name=='index.jsonl':
            raw=''.join(json.dumps({k:v for k,v in json.loads(l).items() if k not in ('artifact','text','fetched','snapshot')},ensure_ascii=False)+'\n' for l in raw.decode().splitlines()).encode()
        files['guangzhou-policy/'+name]=raw
    with TemporaryDirectory(dir=OUT) as working:
        path=Path(working)/'public.sqlite'
        meta=slim(path)
        files['school-agent/evidence/local/school.sqlite']=read(path)
        files['school-agent/evidence/manifest.json']=dump(meta)
    student=json.loads(read(ROOT/'output/大版本验收/student-summary.json'))
    for track in student['recordings']:
        raw=read(TRIAL/track['file'])
        assert hashlib.sha256(raw).hexdigest()==track['sha256']
        files['听力/'+Path(track['file']).name]=raw
    for key,folder in [('L','听力'),('A','家长核对')]:
        item=student['sources'][key]
        raw=read(TRIAL/item['file'])
        assert hashlib.sha256(raw).hexdigest()==item['sha256']
        files[folder+'/'+Path(item['file']).name]=raw
    assert len(files)==len(MODULES)+len(GAZETTE)+13
    memory=io.BytesIO()
    with zipfile.ZipFile(memory,'w') as z:
        for name,raw in files.items():
            assert '..' not in name and not re.search(r'learning-v1|schoolvault|\.db$|\.env|\.log$|\.pdf$|\.bin$',name,re.I)
            if name!='runtime/node.exe':assert not re.search(rb'(?:[a-zA-Z]:[\\/]Users[\\/]|sk-[A-Za-z0-9]{18,})',raw)
            entry=zipfile.ZipInfo(name)
            entry.compress_type=zipfile.ZIP_DEFLATED
            entry.external_attr=0o100644<<16
            z.writestr(entry,raw)
    with zipfile.ZipFile(memory) as z, TemporaryDirectory(dir=OUT) as folder:
        assert not z.testzip() and z.namelist()==list(files)
        z.extractall(folder)
        assert all((Path(folder)/n).read_bytes()==raw for n,raw in files.items())
        js="""
          import {openFamily} from './school-agent/family/conversation.mjs';
          import {strict as a} from 'node:assert';
          const c=openFamily({seed:11,clock:()=> '2027-01-01'});
          for(const [q,p] of [['练英语',/英语/],['语篇填词不是10分吗',/届/],['2027届',/不能把10分/],
            ['查英语沪教版九年级上册教材',/沪教版/],['查物理欧姆定律课例',/课名单/],['查数学二次函数课标',/PDF/],
            ['查2025数学第24题评析',/第24题/],['进度',/尚未提交/],['我选B',/选对/],['练语篇填词',/首字母.*b___/s],['提示',/上下文/],['停',/到这里/]]){
              const answer=await c.send(q);a.match(answer.reply,p)
          }
        """
        bundled=str(Path(folder)/'runtime/node.exe') if sys.platform=='win32' else 'node'
        subprocess.run([bundled,'--input-type=module','-e',js],cwd=folder,check=True)
    target=OUT/'广州家庭学伴-2.0.0.zip'
    assert target.resolve()==target.absolute()
    target.write_bytes(memory.getvalue())
    manifest={'runtime':'https://nodejs.org/dist/v24.24.0/'+DIST+'.zip','runtimeZipSHA256':DIST_SHA,'file':target.name,'sha256':hashlib.sha256(read(target)).hexdigest(),'entries':len(files),'knowledge':meta,
              'files':{n:hashlib.sha256(raw).hexdigest() for n,raw in files.items()}}
    (OUT/'清单.json').write_bytes(dump(manifest))
    print(target.name,target.stat().st_size,manifest['sha256'],len(files),meta)
def codex_projects():
    """Two plain local projects. Neither needs a service, executable or file outside its own folder."""
    folder=APP/'family'
    policy=ROOT/'guangzhou-policy'
    out=ROOT/'output'
    target=out/'广州学伴-Codex双项目.zip'
    out.mkdir(exist_ok=True,parents=True)
    def rows(path):
        return [json.loads(line) for line in read(path).decode().splitlines() if line.strip()]
    def lines(records):
        return ''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in records).encode()
    def pick(row,fields):
        return {k:row[k] for k in fields.split() if k in row}
    sources={}
    for loc in [policy/'index.jsonl',APP/'evidence/sources.jsonl']:
        for r in rows(loc):
            sources[r['id']]=pick(r,'id title url checked')
    subjects=rows(APP/'evidence/subjects.jsonl')
    rules=rows(policy/'rules.jsonl')
    common={'学科':subjects,'政策':rules}
    with TemporaryDirectory(dir=out) as tmp:
        index=Path(tmp)/'public.sqlite'
        meta=slim(index)
        db=sqlite3.connect(index.as_uri()+'?mode=ro',uri=True)
        db.row_factory=sqlite3.Row
        try:
            for r in db.execute('select sid as id,title,url,checked from source order by sid'):
                sources[r['id']]=dict(r)
            for r in db.execute('select id,kind,subject,period,sid,loc,label,body,note from entry order by id'):
                common.setdefault(r['kind'],[]).append(dict(r))
        finally:db.close()
    common['来源']=list(sources.values())
    for k,n in meta['rows'].items():assert len(common[k])==n
    assert all(ref in sources for rule in rules for ref in rule['refs'])
    assert all(r['sid'] in sources for k in meta['rows'] for r in common[k])
    assert all(s['plan'] in sources for s in subjects) and len(subjects)==12
    exercises=[pick(r,'id subject topic prompt') for r in rows(APP/'evidence/exercises.jsonl')]
    for skill in rows(APP/'transfer.jsonl'):
        for task in skill['items']:
            exercises.append(dict(id=task['id'],subject=skill['subject'],topic=skill['label'],prompt=task['prompt']))
    shared=read(folder/'local-guidance.md')
    def guide(*items):
        return b'\n\n'.join([*(read(f).strip() for f in items),shared])
    files={'使用说明.txt':read(folder/'codex-guide.txt'),'LICENSE':read(ROOT/'LICENSE')}
    projects={'孩子学习':guide(folder/'project.md',APP/'coach.md'),'家长复盘':guide(folder/'parent-project.md')}
    for role,content in projects.items():
        assert len(content)<32000
        files[role+'/AGENTS.md']=content
        for kind,records in common.items():
            files[role+'/资料/'+kind+'.jsonl']=lines(records)
    files['孩子学习/资料/备选练习.jsonl']=lines(exercises)
    data=io.BytesIO()
    with zipfile.ZipFile(data,'w') as z:
        for name,raw in files.items():
            assert '..' not in name and not name.startswith('/') and name.endswith(('.txt','.md','.jsonl','LICENSE'))
            assert not re.search(r'(?i)(?:[a-z]:[\\/]Users[\\/]|sk-[A-Za-z0-9]{18,}|\.school-agent-local|\.sqlite|FAMILY_MODEL_|"check":|"example":|"rubric":|"words":)',raw.decode())
            info=zipfile.ZipInfo(name)
            info.compress_type=zipfile.ZIP_DEFLATED
            z.writestr(info,raw)
    with zipfile.ZipFile(data) as z, TemporaryDirectory(dir=out) as tmp:
        assert not z.testzip()
        z.extractall(tmp)
        for name,raw in files.items():assert read(Path(tmp)/name)==raw
        for role in projects:
            root=Path(tmp)/role
            assert read(root/'AGENTS.md').decode().startswith('# '+role)
            def find(kind,*terms):
                return [r for r in rows(root/'资料'/(kind+'.jsonl')) if all(t in str(r) for t in terms)]
            assert find('学科','英语','两节','合计10分') and find('教材','沪教','九年级')
            assert find('课例','欧姆定律') and find('课标','二次函数') and find('政策','2027','810')
            if role=='孩子学习':
                assert len(find('备选练习','语篇填词','首字母'))==3
            else:assert not (root/'资料/备选练习.jsonl').exists()
    if target.resolve()!=target.absolute():raise ValueError('请核对交付路径')
    target.write_bytes(data.getvalue())
    print(target.name,len(files),len(data.getvalue()),len(exercises),{k:len(v) for k,v in common.items()})
    print(hashlib.sha256(data.getvalue()).hexdigest())
def release3(v4=False,v5=False,v51=False,v6=False,v61=False):
    from index_v3 import public_index
    version='5.1.0' if v51 else '5.0.0' if v5 else ('4.0.0' if v4 else '3.0.0')
    if v6:version='6.0.0'
    if v61:version='6.1.0'
    out=ROOT/('output/家庭学伴-'+version)
    out.mkdir(exist_ok=True,parents=True)
    if out.resolve()!=out.absolute():raise ValueError('输出路径异常')
    folder=APP/'family'
    def require(cond,msg):
        if not cond:raise ValueError(msg)
    def rows(path):return [json.loads(t) for t in read(path).decode().splitlines() if t.strip()]
    def lines(data):return ''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in data).encode()
    def only(r,keys):return {k:r[k] for k in keys.split() if k in r}
    e=APP/'evidence'
    data=public_index(ROOT)
    data['学科']=rows(e/'subjects.jsonl')
    data['政策']=rows(ROOT/'guangzhou-policy/rules.jsonl')
    src={r['id']:only(r,'id title url checked') for r in rows(ROOT/'guangzhou-policy/index.jsonl')}
    src.update({r['id']:r for r in data['来源']})
    data['来源']=list(src.values())
    for k,name in [('公开题卷','views'),('教材讲解','book-notes'),('试题讲解','paper-notes')]:
        values=rows(e/(name+'-v3.jsonl'))
        require(len(values)==len({x['id'] for x in values}) and all(x['url'].startswith('https://') and x['loc'] and x['summary'] and x['action'] for x in values),'来源或自编线索缺失')
        data[k]=values
    require(all(ref in src for r in data['政策'] for ref in r['refs']),'政策来源缺失')
    require(len(data['学科'])==12 and all(sum(s['parts'])==s['total'] for s in data['学科']),'学科结构错误')
    require(sum(s['total'] for s in data['学科'] if s['type']=='计分')==810,'计分重复')
    require(any(r['id']=='R26' and r['period']=='2027-2029' and all(t in r['fact'] for t in ['合计810','英语含听说30','物化各含实验10']) for r in data['政策']),'政策口径不完整')
    require(any(s['subject']=='英语' and all(t in s['format'] for t in ['各5题5分','合计10分','不能把合计分归给语篇填词一项']) for s in data['学科']),'单节分值错误')
    require(any(x['subject']=='英语' and '沪教' in x['body'] and '九年级上册' in x['label'] and x['system']!='五四学制' and '五·四' not in x['label'] for x in data['教材']),'版本错误')
    require(any(x['stage']=='初中' and x['subject']=='物理' and '欧姆定律' in x['body'] for x in data['课例']),'学段错误')
    backups=[only(x,'id subject topic prompt') for x in rows(e/'exercises.jsonl')]
    for s in rows(APP/'transfer.jsonl'):
        for q in s['items']:backups.append(dict(id=q['id'],topic=s['label'],subject=s['subject'],prompt=q['prompt']))
    require(sum(q['topic']=='语篇填词' and len(re.findall('[a-z]___',q['prompt']))==5 for q in backups)==3,'填词题面不完整')
    rolefiles={'孩子学习':'study','家长复盘':'parent'}
    if v4:
        from index_v4 import augment
        augment(data)
    if v5:
        decks=lambda prefix,names:[r for n in names for r in rows(e/'v5'/f'{prefix}-{n}.jsonl')]
        cards=decks('method',['human','stem','other','lab'])
        gaps=decks('gap',['human','stem','other'])
        missing={r['id']:r for r in data['学习主题'] if not (r['groups'] or r['anchors'] or r['books'])}
        require(len(gaps)==len(missing) and {r['id'] for r in gaps}==set(missing),'主题补充不完整')
        for r in gaps:
            require(set(r)==set('id subject grade topic probe guide'.split()) and r['probe'] and r['guide'] and
                    all(missing[r['id']][k]==r[k] for k in ('subject','grade','topic')),r['id'])
            missing[r['id']]['guideId']=r['id']
        require(len({r['id'] for r in cards})==len(cards) and
                len({r[k] for r in cards for k in ('demoPrompt','transfer')})==2*len(cards),'方法题重复')
        require({r['subject'] for r in cards}=={r['subject'] for r in data['学习主题']},'课程方法缺漏')
        for r in cards:
            require(set(r)==set('id subject grade topic tags signal move boundary ask demoPrompt solution transfer key'.split())
                    and all(isinstance(v,str) and v.strip() for k,v in r.items() if k not in ('grade','tags'))
                    and r['grade'] in (7,8,9) and isinstance(r['tags'],list) and len(r['tags'])>=3,r['id'])
        data.update(解题方法=cards,主题追问=gaps)
    if v6:
        units=[r for group in ['stem','human','other'] for r in rows(folder/f'focus-{group}.jsonl')]
        require(len(units)==len({r['id'] for r in units})==70 and all(set(r)==set('id subject grade topic aliases goal probe hint rule items'.split()) and len(r['items'])==3 and r['probe'] and r['rule'] and all(len(t)==2 and all(t) for t in r['items']) for r in units),'诊断材料不完整')
        data['失分诊断']=units
    common=runtime()
    if v51:
        from share51 import add_sources,guide51
        add_sources(e/'local',read,data,common)
    common.update({'资料/'+k+'.jsonl':lines(v) for k,v in data.items()})
    include=[x for x in MODULES if x not in {'family/cli.mjs','family/conversation.mjs','family/explain.mjs','profile/study.mjs','session.mjs','rounds.jsonl'}]
    if v4:include.append('family/course.mjs')
    if v5:include.append('family/teacher.mjs')
    if v6:include.extend(['family/focus.mjs','family/dialog.mjs'])
    if v61:include.append('family/extra61.json')
    for n in include+['journey.mjs','evidence/context.mjs','family/assistant.mjs','family/bridge.mjs','family/manage.mjs']:
        raw=read(APP/n)
        if n=='evidence/exercises.jsonl':raw=lines([only(x,'id subject topic prompt') for x in rows(APP/n)])
        if n=='transfer.jsonl':
            group=rows(APP/n)
            for row in group:
                row.pop('rubric',None)
                row['items']=[only(q,'id form prompt') for q in row['items']]
            raw=lines(group)
        common['school-agent/'+n]=raw
    common['school-agent/evidence/manifest.json']=dump({'rows':{k:len(v) for k,v in data.items()}})
    for n in GAZETTE:
        raw=read(ROOT/'guangzhou-policy'/n)
        if n=='index.jsonl':raw=lines([{k:v for k,v in r.items() if k not in ('text','artifact','fetched','snapshot')} for r in rows(ROOT/'guangzhou-policy'/n)])
        common['guangzhou-policy/'+n]=raw
    for filename,module in [('授权本轮','bridge'),('档案管理','manage')]:
        common[filename+'.cmd']=read(folder/'start.cmd').replace(b'cli.mjs',module.encode()+b'.mjs').replace(b'\r\n',b'\n').replace(b'\n',b'\r\n')
    files={'使用说明.txt':read(folder/'guide-v3.txt'),'LICENSE':read(ROOT/'LICENSE')}
    if v4:
        files['使用说明.txt']=read(folder/'guide-v4.txt')+b'\n\n'+files['使用说明.txt'].split(b'\n',1)[1]
    if v5:
        files['使用说明.txt']=read(folder/'guide-v5.txt')+b'\n\n'+files['使用说明.txt'].split(b'\n',1)[1]
    if v51:
        files['使用说明.txt']=guide51(files['使用说明.txt'],False)
    if v6:files['使用说明.txt']=files['使用说明.txt'].replace(b'5.1.0',b'6.0.0')+read(folder/'guide-v6.txt')
    if v61:
        files['使用说明.txt']=read(folder/'guide-v61.txt')+b'\n'+files['使用说明.txt'].split(b'\n',1)[1].replace(b'6.0 ',b'6.1 ')
    for role,name in rolefiles.items():
        items=([folder/'project.md',APP/'coach.md'] if name=='study' else [folder/'parent-project.md'])+[folder/'codex-v3.md']
        guide=b'\n\n'.join(read(p).strip() for p in items)+b'\n'
        if v4:
            guide=read(folder/'codex-v4.md')+b'\n\n'+guide.decode().replace('广州初三','广州初中七至九年级').replace('初三全科学伴','初中全科学伴').encode()
        if v5:
            guide=read(folder/'codex-v5.md')+b'\n\n'+guide.replace(b' 4.0\n',b' 5.0\n')
        if v51:guide=guide51(guide,True)
        if v6:guide=read(folder/'codex-v6.md')+b'\n'+guide.replace(b' 5.1\n',b' 6.0\n')
        if v61:
            guide=read(folder/'codex-v61.md')+b'\n'+guide.split(b'\n',2)[2].replace(b' 6.0\n',b' 6.1\n')
        require(len(guide)<32000,'指令过长')
        files[role+'/AGENTS.md']=guide
        files[role+'/school-agent/family/role.txt']=name.encode()
        for key,b in common.items():files[role+'/'+key]=b
        if name=='study':files[role+'/资料/备选练习.jsonl']=lines(backups)
    target=out/f'广州学伴-Codex双项目-{version}.zip'
    require(target.resolve()==target.absolute(),'输出文件路径异常')
    with TemporaryDirectory(dir=out) as tmp:
        scratch=Path(tmp)/'package.zip'
        with zipfile.ZipFile(scratch,'w') as z:
            for filename,body in files.items():
                require(not re.search(r'\.\.|^/|\.sqlite|\.schoolvault|\.env|\.log|\.pdf|\.bin|\.key',filename,re.I),filename)
                if not filename.endswith('node.exe'):
                    require(not re.search(r'[A-Za-z]:[\\/]Users[\\/]|sk-[A-Za-z0-9]{18,}',body.decode()),'非公开资料 '+filename)
                    if filename.endswith('jsonl'):require(not re.search(r'"(?:example|words|rubric|check|criteria|secret|password|transcript)":',body.decode()),'材料泄漏 '+filename)
                item=zipfile.ZipInfo(filename)
                item.compress_type=zipfile.ZIP_DEFLATED
                z.writestr(item,body)
        with zipfile.ZipFile(scratch) as z:
            require(z.namelist()==list(files) and not z.testzip(),'ZIP 校验未通过')
            z.extractall(tmp)
        for key,raw in files.items():require(read(Path(tmp)/key)==raw,key)
        for role in rolefiles:
            wd=Path(tmp)/role
            exe=str(wd/'runtime/node.exe') if sys.platform=='win32' else 'node'
            subprocess.run([exe,'--input-type=module','-e',read(folder/'smoke-v3.mjs').decode()],cwd=wd,check=True)
            if v4:subprocess.run([exe,'--input-type=module','-e',read(folder/'smoke-v4.mjs').decode()],cwd=wd,check=True)
            if v5:subprocess.run([exe,'--input-type=module','-e',read(folder/'smoke-v5.mjs').decode()],cwd=wd,check=True)
            if v51:subprocess.run([exe,'--input-type=module','-e',read(folder/'smoke-v51.mjs').decode()],cwd=wd,check=True)
            if v6:subprocess.run([exe,'--input-type=module','-e',read(folder/'smoke-v6.mjs').decode()],cwd=wd,check=True)
            if v61:subprocess.run([exe,'--input-type=module','-e',read(folder/'smoke-v61.mjs').decode()],cwd=wd,check=True)
        scratch.replace(target)
    manifest={'file':target.name,'sha256':hashlib.sha256(read(target)).hexdigest(),'bytes':target.stat().st_size,
              'files':{n:hashlib.sha256(b).hexdigest() for n,b in files.items()},
              'counts':{k:len(v) for k,v in data.items()},'practice':len(backups)}
    (out/'清单.json').write_bytes(dump(manifest))
    print(target.name,manifest['sha256'],manifest['bytes'],len(files),manifest['counts'])
if __name__=='__main__':
    if sys.argv[1:]==['--v61']:release3(True,True,True,True,True)
    elif sys.argv[1:]==['--v6']:release3(True,True,True,True)
    elif sys.argv[1:]==['--v51']:release3(True,True,True)
    elif sys.argv[1:]==['--v5']:release3(True,True)
    elif sys.argv[1:]==['--v4']:release3(True)
    elif sys.argv[1:]==['--v3']:release3()
    elif sys.argv[1:]==['--codex']:codex_projects()
    elif not sys.argv[1:]:build()
    else:raise SystemExit('用 --v6 生成当前双项目，--v51、--v5、--v4、--v3 或 --codex 生成历史版本')
