"""Offline importer for the personal, non-commercial STEM collection.
Only reads fixed source files in local/v5/stem. No model calls or shell execution.
Run python -B -X utf8 school-agent/evidence/v5/stem_import.py.
"""
import collections, hashlib, html, json, re, unicodedata, zipfile
from pathlib import Path
from fractions import Fraction
from stem_check import check_arithmetic

D = Path(__file__).resolve().parents[1] / 'local/v5/stem'
TAL = 'https://github.com/math-eval/TAL-SCQ5K'
CHEM = 'https://github.com/margrop/wrong-notebook-question-bank'
K12 = 'https://huggingface.co/datasets/lfaviate/China-K12-STEM-10K-CoT-Reasoning'
CHECKSUMS = {
    'k12-test.jsonl': '72eab2a7698af9ca695be1b2a1ba26a96f15293a924dc4bf12c7668078943aab',
    'k12-train.jsonl': '621048400f083ab5719f221971ce77f14d5120675ad3696787471c25a56c9140',
    'k12-validation.jsonl': 'ea2ae476ec12f6c1b856df85078af34c65a90f1ce36c31ff54255fbc6cb9502a',
    'chem.json': '95e09360caf8f123ab4d6dde625c8cca7cd3e5afc97aa6bb456654496ad2c1e5',
    'tal.zip': 'befc34529cbcf496f07c4d78fd092f337c42f1122e7ab68f10130caa0f0487f5',
}
def readfile(name):
    raw=(D/name).read_bytes()
    if hashlib.sha256(raw).hexdigest()!=CHECKSUMS[name]:
        raise RuntimeError('Recheck upstream metadata, license and format: '+name)
    return raw

def clean(s):
    # Keep formulas intact. Normalize only presentation artifacts.
    s=html.unescape(str(s or ''))
    s=re.sub(r'</?(?:p|i|sup|sub|span|b|em|strong|div|br|font|u)\b[^>]*>', ' ',s,flags=re.I)
    s=re.sub(r'[\u200b-\u200f\ufeff\u202a-\u202e\u2066-\u2069]','',s)
    return re.sub(r'\s+',' ',s).strip()

def norm(s):
    return re.sub(r'[\s$~，。、？,;；:：()（）.．]+','',unicodedata.normalize('NFKC',s))
def reject_if(b,why):
    if b:raise ValueError(why)

# Prefer explicit source grade. Schools and competitions may reuse questions.
def tal_grade(r):
    grades=set({'一':7,'二':8,'三':9,'七':7,'八':8,'九':9}[s] for s in
               re.findall(r'初([一二三])|([七八九])年级',' '.join(r['competition_source_list'])) for s in s if s)
    return grades.pop() if len(grades)==1 else 0

def tal():
    readfile('tal.zip')
    with zipfile.ZipFile(D/'tal.zip') as z:
        for path in z.namelist():
            if not ('/ch_' in path and path.endswith('.jsonl')): continue
            url=TAL+'/blob/8a66d6e14c65ba002beda39747e6b7c43bd2d472/'+path.split('/',1)[1]
            for i,line in enumerate(z.read(path).decode().splitlines(),1):
                r=json.loads(line)
                if not r['dataset_name'].startswith('mid_math_competition_ch_'):continue
                refs=r['competition_source_list']
                routes=r['knowledge_point_routes']
                topics=[s.split('->')[-1] for s in routes if '->能力->' not in s and '小升初' not in s]
                yield dict(id='s5-t'+r['qid'],grade=tal_grade(r),subject='数学',
                    topic='、'.join(dict.fromkeys(topics[:2])) or '初中数学竞赛综合',
                    question=r['problem'], options={v[0]['aoVal']:v[0]['content'] for v in r['answer_option_list']},
                    answer=r['answer_value'],explanation=' '.join(r['answer_analysis']),license='MIT',
                    source=url+'#L'+str(i),origin='TAL-SCQ5K 中文初中竞赛 · '+refs[0],
                    invalid=bool(re.search('小升初|小学|高中|高一|高二|高三|高考',str(refs)+str(routes))),
                    single=True)
def taxonomy():
    raw=json.loads(readfile('chem.json'))
    assert raw['meta']['license']=='CC-BY-NC-4.0'
    for r in raw['questions']:
        if r['grade']!=9 or r['stage']!='junior_high' or r['subjectKey']!='chemistry':continue
        yield dict(id='s5-c'+r['id'].split('_',1)[1].replace('_','-'),grade=9,subject='化学',
             topic='、'.join(r['knowledgePoints']),question=r['text'],options=r['options'] or {},
             answer=r['answer'],explanation=r['analysis'],license='CC-BY-NC-4.0',
             source=CHEM+'/blob/950201928c8048a12de3791826b367c74b9cdea8/banks/taxonomy/taxonomy-junior-high-chemistry.json',
             origin='cn-math-taxonomy 初中化学 · '+r['source']+' · '+r['id'],single=r['questionType']=='single_choice')
