"""Deterministic, offline excerpt index of the six open Chinese junior volumes.

Never run TeX, read includes, crawl links, or import the separate review exercises.
Upstream rights statement: 悟数学/来源说明.md at the revision below.
"""
from pathlib import Path
from urllib.parse import quote
import hashlib
import json
import re
from collections import Counter

ROOT = Path(__file__).resolve().parents[1] / "local/release51"
REV = "ccc30a796390401b28aac5c610e81a257695e89f"
URL = "https://github.com/bruceben2000/math/blob/" + REV + "/"
LICENSE = "CC BY-SA 4.0"
TERMS = "https://creativecommons.org/licenses/by-sa/4.0/"
CREDIT = "大青花鱼《悟数学》初中部分。正文节选，调整换行、排版与公式标记，按 CC BY-SA 4.0 共享。未逐段审校，术语与进度请对照在用教材。"
VOLS = "一二三四五六"
# Hash the unmodified, non-executed source bytes. Source metadata alone is insufficient.
HASHES = (
    "64a07ff4dc6f87cd23b462a06d4b30d218ce421189aedf3ebce30acb6152a558",
    "23ee78c8bae49cf08ea2f0c84945c66b987ebe4520881fb51b3dad4fb43d07c2",
    "3fac3bb5ccb15c59833ac15e9ee8c0d1f97f730f7c75503797c9f72c94c263fc",
    "1edb24826eef1c0cec31ffb4f3fb70ab6f06241af7e133e6bdcb8ddf17f958f9",
    "206c44cfa87aaee804abc68f922877c2ca884c5d193395eadc3066dbd523d760",
    "815a920a70c25ef1cc3820aa80c52b14d809e6afd29306668a3521706b7d408d",
    "5bac3b637ad8bfe1ad824cfcbf5ca50e5ad5caf118cdcd533a15a03fe8b94002",
    "54e4afcd5d25f2e6b3797f26134f07ef46968b47038f062b0e193d4246d9fd45",
)


def read(name):
    p = ROOT / name
    if p.resolve() != p:
        raise ValueError(name)
    return p.read_bytes()


def inputs():
    manifest = json.loads(read("tr6.json"))
    if manifest["sha"] != REV or manifest.get("truncated"):
        raise ValueError("Unexpected upstream tree")
    tree = {e["path"]:e for e in manifest["tree"] if e["type"] == "blob"}
    files = [("wu.md", "README.md"), ("wu-license.txt", "LICENSE")]
    files.extend((f"wu{i}.tex", f"src/初中数学/初中第{n}册.tex") for i,n in enumerate(VOLS, 1))
    result = []
    for i, (name, path) in enumerate(files):
        raw = read(name)
        digest = hashlib.sha1(b"blob " + str(len(raw)).encode() + b"\0" + raw).hexdigest()
        if hashlib.sha256(raw).hexdigest() != HASHES[i] or digest != tree[path]["sha"] or len(raw) != tree[path]["size"]:
            raise ValueError("Snapshot mismatch " + path)
        data = raw.decode("utf-8-sig")
        if not i and ("习题内容摘录" not in data or "来源说明" not in data):
            raise ValueError("Recheck excluded content")
        if i == 1 and not data.startswith("Attribution-ShareAlike 4.0 International"):
            raise ValueError("License changed")
        if i >= 2:
            if not re.search(r"\\author\{[^\n]*大青花鱼",data) or data.count(r"\end{document}") != 1:
                raise ValueError("Unverified author or incomplete source " + path)
            result.append((i-1,path,data))
    return result


