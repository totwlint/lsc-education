"""Download only a reviewed list of public, anonymous resources. Private cache stays out of releases."""
from pathlib import Path
from urllib.parse import urlsplit
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from lxml import html
from pypdf import PdfReader
import subprocess, hashlib, json, re, io, sys
root=Path(__file__).resolve().parent
folder=root/'local'/'v3'
folder.mkdir(parents=True,exist_ok=True)
if folder.resolve()!=folder.absolute():raise ValueError("cache path")
sources=[
 ('EN25','英语','公开预览，仅作线索','https://zy.21cnjy.com/23782722'),
 ('CN24','语文','公开转载，仅作线索','https://kaosj.com/papers/2024/07/2024-zhongkao-chinese-guangdong-cb59669800-paper/'),
 ('M9A','数学','出版社教材目录','https://www.pep.com.cn/products/jc/czjks/201602/t20160228_1258416.shtml'),
 ('M9B','数学','出版社教材目录','https://www.pep.com.cn/products/jc/czjks/201602/t20160228_1258442.shtml'),
 ('P9','物理','出版社教材目录','https://www.pep.com.cn/products/jc/czjks/201510/t20151026_1250822.shtml'),
 ('P9NEW','物理','出版社教材介绍','https://www.pep.com.cn/xw/zt/hd/12/xjcjs/cz/202409/t20240925_1995627.html'),
 ('C9A','化学','出版社教材目录','https://www.pep.com.cn/products/jc/czjks/201510/t20151026_1250821.shtml'),
 ('C9B','化学','出版社教材目录','https://www.pep.com.cn/products/jc/czjks/201510/t20151026_1250711.shtml'),
 ('PE9','体育与健康','出版社教材目录','https://www.pep.com.cn/products/jc/czjks/201510/t20151026_1250783.shtml'),
 ('CN9','语文','出版社教材介绍','https://www.pep.com.cn/rjyc/kcjc/gjkc/tbjc/yw9s/'),
 ('EN9B','英语','广州版九下第一单元教学设计','https://statics.scnu.edu.cn/pics/gdtefl/2017/0809/1502286911565480.pdf'),
 ('GZ23','综合','2023广州实验考查范围','https://gzzk.gz.gov.cn/attachment/7/7343/7343921/8910452.pdf'),
 *[(f'P{i}',s,'公开试题页面，第三方整理，仅作线索','https://zujuan.21cnjy.com/paper/view/'+str(i)) for i,s in
   [(5605777,'数学'),(5341734,'数学'),(5594854,'物理'),(5346619,'物理'),(6890115,'物理'),(8007619,'历史'),(6434302,'化学')]]
]
def hashof(b):return hashlib.sha256(b).hexdigest()
def load(row):
    key,subject,kind,url=row
    if not re.fullmatch('[A-Z0-9]+',key) or urlsplit(url).netloc not in {'www.pep.com.cn','gzzk.gz.gov.cn','statics.scnu.edu.cn','zujuan.21cnjy.com','zy.21cnjy.com','kaosj.com'}:raise ValueError(key)
    meta=folder/(key+'.json')
    raw=folder/(key+'.bin')
    dest=folder/(key+'.jsonl')
    if meta.exists():
        a=json.loads(meta.read_bytes())
        if a['url']==url and a['sha256']==hashof(raw.read_bytes()) and a['textSHA256']==hashof(dest.read_bytes()):return key,'verified'
        raise ValueError('cache changed '+key)
    p=subprocess.run(['curl.exe','-q','-fsS','--proto','=https','--max-filesize','26214400','--max-time','45','--connect-timeout','12','--compressed','-w','%{http_code}',url],capture_output=True)
    if p.returncode or p.stdout[-3:]!=b'200':return key,'failed',p.returncode,p.stdout[-3:].decode('ascii','ignore')
    data=p.stdout[:-3]
    if url.endswith('pdf'):
        if not data.startswith(b'%PDF'):return key,'non-pdf'
        lines=[re.sub(r'\s+',' ',pg.extract_text()).strip() for pg in PdfReader(io.BytesIO(data)).pages]
        title=kind
    else:
        htmltext=data.decode('utf8','replace')
        if htmltext.count('\ufffd')>10:htmltext=data.decode('gb18030','replace')
        doc=html.fromstring(htmltext,parser=html.HTMLParser(no_network=True))
        title=''.join(doc.xpath('//title/text()')).strip()
        if re.search('验证|访问受限|404|错误|登录|安全检查|验证码',title):return key,'blocked'
        for n in doc.xpath('//style|//script|//noscript|//iframe|//form|//svg|//footer|//header|//nav'):n.drop_tree()
        lines=[' '.join(z.split()) for z in doc.xpath('//body//text()') if z.strip()]
    txt=''.join(lines)
    if len(txt)<180 or not re.search('九年级|广州市|广州版|初中|物理',txt+title):return key,'no usable text'
    if '21cnjy' in url and ('广州' not in title or subject not in title or '试题' not in txt and '答案' not in txt):return key,'unverified paper'
    raw.write_bytes(data)
    dest.write_bytes(''.join(json.dumps(dict(id=key+'-'+str(n),loc=('p' if url.endswith('pdf') else 'L')+str(n),text=l),ensure_ascii=False)+'\n' for n,l in enumerate(lines,1) if l).encode())
    info=dict(id=key,subject=subject,kind=kind,url=url,checked=date.today().isoformat(),title=title,sha256=hashof(data),textSHA256=hashof(dest.read_bytes()),chars=len(txt),units=len(lines))
    meta.write_text(json.dumps(info,ensure_ascii=False),'utf8')
    return key,len(txt),title[:40]
def attempt(row):
    try:
        return load(row)
    except Exception as error:
        # One broken document or changed cache must not stop other independent downloads.
        return row[0], 'check source or cache', type(error).__name__

if __name__=='__main__':
    requested=set(sys.argv[1:])
    if requested-{r[0] for r in sources}:
        raise SystemExit('未知来源编号。只接受清单内的公开来源。')
    count=0
    with ThreadPoolExecutor(4) as pool:
        for item in pool.map(attempt,[r for r in sources if not requested or r[0] in requested]):
            print(item,flush=True)
            count+=int(item[1]=='verified' or isinstance(item[1],int))
    total=len(requested) or len(sources)
    print(f'已核验缓存或新增 {count}/{total}，其余待重试或人工核查。')
    sys.exit(0 if count==total else 1)
