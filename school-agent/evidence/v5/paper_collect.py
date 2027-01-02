"""Local study archive. Fixed public repositories, no code execution or authentication."""
from pathlib import Path
from hashlib import sha256,sha1
from urllib.parse import quote
from concurrent.futures import ThreadPoolExecutor
import subprocess, json, sys,re,unicodedata,io
from pypdf import PdfReader
ROOT=Path(__file__).resolve().parents[1]/'local'/'v5'/'paper'
REPOS={'sz':'szkakalau/szzk-llm','qian':'Serennity007/guizhou-exam-papers'}
SNAP={'sz':'9963806b0c1ffc9dcca90173ccd2ef7a2b68ded9','qian':'8bc86701385a3ae44b1ea77aef5ec5f6d86a9b38'}
def ok(x):
    if not x:raise ValueError('核验未通过')
def dest(path):
    root=ROOT/path
    ok(root==root.resolve() and root.is_relative_to(ROOT) and '..' not in root.parts)
    return root
def save(path,data):
    p=dest(path)
    if p.exists() and p.read_bytes()==data:return
    p.parent.mkdir(exist_ok=True,parents=True)
    p.write_bytes(data)
def dump(path,rows):
    save(path,''.join(json.dumps(r,ensure_ascii=False,separators=(',',':'))+'\n' for r in rows).encode())
def get(url):
    ok(url.startswith(('https://raw.githubusercontent.com/','https://api.github.com/repos/','https://jyj.fuzhou.gov.cn/')))
    p=subprocess.run(['curl.exe','-q','-fsS','--connect-timeout','12','--max-time','60','--max-filesize','28000000','--proto','=https',url],capture_output=True,timeout=75)
    if p.returncode:raise ValueError('curl-'+str(p.returncode))
    return p.stdout
def tree(repo,net):
    name=repo+'-tree.json'
    if not dest(name).exists() and net:
        save(name,get('https://api.github.com/repos/'+REPOS[repo]+'/git/trees/'+SNAP[repo]+'?recursive=1'))
    t=json.loads(dest(name).read_bytes())
    ok(t['sha']==SNAP[repo] and not t['truncated'])
    return [x for x in t['tree'] if x['type']=='blob' and 30<x['size']<28000000]
def source(repo,r):
    return 'https://raw.githubusercontent.com/'+REPOS[repo]+'/'+SNAP[repo]+'/'+quote(r['path'])
def local(repo,r):
    return repo+'/'+r['sha']+('.txt' if r['path']=='LICENSE' else Path(r['path']).suffix)
def read(repo,r,net):
    ok(re.fullmatch('[a-f0-9]{40}',r['sha']) and '..' not in r['path'] and r['path'].endswith(('.json','.md','.pdf','LICENSE')))
    path=local(repo,r)
    if dest(path).is_file():b=dest(path).read_bytes()
    elif net:b=get(source(repo,r))
    else:raise ValueError('missing')
    ok(len(b)==r['size'] and sha1(b'blob '+str(len(b)).encode()+b'\x00'+b).hexdigest()==r['sha'])
    if path.endswith('.pdf'):ok(b.startswith(b'%PDF-'))
    else:b.decode('utf8')
    if not dest(path).exists():save(path,b)
    return b
def choose(repo,t):
    if repo=='qian':return [r for r in t if r['path'].startswith('初三/') and r['path'].endswith('.pdf') and '白皮书' not in r['path']]
    return [r for r in t if (r['path'].startswith('exam-papers/') and r['path'].endswith('.md')) or r['path'] in ['data/extracted_questions_fixed.json','data/extracted_questions.json']]
def fetch(args):
    ROOT.mkdir(parents=True,exist_ok=True)
    net='--fetch' in args
    jobs=[]
    for repo in REPOS:
        t=tree(repo,net)
        license=next(r for r in t if r['path']=='LICENSE')
        try:
            terms=read(repo,license,net).decode('utf8')
            ok('MIT License' in terms if repo=='sz' else '仅供学习参考使用，不得用于商业用途' in terms)
        except Exception as e:
            print(repo,'license',str(e)[:68]);continue
        for r in choose(repo,t):
            if '--sample' in args:
                if repo=='sz' and not (r['path'].endswith('fixed.json') or ('2024年' in r['path'] and '解析卷' in r['path'] and any(s in r['path'] for s in ('数学','化学')))):continue
                if repo=='qian' and '一模英语试卷（解析）' not in r['path']:continue
            if not any(p['sha']==r['sha'] for _,p in jobs):jobs.append((repo,r))
    def worker(job):
        repo,r=job
        try:
            b=read(repo,r,net)
            return dict(repo=repo,path=local(repo,r),source=source(repo,r),origin=r['path'],sha256=sha256(b).hexdigest(),size=len(b))
        except Exception as e:
            return dict(repo=repo,origin=r['path'],error=str(e)[:60])
    with ThreadPoolExecutor(4) as pool:
        status=list(pool.map(worker,jobs))
    dump('sample.jsonl' if '--sample' in args else 'sources.jsonl',status)
    print('Verified',sum(1 for r in status if 'size' in r),'of',len(status),[r.get('error') for r in status if 'error' in r][:5])
if __name__=='__main__':fetch(sys.argv[1:])
