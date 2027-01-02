"""Build the local evidence index from reviewed snapshots. Offline. Python 3."""
from pathlib import Path
from urllib.parse import urlparse,parse_qs
import io,os,hashlib,sqlite3,json,re,zipfile,collections
from lxml import html
import pypdfium2 as pdf
from openpyxl import load_workbook
base=Path(__file__).resolve().parent
proj=base.parent.parent
policy=proj/'guangzhou-policy'
day='2027-01-01'
snap=policy/'snapshots'/day
local=base/'local'
data=local/day
def read(p):return p.read_text(encoding='utf8').strip()
def lines(p):return [json.loads(t) for t in read(p).splitlines() if t.strip()]
def js(x):return json.dumps(x,ensure_ascii=False,separators=(',',':'))
def save(name,values):
    (base/(name+'.jsonl')).write_text(''.join(js(item)+'\n' for item in values),encoding='utf8')
def short(s):return re.sub(r'\s+',' ',str(s or '')).strip()
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()

subjects=lines(base/'subjects.jsonl')
public={r['id']:r for r in lines(policy/'index.jsonl')}
sources={}
def addsource(i,title,url,path,code,group,checked):
    assert path.is_file() and sha(path)==code,i
    sources[i]=dict(id=i,title=title,url=url,path=path.relative_to(proj).as_posix(),sha256=code,group=group,checked=checked)
for i,r in public.items():
    if i.startswith('N03') or i in ('Z01','Z02','Z03','Z06','Z09','Z10','G09'):
        addsource(i,r['title'] or r['alias'],r['source'],policy/r['artifact'],r['sha256'],'教育部门原件',r['checked'])
missing=[]
access=lines(base/'access.jsonl')
for r in access:
    key=r['id']
    meta=data/(key+'.json')
    if not meta.exists():missing.append(key);continue
    a=json.loads(read(meta))
    assert a['url']==r['url']
    addsource(key,r['title'],r['url'],data/(key+'.bin'),a['sha256'],r['kind'],a['checked'])
save('sources',sources.values())
sources['LOCAL']=dict(id='LOCAL',title='本地原创题',url='',checked=day,group='原创')
dbpath=local/'school.next.sqlite'
db=sqlite3.connect(dbpath)
db.executescript('''
DROP TABLE IF EXISTS entry;
DROP TABLE IF EXISTS source;
DROP TABLE IF EXISTS search;
CREATE TABLE source (sid TEXT PRIMARY KEY, title TEXT, url TEXT, checked TEXT, category TEXT);
CREATE TABLE entry (id TEXT UNIQUE, kind TEXT, subject TEXT, period TEXT, sid TEXT REFERENCES source, loc TEXT, label TEXT, body TEXT, note TEXT);
CREATE INDEX types ON entry(kind,subject,period);
CREATE VIRTUAL TABLE search USING fts5(label,body,content=entry,content_rowid=rowid,tokenize='trigram');
''')
db.executemany("INSERT INTO source VALUES(?,?,?,?,?)",[(s['id'],s['title'],s['url'],s['checked'],s['group']) for s in sources.values()])
def put(i,kind,sub,year,sid,loc,title,body,note=''):
    assert sid in sources and str(title).strip(),(i,sid)
    line=short(body)
    db.execute('INSERT INTO entry VALUES(?,?,?,?,?,?,?,?,?)',(i,kind,sub,str(year),sid,loc,short(title),line,note))
def raw(sid):return read(data/(sid+'.txt')).splitlines()

# Load the original MOE scans and separately identified third-party copies of revisions.
std={x['standard']:x['subject'] for x in subjects}
std.update(N03_01='综合',N03_07='日语',N03_08='俄语',N03_10='科学',N03_17='劳动',NCP='数学',NCQ='化学')
pages={}
examples=[]
for i,sub in std.items():
    revision=i in ['NCP','NCQ']
    root=data if revision else snap
    scanned=read(root/(i+'.ocr.txt'))
    ps=re.findall(r'\[\[page (\d+)\]\](.*?)(?=\[\[page|\Z)',scanned,re.S)
    count=len(pdf.PdfDocument(root/(i+'.bin')))
    assert [int(n) for n,s in ps]==list(range(1,count+1))
    pages[i]=count
    for n,s in ps:
        if not s.strip(): continue
        name='课程方案' if i=='N03_01' else sub+'课程标准'
        if not revision and sub in ['数学','物理','化学','生物学','历史','英语','地理','体育与健康']:
            for pos,fragment in enumerate(s.splitlines(),1):
                m=re.match(r'^(示例|案例|例)(\d{1,2})(.*)',fragment)
                if not m: continue
                label=m[1]+(m[2][0] if sub=='英语' else m[2])
                ref=i+'-p'+n+'-l'+str(pos)
                examples.append(dict(id=ref,subject=sub,source=i,page=int(n),marker=label))
                put(ref,'课标例',sub,'2022',i,'PDF第'+n+'页',sub+label,fragment[:48],'OCR定位标记，编号可按章节重复，例示可能跨页，并非真题。')
        put(i+'-p'+n,'修订线索' if revision else '课标',sub,'2025' if revision else '2022',i,'PDF第'+n+'页',name,re.sub(r'\s+','',s),('外校转载的日常修订版，仅对照。' if revision else '教育部2022年版，未合并后续修订。')+'OCR检索线索，公式与原文回看原页。')
