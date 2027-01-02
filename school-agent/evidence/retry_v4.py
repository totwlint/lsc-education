"""Maintenance-only retries for the two official Fujian PDF links. No input URLs."""
import hashlib,json,subprocess
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from tempfile import TemporaryDirectory
from pypdf import PdfReader

root=Path(__file__).resolve().parent/'local/v4'
links={'geo-bio':'tzgg/202506/P020250621691786761170','main':'zlxz/202506/P020250621484775049990'}

def collect(key):
    url='https://jyj.fuzhou.gov.cn/zwgk/cswz/fzygzz/'+links[key]+'.pdf'
    pdf=root/('fj25-'+key+'.pdf')
    meta=pdf.with_suffix('.json')
    if any(p.resolve()!=p for p in (root,pdf,meta)):raise ValueError('本机目录异常')
    if meta.exists() or pdf.exists():
        if meta.exists() and pdf.exists():
            data=json.loads(meta.read_bytes())
            if data['url']==url and hashlib.sha256(pdf.read_bytes()).hexdigest()==data['sha256']:return key,'缓存已核实'
        return key,'缓存待核对'
    with TemporaryDirectory(dir=root) as tmp:
        p=Path(tmp)/'paper.pdf'
        run=subprocess.run(['curl.exe','-q','-fsS','--proto','=https','--max-time','60','--connect-timeout','15',
                            '--max-filesize','85000000','-o',str(p),url],capture_output=True)
        if run.returncode or not p.is_file() or not p.read_bytes().startswith(b'%PDF-'):return key,'未取得有效 PDF'
        pages=len(PdfReader(p).pages)
        if not pages:return key,'无页面'
        info=dict(url=url,pages=pages,sha256=hashlib.sha256(p.read_bytes()).hexdigest(),state='待人工核对')
        p.rename(pdf)
        meta.write_text(json.dumps(info,ensure_ascii=False),'utf8')
        return key,'已缓存，待人工核对'

if __name__=='__main__':
    root.mkdir(exist_ok=True,parents=True)
    with ThreadPoolExecutor(2) as pool:
        results=list(pool.map(collect,links))
        for r in results:print(*r)
        raise SystemExit(int(any(not r[1].startswith(('已缓存','缓存已核实')) for r in results)))
