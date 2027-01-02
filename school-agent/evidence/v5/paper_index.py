"""Read-only source checking and local-only full-text indexing. Run with python -B."""
from paper_collect import *
from collections import Counter
import zipfile,logging
logging.getLogger('pypdf').setLevel(logging.ERROR)
OFFICIAL='https://gzzk.gz.gov.cn/attachment/7/7996/7996507/10751739.zip'
ARCHIVE='ef8bae5642fbc1f3ae200eb2e0e55a00b776d60dde6d800d47c09137e52fe1af'
def pdfentry(key,subject,year,region,source,origin,path,raw,scope):
    ok(raw.startswith(b'%PDF-'))
    pdf=PdfReader(io.BytesIO(raw))
    if pdf.is_encrypted:raise ValueError('加密，跳过')
    ok(1<=len(pdf.pages)<=180)
    rows=[]
    for i,page in enumerate(pdf.pages,1):
        try:
            txt=page.extract_text().strip()
            if txt.count('\ufffd')>len(txt)*.03:txt=''
        except Exception:txt=''
        rows.append(dict(page=i,text=txt))
    count=sum(len(r['text'])>=40 for r in rows)
    dump(key+'.jsonl',rows)
    return dict(id=key,subject=subject,year=year,region=region,source=source,origin=origin,path=path,
        sha256=sha256(raw).hexdigest(),pages=len(rows),textPages=count,
        check=f'{scope}。已核文件，{count}/{len(rows)}页含可提取文字，图形、公式、扫描页须回查，非题目答案校验。')
def local_archive():
    cached=ROOT.parent.parent/'2027-01-01/GT2.bin'
    if not cached.is_file():return
    ok(cached.resolve()==cached)
    raw=cached.read_bytes();ok(sha256(raw).hexdigest()==ARCHIVE)
    with zipfile.ZipFile(io.BytesIO(raw)) as doc:
        for idx,subject in enumerate(('物理','化学','生物学'),1):
            info=doc.infolist()[idx-1]
            ok(info.filename.endswith('.pdf') and subject in info.filename and info.file_size<3000000)
            key=f'p5-gz26-{idx}'
            b=doc.read(info)
            save(key+'.pdf',b)
            yield pdfentry(key,subject,2026,'广州',OFFICIAL,info.filename,key+'.pdf',b,'既有官方实验范围附件，仅用于范围核对，非笔试卷')
def index():
    pdfs=list(local_archive())
    md=[]
    failed=[]
    for repo in REPOS:
        rows=choose(repo,tree(repo,False))
        seen=set()
        for node in rows:
            name=Path(node['path']).name
            if not re.match(r'20\d\d',name) or node['sha'] in seen:continue
            seen.add(node['sha'])
            try:
                b=read(repo,node,False)
                sourceurl=source(repo,node)
                rawpath=local(repo,node)
                key='p5-'+repo+'-'+node['sha'][:16]
                year=int(name[:4])
                if repo=='qian':
                    subject=next(s for s in ['物理','英语','数学','化学'] if s in name)
                    pdfs.append(pdfentry(key,subject,year,'贵阳',sourceurl,name,rawpath,b,'贵州第三方收录，个人非商业学习参考，版权归出题单位，学年按起始年索引'))
                else:
                    s=int(node['path'].split('/')[1][0])
                    subject=['','语文','数学','英语','物理','化学','道德与法治','历史'][s]
                    text=b.decode('utf8')
                    ok(len(text.strip())>100)
                    md.append(dict(id=key,subject=subject,year=year,region='深圳',source=sourceurl,origin=name,
                        path=rawpath,sha256=sha256(b).hexdigest(),lines=len(text.splitlines()),chars=len(text),
                        check='第三方转写，已核文件。可能缺图、丢失公式或有答案偏差，仅限本机参考，须与原卷核对。'))
            except Exception as e:failed.append([name,type(e).__name__])
    for dst,rows in (('papers.jsonl',pdfs),('mdpapers.jsonl',md)):
        ok(len(set(x['id'] for x in rows))==len(rows))
        dump(dst,rows)
        print(dst,len(rows),Counter(r['subject'] for r in rows),len(set((r['subject'],r['year']) for r in rows)))
    print('Failed',len(failed),failed[:2])
    print('PDF pages',sum(x['pages'] for x in pdfs),'pages with text',sum(x['textPages'] for x in pdfs))
if __name__=='__main__':index()