save('examples',examples)
for x in subjects:
    sub=x['subject']
    put('scope-'+x['standard'],'考查',sub,'2027-2029',x['plan'],'二及附件' if sub!='体育与健康' else '考试组成',sub+' '+x['type']+'科目 '+str(x['total'])+'分',x['format'],'广州适用届别限定。参考科目不累加进810分。')
    put('method-'+x['standard'],'教学',sub,'初中',x['standard'],'项目教学建议',sub+'校内解题与书写',x['method'],'项目归纳，非官方评分细则。')
    if x['versionSource']:
        put('edition-'+x['standard'],'版本',sub,2024,'GC3','新快报2024-08-30','广州初中'+sub+'候选教材',x['candidate'],'起始年级公开报道。不要推断个人的版本、页码或进度。')
for i,s in [('NA1','命题要求'),('NA4','基础性作业'),('GC1','选用规定'),('GC4','共享课堂'),('GT1','实验范围通知'),('GT3','听说提示'),('GT4','体验说明')]:
    if i not in sources:continue
    for j,x in enumerate(raw(i),1):
        if len(x)>50 and not x.startswith('http'):
            put(i+'-'+str(j),'文件','英语' if i in ('GT3','GT4') else '综合','2026' if i in ('GT1','GT3') else '',i,'提取段'+str(j),s,x,'原公告对应的年度和范围有效，实际考试以当届方案为准。')
for j,p in enumerate(pdf.PdfDocument(data/'NAT.bin'),1):
    tx=re.sub(r'\s+','',p.get_textpage().get_text_range())
    if tx:put('NAT-'+str(j),'国家目录','综合','2024','NAT','PDF第'+str(j)+'页','2024年用书目录',tx,'国家目录供比对，与学校选用结果有别。')
# Neutral title-level metadata only. Do not retrieve platform textbook bodies.
books={}
disc='道德与法治 语文 数学 英语 物理 化学 生物学 生物 地理 历史 体育与健康 音乐 美术 信息科技 科学 日语 俄语 劳动 思想政治 物理学 信息技术 通用技术 舞蹈 戏剧 影视 艺术'.split()
for sid in sources:
    if not re.fullmatch(r'TE[1-9][SX]|HS\d+',sid):continue
    doc=html.fromstring((data/(sid+'.bin')).read_bytes().decode('utf8'))
    for a in doc.xpath('//li[p]/a[@href]'):
        url=a.get('href')
        if not url.startswith('https://basic.smartedu.cn/tchMaterial/detail?'):continue
        q=parse_qs(urlparse(url).query)
        uuid=q.get('contentId',[''])[0]
        if not re.fullmatch('[a-fA-F0-9-]{36}',uuid):continue
        fields=[short(t.text_content()) for t in a.getparent().xpath('./p')]
        name=fields[0]
        compact=re.sub(r'\s','',name)
        subj=next((s for s in disc if s in compact),'其他')
        if subj=='生物':subj='生物学'
        ed,_,publisher=fields[1].partition(' · ')
        grade='高中' if sid.startswith('HS') else '一二三四五六七八九'[int(sid[2])-1]+'年级'
        if uuid in books:
            if sid not in books[uuid]['pages']:books[uuid]['pages'].append(sid)
            continue
        books[uuid]=dict(id=uuid,subject=subj,grade=grade,name=name,edition=ed,publisher=publisher,tags=' '.join(fields[2:]),url=url,pages=[sid])
for b in books.values():
    put('book-'+b['id'],'教材',b['subject'],b['grade'],b['pages'][0],b['grade'],b['name'],b['edition']+' '+b['publisher']+' '+b['tags']+' '+b['url'],'第三方导航发现的国家平台入口，尚未逐册验证。只收元数据，不能据此断定本校使用。')