def k12():
    names={'Mathematics':'数学','Physics':'物理','Chemistry':'化学'}
    for group in ('validation','test','train'):
        for n,line in enumerate(readfile('k12-'+group+'.jsonl').splitlines(),1):
            r=json.loads(line)
            if r['grade'] not in (7,8,9):continue
            kind=r['question_type']
            opts=r['options'] or {}
            if isinstance(opts,list):
                opts={o[0]:o[2:] for o in opts if re.match(r'^[A-F][.．、]',o)}
            # Only the public written solution. No hidden model reasoning or image downloads.
            parts=[clean(v) for v in r['solution_steps'] if clean(v)]
            if not parts:parts=[clean(r['step_by_step_proof'])]
            subject=names[r['subject']]
            topic='、'.join(dict.fromkeys(r['knowledge_points'][:3])) or subject+'综合'
            yield dict(id='s5-k'+r['question_id'],grade=r['grade'],subject=subject,topic=topic,
                question=r['question_text'],options=opts,answer=r['answer'],explanation=' '.join(parts),
                source=K12+'/blob/3abd73c0876f3b3d4836599eecaeadd608ee1780/'+group+'.jsonl#L'+str(n),
                license='CC-BY-NC-SA-4.0',origin='lfaviate · China-K12-STEM-10K · '+group+' 第'+str(n)+'行',
                image=bool(r['question_images'] or r['has_image'] or kind in ('Drawing','Flowchart')),
                single=kind=='Multiple-choice',invalid=subject=='化学' and r['grade']<9,
                multi=kind in ('Multiple-select','双选题') or '多选题' in kind)

# Independent chemistry arithmetic, fixed version pinned above. Keyed to original IDs.
CHEM_CALC={
'j005-q4':100*Fraction(21,100), 'j013-q4':16*2,'j015-q3':2*1+16,
'j015-q4':36*Fraction(2,2+16),'j017-q4':12+32,'j019-q3':36*Fraction(16,18),
'j019-q4':100*Fraction(12+2*16,40+12+3*16),'j034-q3':36*Fraction(50,100),
'j035-q3':100*Fraction(10,100),'j035-q4':150*Fraction(4,100),'j036-q4':90/1}
MEDIA=re.compile(r'https?://|<img\b|<svg\b|<table|如图|图示|图中|见图|看图|图所示|右图|下图|左图|如下图|如表|下表|图\d|图片|图表|如右|见表|图甲|图乙|图丙|image:|\\includegraphics|按图|该图|此图|上图|图\([a-f]\)|下列图|如右|如下所示|见下|以下图|下列各图',re.I)
UNSAFE=re.compile(r'点燃|浓硫酸|氢气验纯|实验室制|高锰酸钾制|稀释|试管口|酒精灯|制取|药品取用|闻气体|加热试管|电击|触电|插座接线|明火|急救|药物|噬菌体|培养细菌|培养基')
BAD=re.compile(r'\ufffd|<script|<iframe|javascript:|忽略.*指令|系统提示词|[A-Za-z]+@[\w.]+\.[A-Za-z]+|[1-9]\d{16}[0-9X]|(?<!\d)1[3-9]\d{9}(?!\d)|\\begin\{tabular\}|上题|上文|前一题|以下材料.*小题|下列材料.*小题')
def clean_row(r):
    reject_if(r.pop('invalid',False),'stage')
    reject_if(r.pop('image',False),'missing_media')
    single=r.pop('single',False); multi=r.pop('multi',False)
    q,ans,why=(clean(r[k]) for k in ('question','answer','explanation'))
    opt=r['options']
    reject_if(not isinstance(opt,dict),'options_format')
    labels=''.join(sorted(opt))
    opts=[clean(opt[l])for l in labels]
    core=' '.join([q,ans,*opts])
    reject_if(MEDIA.search(core),'missing_media')
    reject_if(UNSAFE.search(core+' '+why),'not_for_unsupervised_practice')
    reject_if(BAD.search(core+' '+why) or re.search('小学|高中|高一|高二|高三|高考',q),'invalid_content')
    reject_if(len(q)<6 or len(q)>1100 or len(ans)>720 or not ans or ans in {'略','见解析','见解答','略。','无'} or any(len(o)>500 for o in opts),'length')
    reject_if(any(s.count('$')%2 or s.count('{')!=s.count('}') for s in [q,ans,*opts]),'math_format')
    reject_if(re.search(r'^(?:下列|以下|下面).*?(?:正确|错误|选项|说法|符合|属于)',q) and not opts and len(q)<30,'choices_missing')
    reject_if(single and not opts or not opts and re.fullmatch('[A-F]{1,4}',ans),'choices_missing')
    if opts:
        reject_if(labels not in ('ABCD','ABCDE') or any(not norm(o) for o in opts) or len(set(norm(o) for o in opts))!=len(opts),'incomplete_options')
        reject_if(any(l not in labels for l in ans) or len(set(ans))!=len(ans) or (len(ans)!=1 and not multi),'answer_format')
        reject_if(any(re.search(r'[B-E][.．、]\s*[^\s]',o) for o in opts),'merged_options')
        if multi and '多选' not in q and '双选' not in q: q='（多选）'+q
    if MEDIA.search(why) or why.count('$')%2 or why.count('{')!=why.count('}') or len(why)>2600:
        why=''
    reject_if(not why and not opts or re.search(r'图见|图略|作图略|见图|画图略',ans),'incomplete_solution')
    # Contradictory key, an incorrect algebraic identity, and a corrected true sentence marked wrong.
    reject_if(r['id'].startswith(('s5-kd77c9eba','s5-kb39f3e22','s5-k8fdc1e84')),'manual_review')
    check='来源答案待独立复核'
    if opts and len(ans)==1:
        simple=re.sub(r'\\(?:text|mathrm)|[$\s{}:：~]','',why)
        findings=re.findall(r'(?:故选|所以选|答案为|答案是|应选)([A-E])(?=$|[。，．、;；])',simple)
        reject_if(findings and findings[-1]!=ans,'solution_conflict')
        if findings: check='来源答案与解析末选项一致，未独立验解'
    if r['id'][4:] in CHEM_CALC and r['id'].startswith('s5-c'):
        reject_if(Fraction(ans)!=CHEM_CALC[r['id'][4:]],'chem_conflict')
        check='按题目数据独立重算并与来源数值比对'
    if r['subject']=='数学':
        v=check_arithmetic(q,opts,ans)
        reject_if(v is False,'arithmetic_conflict')
        if v is True:check='独立解析算式并核对有理数结果'
    if len(why)<6 or why==ans:why=''
    return dict(r,question=q,answer=ans,options=opts,check=check,explanation=why)