ENV = re.compile(r"\\(begin|end)\{([^{}]+)\}")
HEADING = re.compile(r"\\(chapter|section)\{([^{}]+)\}")
# Retain independent exposition only. Omit problems, answers, proofs, figures,
# tables, block quotations, appendices and every other non-prose environment.
REJECT = re.compile(
    r"如图|上图|下图|插图|图中|图示|图里|图[一二三四五六七八九0-9]|右图|左图|图所示|见图|画中|"
    r"上表|下表|附表|表中|右表|左表|见表|图表|示意图|图中的|图上|图所|图可知|图可以|"
    r"习题|练习|例题|上题|下题|见第|书中|摘自|选自|引用|引自|翻译|改编|节选|版权|来源于网络|《|》|"
    r"音符|旋律|节拍|音阶|曲谱|乐谱|音调|歌词|音乐|歌曲|演奏|唱歌|作曲|电话|邮箱|住址|学校|身份证|"
    r"密码|加密|解密|密钥|公钥|私钥|同余|大整数|分解质因数|RSA|https?[:/]|www\.|@|[0-9]{11,}|"
    r"上一节|上节|前一节|上一章|前一章|上面证明|上面的例|上面的图|该图|本册|第.{0,4}册|"
    r"[\x00-\x08\x0b-\x1f\ufffd]|<[/!A-Za-z]+[ >]|&|#|\\\\|\\(?:ref|cite|input|include|label|item|color|page|footnote|begin|end|url)\b"
)
FORMULA = re.compile(r"\$\$(.+?)\$\$|\$([^$]+)\$")
MATH = set("""frac sqrt overline angle triangle times div cdot circ cdots ldots cdotp
    alpha beta gamma delta theta varphi pi lambda mu sigma xi eta omega Delta Phi Omega
    sim cong equiv neq leqslant geqslant leq geq le ge approx pm mp parallel perp
    mapsto rightarrow leftarrow Rightarrow Leftrightarrow in notin subset subseteq
    forall exists neg cap cup emptyset infinity infty odot sin cos tan cot log ln
    left right big Big bigg Bigg text mathbb mathbf mathrm mathcal mbox vec
    widehat hat bar quad qquad sum prod lim to partial percent complement lvert rvert
    langle rangle cdots dots mid setminus pmatrix ldots min max""".split())


def paragraph(raw):
    s = "".join(x.strip() for x in raw).strip()
    if not s or REJECT.search(s) or len(s)>700:
        return None
    s = re.sub(r"\\(?:indent|noindent|displaystyle)\b\s*", "", s)
    for _ in range(3):
        s = re.sub(r"\\(?:textbf|textit|emph|underline|texttt)\{([^{}]+)\}",r"\1",s)
    def render(m):
        inner = (m[1] or m[2]).strip()
        return "$"+inner+"$"
    if "$" in FORMULA.sub("",s):
        return None
    s = FORMULA.sub(render,s)
    pieces = s.split("$")
    for j,part in enumerate(pieces):
        if j%2:
            if not part or re.search(r"\\(?![a-zA-Z{},!;:% ])",part):
                return None
            if set(re.findall(r"\\([a-zA-Z]+)",part)) - MATH:
                return None
            level=0
            for c in re.sub(r"\\[{}]", "", part):
                level += (c == "{") - (c == "}")
                if level < 0:
                    return None
            if level or part.count(r"\left") != part.count(r"\right"):
                return None
        elif re.search(r"[\\{}^_~]",part):
            return None
    if not re.search(r'(?:[。！？.!?][”」）]?\$?|\$[。！？])$',s):
        return None
    if any(s.count(a)!=s.count(b) for a,b in [("“","”"),("（","）"),("「","」")]):
        return None
    return s


def stream(data):
    chapter=section=0
    cn=sn=""
    stack=[]
    buf=[]
    start=0
    for no,line in enumerate(data.splitlines()+[""],1):
        line=re.split(r'(?<!\\)%',line)[0].strip()
        tag=HEADING.fullmatch(line)
        events=ENV.findall(line)
        if not line or tag or events or line.startswith((r"\newpage",r"\vspace",r"\clearpage")):
            if buf:
                p=paragraph(buf)
                yield (chapter,cn,section,sn,start,no-1,p) if p else None
                buf=[]
            if tag or events or line:
                yield None
        if events:
            for act,name in events:
                if act=="begin":
                    stack.append(name)
                elif not stack or stack.pop()!=name:
                    raise ValueError(f"Environment mismatch line {no}")
            continue
        if stack!=["document"]:
            continue
        if tag:
            if tag[1]=="chapter":
                chapter+=1
                cn=tag[2]
                section=0
                sn=""
            else:
                section+=1
                sn=tag[2]
            continue
        if not line or not section or cn in ("整数的性质","数的分解","同余","常用对数表"):
            continue
        if line.startswith((r"\newpage",r"\vspace",r"\clearpage")):
            continue
        if not buf:
            start=no
        buf.append(line)
    if stack:
        raise ValueError("Incomplete environment")
    yield None