save('books',books.values())
# Lesson catalogue. Omit teachers' names and institutions.
lesson=[]
w=load_workbook(io.BytesIO((data/'NAL.bin').read_bytes()),read_only=True,data_only=True)
for tab in ['学科','实验','阅读','人工智能','特教']:
    for j,row in enumerate(w[tab].iter_rows(min_row=3,values_only=True),3):
        if not any(row):continue
        a,b,c,d,e,f=map(short,row[:6])
        if tab in ['学科','特教']:
            fields=[a,b,c,d,e,f]
            sub=b if tab=='学科' else a
        elif tab=='实验':fields=[b,c,d]; sub=re.sub(r'^(小学|初中|高中)','',b)
        elif tab=='阅读':fields=[a,b,c];sub='语文'
        else:fields=[a,b,c,d];sub='信息科技'
        if sub=='生物':sub='生物学'
        ident='NAL-'+tab+'-'+str(j)
        record=dict(id=ident,subject=sub,section=tab,row=j,fields=fields)
        lesson.append(record)
        put(ident,'课例',sub,'2025','NAL',tab+'表第'+str(j)+'行',fields[-1] or fields[-2],' '.join(fields[:-1]),'教育部精品课目录，非课本正文。入选年份不代表教材修订年份。')
save('lessons',lesson)
for sid,sub in zip(['PE1','PE2','PE3','PE4','PE5','PE6','PE7','PE8'],['数学','地理','物理','生物学','历史','语文','道德与法治','化学']):
    for j,x in enumerate(raw(sid),1):
        if len(x)>=45 and '版权所有' not in x:
            put(sid+'-'+str(j),'出版社',sub,'',sid,'提取段'+str(j),sources[sid]['title'],x,'出版社修订说明和教学建议，按教材版本使用。')
ch=[]
for i in ['AM9','AY9']+['AC'+str(n) for n in range(1,9)]:
    doc=html.fromstring((data/(i+'.bin')).read_bytes().decode('utf8'))
    subject='数学' if '数学' in sources[i]['title'] else '语文'
    for j,li in enumerate(doc.xpath('//li[a]'),1):
        content=short(li.text_content())
        if '：' not in content:continue
        unit,_,items=content.partition('：')
        if len(unit)>56:continue
        title=raw(i)[0].split(' 在线')[0]
        rec=dict(id=i+'-u'+str(j),sid=i,subject=subject,book=title,unit=unit,items=items.split('、'))
        ch.append(rec)
        put(rec['id'],'章节',subject,'',i,'目录项'+str(j),title+' '+unit,items,'第三方目录线索，不断言本校章号。请与封面和目录交叉核对。')
save('chapters',ch)

# Source line offsets are version-specific; prevent stale ranges after a re-crawl.
segments={
'GA23':[(30,'语文'),(45,'物理'),(59,'化学'),(79,'数学'),(99,'道德与法治'),(116,'历史'),(128,'英语'),(151,'')],
'GA24':[(36,'语文'),(63,'物理'),(81,'化学'),(119,'数学'),(135,'道德与法治'),(148,'历史'),(159,'英语'),(178,'')],
'GA25':[(28,'语文'),(47,'数学'),(64,'英语'),(86,'道德与法治'),(100,'历史'),(111,'物理'),(123,'化学'),(132,'')],
'GM26':[(5,'数学'),(9,'')],'GH26':[(16,'道德与法治'),(21,'历史'),(26,'')],
'GY26':[(28,'语文'),(31,'')],'GE26':[(28,'英语'),(37,'')],'GP26':[(5,'物理'),(12,'化学'),(17,'')],
'GS26':[(29,'数学'),(33,'语文'),(37,'英语'),(41,'物理'),(44,'化学'),(51,'道德与法治'),(55,'历史'),(59,'')],
'GHM':[(5,'道德与法治'),(10,'历史'),(16,'')],'GEM':[(27,'英语'),(33,'')]
}
locked=base/'ranges.json'
stamps={k:sources[k]['sha256'] for k in segments}
if locked.exists():assert json.loads(read(locked))==stamps,'Source changed. Recheck section boundaries.'
else:locked.write_text(js(stamps)+'\n','utf8')
pointers={}
for sid,ranges in segments.items():
    year=2000+int(sid[-2:]) if sid[-2:].isdigit() else 2026
    text=raw(sid)
    typ='一模' if sid in ('GEM','GHM') else '评析'
    note=('市教育局往年评析。' if sid.startswith('GA') else '媒体刊发的解读。')+('市一模，不作正式中考题。' if typ=='一模' else '命题分析不等同原卷、评分细则或当届预测。')
    for (start,sub),(stop,_) in zip(ranges,ranges[1:]):
        for j in range(start,stop):
            x=text[j-1]
            if len(x)<18:continue
            # Separate forward-looking commentary from evidence about past papers.
            if sid=='GS26' and j in (32,34,35,36,38,39,40,43,48,49,50,54,57,58):
                if j==39:
                    # Do not serve contradicted marks or predicted item names to a tutor.
                    x='对下一届的备考展望。文中阅读及写作分值与Z02附件2不一致，细分题型为媒体转述观点。请查目标届别的考查记录。'
                put(sid+'-L'+str(j),'备考观点',sub,year,sid,'提取段'+str(j),'媒体展望，不作原卷或计分依据',x,'年份为报道年份，不能当作当年试题或下一届题型。')
                continue
            nums=list(dict.fromkeys(int(n) for n in re.findall(r'第\s*([0-9]{1,2})\s*题',x)))
            ref=sid+'-L'+str(j)
            put(ref,typ,sub,year,sid,'提取段'+str(j),str(year)+'广州'+sub+typ+' '+' '.join('第%d题'%n for n in nums),x,note)
            for num in nums:
                key=f'{year}-{sub}-{typ}-{num}'
                rec=pointers.setdefault(key,dict(id=key,year=year,subject=sub,number=num,kind=typ,paragraphs=[]))
                rec['paragraphs'].append(ref)