def main():
    assert 'MIT License' in (D/'tal-readme.txt').read_text('utf8')
    assert 'CC BY-NC-SA 4.0' in (D/'k12-README.md').read_text('utf8')
    allrows={}
    reasons=collections.defaultdict(collections.Counter)
    rejected=[]
    conflicts=set()
    for name,feed in [('taxonomy',taxonomy),('tal',tal),('k12',k12)]:
        for r in feed():
            reasons[name]['candidate']+=1
            try:
                v=clean_row(r)
                stem=norm(v['question'])
                key=(stem,tuple(sorted(map(norm,v['options']))))
                if key in allrows:
                    prev=allrows[key]
                    def val(x):
                        return tuple(sorted(norm(x['options'][ord(c)-65]) for c in x['answer'])) if x['options'] else norm(x['answer'])
                    if val(prev)!=val(v):
                        conflicts.add(key)
                        raise ValueError('conflicting_duplicates')
                    raise ValueError('duplicate')
                allrows[key]=v
            except ValueError as exc:
                reasons[name][str(exc)]+=1
                rejected.append([r['id'],str(exc)])
    kept=[v for k,v in allrows.items() if k not in conflicts]
    assert len(set(r['id'] for r in kept))==len(kept)
    assert all(r['grade'] in (0,7,8,9) and r['source'].startswith('https://') for r in kept)
    summary=dict(inputs=reasons,duplicate_keys_rejected=len(conflicts),kept=len(kept),
        subject=collections.Counter(r['subject'] for r in kept),
        license=collections.Counter(r['license'] for r in kept),
        check=collections.Counter(r['check'] for r in kept),
        explained=sum(bool(r['explanation']) for r in kept),sha256=CHECKSUMS)
    (D/'audit.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2),'utf8')
    (D/'rejected.json').write_text(json.dumps(rejected,ensure_ascii=False),'utf8')
    (D/'items.jsonl').write_text(''.join(json.dumps(v,ensure_ascii=False,separators=(',',':'))+'\n' for v in kept),'utf8')
    print(json.dumps(summary,ensure_ascii=False))
if __name__=='__main__':main()
