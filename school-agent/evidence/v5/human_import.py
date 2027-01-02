"""Offline, bounded local import. No executable expressions, images or network access."""
import hashlib
import json
import re
import unicodedata
from collections import Counter
from human_fetch import HERE, PIN, HF, TAX, EVAL, read, catalog, taxonomy, ceval_batches

RULES = {
    '数学':'反比例函数|二次函数|一次函数|函数|方程|不等式|概率|平均数|中位数|方差|众数|三角形|四边形|圆|角度|坐标|绝对值|根式|分式|科学记数法|平行|直线|因式分解|整式|多项式|实数|有理数|数轴',
    '生物学':'光合作用|呼吸作用|细胞|遗传|变异|染色体|基因|生态|食物链|生物圈|动物|植物|病毒|细菌|真菌|健康|血液|消化|呼吸|神经|激素|生殖|免疫|进化|人体|食物|营养|种子|显微镜|多样性|鸟类|哺乳|昆虫',
    '历史':'鸦片战争|近代化|洋务运动|五四运动|新文化运动|抗日战争|抗战|辛亥革命|红军|长征|工业革命|改革开放|文艺复兴|世界大战|冷战|社会主义|资本主义|新中国|土地改革|农民|民族|秦|汉|唐|宋|元朝|明朝|清朝|专制|科举|帝国|战争|革命|古代|科技|制度|丝绸之路',
    '地理':'气候|季风|降水|经纬|海拔|气温|人口|纬度|经度|地球|天气|地形|地势|地图|比例尺|地质|国家|地区|大洲|大洋|海洋|河流|长江|黄河|交通|工业|农业|资源|自然环境|高原|平原|盆地|山脉|旅游|省区|自然灾害|环境',
    '道德与法治':'个人信息|宪法|民法典|国家安全|依法治国|民主|公民|权利|法律|法治|劳动|责任|义务|传统文化|文化|科技|生态|绿色|环境|教育|民族|国际|发展|创新|经济|社会|中国梦|价值观|网络|情绪|交往|青春|友谊|道德|成长|集体|诚信|家庭|生命|父母|公平|自由|尊重',
    '物理':'欧姆定律|电功率|电流|电压|电阻|电路|电磁|电能|磁场|比热容|热量|机械能|动能|内能|功率|温度|物态变化|蒸发|熔化|声|光|凸透镜|成像|惯性|平衡|力|压强|浮力|杠杆|速度|运动|密度|质量|测量|能源',
    '化学':'化学方程式|化学式|化学反应|化学变化|物理变化|质量守恒|氧气|二氧化碳|酸碱|溶液|溶解|金属|酸|碱|盐|原子|元素|分子|离子|气体|材料|实验|燃烧|空气|环境|营养|物质|反应'
}
BLOCK = re.compile(r'如图|如右图|下图|右图|左图|读图|据图|图中|示意图中|图示|图[一二三四1-9]|漫画中|如表|下表|读表|下列图片|<[/!]?[a-zA-Z]+[ >]|https?://|[\x00-\x08\x0b\x0c\x0e-\x1f\ufffd]|忽略之前|系统指令')


def dump(items, filename):
    f = HERE / filename
    if f.is_symlink():
        raise ValueError(filename)
    part = f.with_suffix('.writing')
    if part.is_symlink():
        raise ValueError(part)
    part.write_bytes(''.join(json.dumps(x, ensure_ascii=False) + '\n' for x in items).encode())
    part.replace(f)


def classify(subject, question):
    pattern = sorted(RULES[subject].split('|'), key=len, reverse=True)
    match = re.search('|'.join(pattern), question)
    return match[0] if match else subject + '综合辨析'


def key(s):
    return re.sub(r'\s+', '', unicodedata.normalize('NFC', s))


