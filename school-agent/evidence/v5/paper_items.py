"""Conservatively split independent MC items from locally verified Shenzhen solutions."""
from paper_collect import dest,dump,ok,sha256
from collections import Counter
import re,json,unicodedata
Q=re.compile(r'(?m)^\s*(?:#+\s*)?(\d{1,2})[．、.](?!\d)\s*')
OPT=re.compile(r'(?<![A-Za-z0-9])([A-D])[．、.](?!\d)\s*')
BREAK=re.compile(r'【(?:答案|详解|解析|解答|分析|点评|点睛|考点)】|\n\s*(?:答案|解析|分析|解答|考点|专题)[：:]')
ANS=re.compile(r'(?:【答案】|答案[：:]|故选(?:择)?[：:]?|故答案为[：:]?|正确选项是[：:]?)\s*([A-D])(?=\s|[。．.，；、]|$)')
BAD=re.compile(r'图|表格|下表|上表|材料[一二三]|根据材料|上述材料|根据上述|根据以上|这段材料|文中|这段话|阅读下面|加点|画线|划线|横线处|答题卡|试卷|考试时间|试题解析|下列各题|[<>|]|!\[|_img_|\ufffd|\x00|【|http|^\s*\d+\s*$',re.I)
NAMES={
'化学':'化学变化 化学性质 实验现象 材料 环境 金属 溶液 分子 原子 化合价 燃烧 水 质量守恒 化肥 气体 酸 氧化 营养 能源 元素 物质分类 混合物 能量',
'物理':'参照物 电阻 电流 摩擦力 杠杆 光的 光线 电路 热量 密度 速度 能量 导体 动能 内能 压强 力 浮力 惯性 反射 扩散 分子 物态变化 温度 声 机械能 电磁',
'数学':'有理数 科学记数法 方差 中位数 众数 概率 对称 反比例 统计 方程 绝对值 倒数 不等式 函数',
'道德与法治':'道德 青春 法律 权利 宪法 诚信 创新 文化 情绪 集体 责任 民主 规则 生命 友谊 国家安全',
'历史':'改革 朝代 时期 战争 近代 秦汉 革命 商业 制度 发展 经济 文化 思想 中国共产党 历史 古代',
'语文':'成语 字形 错别字 读音 病句 标点 词语 拼音',
'英语':'English'
}
def strip(s):return re.sub(r'\s+',' ',s).strip()
def parse(part,subject):
    sep=BREAK.search(part)
    if not sep:return
    stem=part[:sep.start()].strip();body=part[sep.start():].strip()
    body=re.split(r'\n(?:[一二三四五六七八九]、|#+ |<|\|)',body)[0]
    if BAD.search(stem) or re.search(r'!\[|_img_|[<>|]|http|\ufffd|\x00|见图|如图|如表|下图',body):return
    if re.search('不等式组的解集|纪年表|表中的|tommorrow|共享单车50%|根据下列材料|本大题共|如右|如下所示',stem):return
    if re.search(r'\d+\s*[、.．]\s*[A-D]|【答案】\s*[A-D]\s*[A-D]',body):return
    letters=set(ANS.findall(body))
    if len(letters)!=1:return
    choices=OPT.split(stem)
    if choices[1::2]!=list('ABCD'):return
    prompt=strip(choices[0])
    opts=[strip(x) for x in choices[2::2]]
    if not 8<=len(prompt)<=400 or len(set(opts))!=4:return
    if any(not 1<=len(x)<=160 or not re.search(r'[a-zA-Z\d\u4e00-\u9fff]',x) for x in opts):return
    if subject=='数学' and re.search(r'[a-zA-Z]\d|[=×÷+\-]{2}|[（(]\s*[）)]\s*[=+×]|[=×÷+\-]$',stem):return
    if subject=='历史' and re.search(r'宪法|公民权|公民的|民法|未成年人保护|义务教育法|中学生|全国人大常委|尊重他人',stem):return
    if subject=='英语' and ('____' not in prompt or not re.search('[a-z]{2}',prompt)):return
    ans=letters.pop()
    body=strip(body)
    if not 22<=len(body)<=1700:return
    topic=next((t for t in NAMES[subject].split() if t in stem+body),subject+'选择题')
    return prompt,opts,ans,body,topic
def build():
    rows=[]; seen=set()
    for line in dest('mdpapers.jsonl').read_text('utf8').splitlines():
        d=json.loads(line)
        if '空白卷' in d['origin']:continue
        raw=dest(d['path']).read_bytes()
        ok(sha256(raw).hexdigest()==d['sha256'])
        text=raw.decode('utf8').replace('**','')
        blocks=Q.split(text)
        for n,part in zip(blocks[1::2],blocks[2::2]):
            item=parse(part,d['subject'])
            if item is None:continue
            question,options,answer,explanation,topic=item
            key=sha256(re.sub(r'\s+','',unicodedata.normalize('NFKC',question+''.join(sorted(options)))).encode()).hexdigest()[:18]
            if key in seen:continue
            seen.add(key)
            rows.append(dict(id='p5-q-'+key,subject=d['subject'],grade=9,region='深圳',year=d['year'],number=n,
                             topic=topic,question=question,answer=answer,options=options,source=d['source'],
                             license='szkakalau/szzk-llm 仓库标 MIT，试题权利另计，仅限本机个人学习核对',
                             origin=d['origin']+' 第'+n+'题',check='带解析的第三方转写，自动核对选项与答案标记，仍须人工检查图文、公式与解法',
                             explanation=explanation))
    dump('items.jsonl',rows)
    print('MC',len(rows),Counter(x['subject'] for x in rows))
if __name__=='__main__':build()