DEPENDENT=re.compile(r"^(?:于是|而且|同时|而这|所以|那么|因而|这样|于是|这就|又因为|同样|同理|另外|总之|也就|"
                     r"这种|这里|这个|对于上述|由此|显然|上面|以上|如上|根据上|前面|因此|否则|再看|反之|"
                     r"它|他们|比如|例如|换句话说|此时|综上|接下来|即|再把|故|从而|可见|此式|该|反过来|其中)")

# Only applies to this exact, hash-pinned source. Omit passages which still
# assume a previous construction, use unsupported notation, or need revision.
OMIT = {
    1:{141,438,461,874,964,1194,1218,1320,1417,1463},
    2:{175,198,275,284,296,302,353,454,767,789,1066,1226},
    3:{42,105,160,180,520,560,609,654,724,746,781,874,951,962,970,1044,1065,1145,1170,
       1387,1409,1432,1439,1621,1798,1817,1874},
    4:{172,307,622,645,800,817,1092,1096,1142,1162,1242,1280,1298,1359,1372,1384,1406,1420},
    5:{23,38,108,285,512,563,598,747,793,897,908,961,980,1075,1104,1185,1198,1212,1260,
       1301,1342,1454,1737,1767,1784,2006,2127,2181,2216,2235,2253},
    6:{140,389,406,508,886,1057,1118,1239,1248,1280,1878,1932,1945,1957,2027,2054,2218,2297,
       2352,2369,2376,2394,2498,2508}
}


def excerpts(volume,path,data):
    def pack(group):
        ch,heading,sec,topic,lo,_,_=group[0]
        hi=group[-1][5]
        text="\n".join(r[-1] for r in group)
        if lo in OMIT[volume] or "$$" in text or re.search("姓名|住址|邮箱|见上|上述例|图中|从图|下图|该图|结合图|见前|如上所述|以上例子|上面两个例子",text):
            return None
        if len(text)<56 or len(re.findall("[一-龥]",text))<30 or DEPENDENT.search(text):
            return None
        if len(FORMULA.sub("",text))<len(text)*.29:
            return None
        if text.endswith(("？","?")) or re.match(r"^(?:[，。；：、？！]|[0-9]+[.、])", text):
            return None
        return dict(id=f"wu-{volume}-{lo}",subject="数学",grade=0,topic=topic,
                    title=f"《悟数学》初中第{VOLS[volume-1]}册 第{ch}章 {heading} 第{sec}节 {topic}",
                    source=f"{URL}{quote(path)}#L{lo}-L{hi}",license=LICENSE,credit=CREDIT,text=text,
                    volume=volume,chapter=ch,section=sec,loc=f"源文件第{lo}至{hi}行",licenseUrl=TERMS)
    group=[]
    for row in stream(data):
        if group and (not row or sum(len(r[-1])+1 for r in group)+len(row[-1])>500):
            if result:=pack(group):
                yield result
            group=[]
        if row:
            if not group and DEPENDENT.match(row[-1]):
                continue
            group.append(row)


def collect():
    items=[]
    seen=set()
    for volume,path,data in inputs():
        for row in excerpts(volume,path,data):
            key=re.sub(r'\s','',row['text'])
            if key not in seen:
                seen.add(key)
                items.append(row)
    if len({r["id"] for r in items})!=len(items) or len({r["volume"] for r in items})!=6:
        raise ValueError("Coverage or ID check failed")
    return items


if __name__=="__main__":
    out=ROOT/"books.jsonl"
    if out.resolve()!=out:
        raise ValueError(out)
    items=collect()
    out.write_bytes("".join(json.dumps(r,ensure_ascii=False)+"\n" for r in items).encode())
    print(len(items),Counter(r["volume"] for r in items),len({r["topic"] for r in items}),sum(len(r["text"]) for r in items))