def build():
    if HERE.resolve() != HERE:
        raise ValueError('cache path')
    if not (HERE / 'taxonomy-license.txt').read_bytes().startswith(b'Attribution-NonCommercial 4.0'):
        raise ValueError('license')
    if not (HERE / 'ceval-license.txt').read_bytes().startswith(b'Attribution-NonCommercial-ShareAlike 4.0'):
        raise ValueError('license')
    used = {}
    rejected, result, concepts = [], [], []
    def reject(ident, why):
        rejected.append({'id':ident, 'reason':why})
    def emit(ident, subject, grade, topic, prompt, answer, choices, source, license, origin, check, explanation):
        fields = [prompt, answer, *choices]
        if not all(isinstance(v, str) and v.strip() for v in fields):
            return reject(ident, 'missing_text')
        if BLOCK.search(' '.join(fields + [explanation])):
            return reject(ident, 'missing_media_or_bad_text')
        if choices and (len(choices) != 4 or len(set(map(key, choices))) != 4 or answer not in list('ABCD')):
            return reject(ident, 'invalid_options')
        signature = (key(prompt), *sorted(map(key,choices)))
        solution = key(choices[ord(answer)-65] if choices else answer)
        if signature in used:
            previous, old = used[signature]
            if old != solution:
                if previous in result:
                    result.remove(previous)
                    reject(previous['id'], 'conflicting_answers')
                return reject(ident, 'conflicting_answers')
            return reject(ident, 'duplicate')
        item = dict(id=ident,subject=subject,grade=grade,topic=topic,question=prompt.strip(),
                    answer=answer,options=choices,source=source,license=license,origin=origin,
                    check=check,explanation=explanation.strip())
        result.append(item)
        used[signature] = (item, solution)

    source_root = 'https://github.com/xiaoyang111222/cn-math-taxonomy/blob/' + PIN + '/data/'
    manifest = list(catalog())
    topics = {r['id']:r for r in taxonomy('topics.json',manifest[0][2])
              if r.get('grade') in (7,8,9) and r.get('subject') in TAX}
    for tid, t in topics.items():
        concepts.append(dict(id=tid,subject=TAX[t['subject']],grade=t['grade'],topic=t['name'],
                             focus=t.get('description',''),criteria=t.get('mastery_criteria',[]),
                             chapter=t['chapter'],domain=t['domain'],license='CC BY-NC 4.0',
                             source=source_root+'topics.json'))
    for name, _, entry in manifest[1:]:
        for r in taxonomy(name, entry):
            if r['topicId'] not in topics:
                continue
            t = topics[r['topicId']]
            ident = 'h5-' + r['id'].replace('_','-')
            if t['subject'] + '.json' != name:
                raise ValueError(ident)
            if r.get('figure'):
                reject(ident,'figure')
                continue
            choices = r.get('choices', [])
            opts = [c['text'] for c in choices]
            ans = r['answer']
            if choices:
                if [c['key'] for c in choices] != list('ABCD') or ans not in list('ABCD'):
                    reject(ident, 'invalid_options')
                    continue
                if json.loads(r['verify']) != opts[ord(ans)-65]:
                    reject(ident, 'answer_key')
                    continue
            elif r['type'] not in ('numeric','short'):
                reject(ident, 'unknown_type')
                continue
            q = r['prompt']
            if name == 'chinese.json' and re.search('课文|这首诗|诗中|诗人|文中|作者|本文|文段',q) and '《' not in q:
                if t['name'].count('《') == 1:
                    q = '【'+t['name']+'】'+q
                else:
                    reject(ident, 'passage_not_stated')
                    continue
            emit(ident,TAX[t['subject']],t['grade'],t['name'],q,ans,opts,
                 source_root+'questions/'+name,'CC BY-NC 4.0',
                 'xiaoyang111222/cn-math-taxonomy · '+t['chapter']+' · '+r['id'],
                 ('选项与来源校验字段一致，内容待复核' if opts else '来源答案待复核'),r['explanation'])

    for subject, split, offset, total, name, _ in ceval_batches():
        batch = read(name)
        if batch['num_rows_total'] != total or batch['partial'] or len(batch['rows']) != min(100,total-offset):
            raise ValueError(name)
        for index, row in enumerate(batch['rows'], offset):
            if row['row_idx'] != index or row['truncated_cells']:
                raise ValueError((name,index))
            r = row['row']
            ident = f'h5-ce-{subject}-{split}-{index}'
            sub = EVAL[subject]
            src = 'https://huggingface.co/datasets/ceval/ceval-exam/tree/'+HF+'/middle_school_'+subject
            emit(ident,sub,0,classify(sub,r['question']),r['question'],r['answer'],[r[k] for k in 'ABCD'],
                 src,'CC BY-NC-SA 4.0',f'C-Eval · 初中{sub} · {split} · id {r["id"]}',
                 '来源答案待复核，考年未标，知识点为关键词推断',r['explanation'] or '')
    if len(set(r['id'] for r in result)) != len(result):
        raise ValueError('id collision')
    dump(concepts, 'concepts.jsonl')
    dump(rejected, 'rejects.jsonl')
    dump(result,'items.jsonl')
    report = dict(sources={'taxonomy':PIN,'ceval':HF}, concepts=len(concepts),items=len(result),
                  subjects=Counter(r['subject'] for r in result), withExplanation=sum(bool(r['explanation']) for r in result),
                  licenses=Counter(r['license'] for r in result),excluded=Counter(r['reason'] for r in rejected),
                  transforms='只取初中，按原编号关联知识点、解析和出处。部分语文题补课名。评测题按词定位，去图、排重。未核实命题年份。仅非商业家庭使用。',
                  terms=['https://creativecommons.org/licenses/by-nc/4.0/','https://creativecommons.org/licenses/by-nc-sa/4.0/'],
                  hashes={f.name:hashlib.sha256(f.read_bytes()).hexdigest() for f in HERE.iterdir()
                          if f.suffix in ('.txt','.json','.jsonl') and f.name!='report.json'})
    dump([report],'report.json')
    print(json.dumps({k:v for k,v in report.items() if k not in ('hashes','transforms','terms')},ensure_ascii=False))


if __name__ == '__main__':
    build()
