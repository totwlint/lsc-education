"""Read only reviewed public URLs. Immutable cache. Never run downloaded files."""
from pathlib import Path
import json, re, sys, hashlib, subprocess, concurrent.futures, datetime, urllib.parse
from lxml import html
base=Path(__file__).resolve().parent
cache=base/'local'/'2027-01-01'
cache.mkdir(exist_ok=True,parents=True)
def records(f):
    return [json.loads(s) for s in (base/f).read_text(encoding="utf8").splitlines() if s.strip()]
def collect(r):
    key,u=r['id'],r['url']
    h=urllib.parse.urlparse(u)
    if not re.fullmatch('[A-Z0-9_]+',key) or h.scheme!='https' or h.username or h.port or not (h.hostname.endswith(('.gov.cn','.pep.com.cn','.qpedu.cn','.edu.cn','.smartedu.cn','.ycwb.com','.dayoo.com','.gz-cmc.com','.sina.com.cn','.gztv.com','.nfnews.com','.gd.gov.cn')) or h.hostname in ('61me.com','www.ai2book.com')): return key+' domain not in list'
    meta=cache/(key+'.json')
    if meta.exists():
        data=json.loads(meta.read_text('utf8'))
        if data['url']==u and hashlib.sha256((cache/(key+'.bin')).read_bytes()).hexdigest()==data['sha256']:return None
        return key+' cache differs'
    res=subprocess.run(['curl.exe','-q','--silent','--show-error','--connect-timeout','12','--max-time','145' if key in ('NCP','NCQ','NL4') else '38','--max-filesize','83886080','--proto','=https','--compressed','-f','-w','%{http_code}',u],capture_output=True)
    data,status=res.stdout[:-3],res.stdout[-3:]
    if res.returncode or status!=b'200' or len(data)<300: return key+' fail '+str(res.returncode)+' '+str(status)
    kind='pdf' if data.startswith(b'%PDF') else 'zip' if data.startswith(b'PK\x03\x04') else 'html'
    if h.path.lower().endswith(('.pdf','.zip')) and kind!=h.path[-3:].lower():return key+' wrong type'
    title=''
    if kind=='html':
        s=data.decode('utf8',errors='replace')
        if s.count('\ufffd')>70:s=data.decode('gb18030',errors='replace')
        if '<html' not in s.lower() and '<!doctype' not in s.lower():return key+' not html'
        dom=html.fromstring(s,parser=html.HTMLParser(no_network=True))
        title=''.join(dom.xpath('//title/text()')).strip()
        if re.search('安全验证|请进行验证|404|出错|找不到|安全检查|请求失败|访问验证|无法访问|拦截|异常|验证码|访问受限',title):return key+' block'
        links=[]
        for tag in dom.xpath('//a[@href]'):
            link=urllib.parse.urljoin(u,tag.get('href'))
            if link.startswith(('http://','https://')):links.append([tag.text_content().strip()[:160],link])
        (cache/(key+'.links.json')).write_text(json.dumps(links,ensure_ascii=False),'utf8')
        for el in dom.xpath('//style|//script|//noscript|//iframe|//svg|//form'):el.drop_tree()
        lines=[' '.join(line.split()) for line in dom.xpath('//body//text()') if line.strip()]
        (cache/(key+'.txt')).write_text('\n'.join(lines),'utf8')
        if len(''.join(lines))<100: return key+' dynamic/no content'
    (cache/(key+'.bin')).write_bytes(data)
    meta.write_text(json.dumps({**r,'kindFile':kind,'pageTitle':title,'checked':datetime.date.today().isoformat(),'bytes':len(data),'sha256':hashlib.sha256(data).hexdigest()},ensure_ascii=False),'utf8')
    return key+' '+str(len(data))+' '+title[:32]
if __name__=='__main__':
    rows=records("access.jsonl")
    if len(sys.argv)>1:rows=[r for r in rows if r['id'] in sys.argv[1:]]
    with concurrent.futures.ThreadPoolExecutor(5) as pool:
        for line in pool.map(collect,rows):
            if line: print(line,flush=True)