save('items',pointers.values())

# Historical practical exam attachments, indexed by paper and page. No executable extraction.
labs={
2024:('GLA', ['平面镜与并联电流','摩擦力与电压调节','天平与电压测量','长度与电磁感应'],['二氧化碳','金属性质','碱性溶液','酸与溶液配制'],'洋葱表皮细胞观察'),
2025:('GT6',['凸透镜与灯泡电压','液体质量与并联电流','路程时间与电压测量','浮力与电压调节'],['粗盐提纯','二氧化碳','金属反应与晶体','酸的化学性质'],'显微观察'),
2026:('GT2',['水的沸腾与灯泡电流','平面镜与电压调节','摩擦力与并联电流','天平与电压测量'],['粗盐提纯','金属和碱的性质','二氧化碳','盐与溶液配制'],'血管与血流观察')}
lab_index=[]
for year,(sid,phys,chem,bio) in labs.items():
    z=zipfile.ZipFile(data/(sid+'.bin'))
    for file in z.infolist():
        assert file.filename.endswith('.pdf') and file.file_size<10000000
        p=pdf.PdfDocument(z.read(file))
        sub='生物学' if len(p)==2 else '化学' if len(p)==12 else '物理'
        topics,starts={'物理':(phys,[1,5,9,13] if year==2024 else [1,6,10,15]),'化学':(chem,[1,4,7,10]),'生物学':([bio],[1])}[sub]
        page_text=[re.sub(r'\s+','',page.get_textpage().get_text_range()) for page in p]
        assert sub in page_text[0][:180],(year,sub,page_text[0][:70])
        for k,(a,b) in enumerate(zip(starts,starts[1:]+[len(p)+1]),1):
            label=topics[k-1]
            ident=f'{sid}-{sub}-{k}'
            lab_index.append(dict(id=ident,subject=sub,year=year,paper=k,pages=[a,b-1],topic=label,source=sid))
            for j in range(a,b):
                txt=page_text[j-1]
                put(ident+'-p'+str(j),'实验',sub,year,sid,sub+'附件PDF第'+str(j)+'页',str(year)+'广州'+sub+'实验第'+str(k)+'套 '+label,txt,'往届考查范围。仅作纸面读图、数据分析和复盘，不能作为下届清单，不给出实操流程。')
save('experiments',lab_index)
# The brief practice records never contain the answer key.
for j,row in enumerate(lines(base.parent/'rounds.jsonl')):
    for field in ['q','transfer']:
        put('demo-'+row['id']+'-'+field,'原创题',row['subject'],'体验','LOCAL','rounds.jsonl 第'+str(j+1)+'行',row['focus'],row[field],'原创体验题，非真题。')
for q in lines(base/'exercises.jsonl'):
    put(q['id'],'原创题',q['subject'],'初中','LOCAL','exercises.jsonl '+q['id'],q['topic'],q['prompt'],'原创校内练习。教师复核提示和答案另查，不对应正式评分细则。')
db.execute("INSERT INTO search(search) VALUES('rebuild')")
db.executescript("ANALYZE; PRAGMA optimize;")
assert db.execute('pragma integrity_check').fetchone()[0]=='ok'
counts=dict(db.execute('SELECT kind,count(*) FROM entry GROUP BY kind'))
summary=dict(snapshot=day,verified=len(sources),unavailable=missing,pages=pages,rows=counts,bookIDs=len(books),lessons=len(lesson),numberPointers=len(pointers),labPapers=len(lab_index))
db.commit()
db.close()
os.replace(dbpath,local/'school.sqlite')
(base/'manifest.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2)+'\n','utf8')
print(js(summary))

