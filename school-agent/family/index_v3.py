"""Read-only, public Guangzhou study index. No chat, profile or third-party pages in output."""
from contextlib import closing
import json
from pathlib import Path
import re
import sqlite3

KINDS = ('课标', '教材', '章节', '课例', '评析', '一模', '实验')
UNKNOWN = '未标明'
# Subject-scoped terms, never substrings copied from a page into the export.
_VOCAB = {
    '语文': '文言文 论证 诗歌 说明文 议论文 现代文 阅读 写作 修辞 名著 作文 古诗词 叙事 记叙文 小说 散文 整本书阅读 朗读 口语交际 论据 观点 论点 主旨 人物形象 说明方法 语言表达 语境 经典 文学 意象 描写 文学作品',
    '数学': '相似三角形 全等三角形 勾股定理 二次函数 一元二次方程 反比例函数 三角函数 圆 概率 平行线 一元一次方程 一次函数 正比例函数 代数式 不等式 二次根式 绝对值 有理数 因式分解 抛物线 统计 统计图 中位数 频率 旋转 相似 全等 平面直角坐标系 轴对称 函数图象 数学建模 分类讨论 数形结合 几何证明 几何直观 平方根 等腰三角形 直角三角形 三视图 正方形 菱形 矩形 平行四边形 圆周角 切线 尺规作图 证明 黄金矩形 隧道 限高',
    '英语': '语篇 语篇填词 时态 听说 写作 动词 被动语态 名词 阅读 词汇 语境 语法 一般现在时 一般过去时 现在完成时 过去进行时 从句 非谓语 形容词 代词 介词 主谓一致 听力 口语 语音 意义 表达 交际 信息获取 完形填空 阅读理解 书面表达 读写综合 词义推断 模仿朗读 角色扮演 完成句子 粤剧 社区花园',
    '历史': '辛亥革命 工业革命 鸦片战争 史料 时间 历史解释 五四运动 文化 古代史 世界史 时空观念 史料实证 唯物史观 家国情怀 近代史 洋务运动 新民主主义 抗日战争 改革开放 经济全球化 丝绸之路 社会变迁 因果关系 近代化',
    '道德与法治': '宪法 民主 法治 责任 诚信 公民 权利 国家安全 规则 义务 民主参与 权利义务 社会责任 尊重 劳动 道德 法律 依法治国 依法行政 依法维权 自由 公平 正义 文化自信 未成年人保护 集体利益 国家利益 政治认同 生态文明 人格尊严',
    '物理': '欧姆定律 能量 电流 电阻 电压 浮力 压强 光 电功率 机械能 电路 电能 电功 力与运动 比热容 光的反射 光的折射 声音 波长 杠杆 滑轮组 机械效率 摩擦力 密度 速度 动能 凝固 热量 电磁感应 电磁波 光路 作图 电表 实验 测量 探究 放大法 家庭电路 空气开关 电吹风',
    '化学': '溶解度 化学式 质量守恒 氧气 二氧化碳 金属 催化剂 酸碱 原子 化学方程式 元素 分子 物质分类 质量分数 溶液 燃烧 化学变化 绿色化学 证据推理 实验探究 数据分析 资源利用 水资源 环境保护 粗盐 提纯 稀土',
    '地理': '比例尺 经纬度 经纬网 地图 地形 人口 气候 季风 区域 水资源 经纬线 地球运动 等高线 地势 地球仪 自转 公转 降水 气温 河流 地理位置 农业 交通 资源环境 自然环境 城市化',
    '生物学': '光合作用 呼吸作用 遗传 传染病 生态系统 食物链 细胞 变异 对照实验 生物多样性 循环系统 生态平衡 生物圈 基因 进化 染色体 免疫 植物细胞 动物细胞 生长发育',
    '信息科技': '算法 变量 程序 循环 数据 网络 传感器 人工智能 信息安全 编码 数字化 信息社会 计算思维 智能系统 程序设计 流程图 条件 分支 顺序结构 算法设计 数据处理 网络安全',
    '体育与健康': '足球 篮球 排球 乒乓球 游泳 跳远 跳绳 运动技能 体能 安全 田径 短跑 长跑 体操 羽毛球 武术 球类 运动能力 健康行为 体育品德 公平竞赛 运动规则 运动负荷',
    '艺术': '构图 美术 音乐 节奏 舞蹈 设计 戏剧 旋律 作品 色彩 造型 影视 戏曲 视觉形象 线条 明暗 审美感知 艺术表现 创意实践 文化理解 演唱 演奏',
    '科学': '能量 电流 电阻 电压 力与运动 电路 物质变化 光合作用 食物链 细胞 生态系统 传感器 实验 证据 变量',
    '日语': '语篇 语境 词汇 语法 写作 阅读 听说 口语 动词',
    '俄语': '语篇 语境 词汇 语法 写作 阅读 听说 口语 动词',
    '劳动': '构图 设计 劳动技能 劳动安全 工艺 职业体验 家务劳动 生产劳动',
    '综合': '义务教育 课程设置 课程实施 学业质量 核心素养 教学评价',
}
VOCAB = {k: tuple(dict.fromkeys(v.split())) for k, v in _VOCAB.items()}


def _tags(subject, text):
    # Only map authored names already in this subject's dictionary. Do not turn
    # “结构图” into a composition lesson even when both words occur on one page.
    return [t for t in VOCAB.get(subject, ())
            if (re.search(r'(?<!结)构图', text) if t == '构图' else t in text)]


# Short topic cues written for the specific question in the local review.
# Number groups in one paragraph must not inherit each other's topic labels.
# The 5 in GA24-L130 refers to an exercise in a textbook, not an exam question.
_CUES = {
    'GA23-L109': '2植物园 12劳动态度 17体育法 19教材情境',
    'GA23-L112': '21守法用法 23演讲写作',
    'GA23-L115': '21法治要求 22多角度分析 23活动材料',
    'GA23-L147': '38图文排序',
    'GA23-L50': '1古代计量 6滑轮组 12杠杆',
    'GA23-L52': '3太阳能照明 4光的波长 14测量工具 16发热材料',
    'GA23-L54': '2摩擦起电 5音叉 9凝固 10吸热放热 11光路作图 15实验情境',
    'GA23-L65': '3空气质量 4元素与健康 5家务化学',
    'GA23-L68': '1岭南文化 9燃料选择 15汽车储能 16金属冶炼 17盐湖资源',
    'GA23-L71': '2环保减废 19废液情境',
    'GA23-L75': '8跨学科实践 19跨学科实践',
    'GA23-L76': '14证据推理 17方法比较 18证据推理 19对比实验 20证据推理',
    'GA23-L77': '19对比探究', 'GA23-L78': '20炼铁原理',
    'GA23-L88': '7方位与距离', 'GA23-L91': '9直线与圆',
    'GA23-L94': '16动态几何 23尺规旋转 24二次函数/数形结合 25动态几何',
    'GA23-L97': '20因式分解 21概率与公平 24探究 25探究',
    'GA24-L102': '19实验装置', 'GA24-L105': '17物质转化',
    'GA24-L126': '7转化 8数形结合 15方程思想 16分类讨论/数形结合 23数学建模 25数形结合/转化',
    'GA24-L128': '5统计图 12电学情境 21统计概率 22航天情境 23函数建模',
    'GA24-L130': '9教材改编 24菱形/轴对称', 'GA24-L132': '25含参二次函数',
    'GA24-L140': '23榜样教育', 'GA24-L141': '21网络言行',
    'GA24-L173': '30任务匹配 32比较信息 36作者观点 38比较信息',
    'GA24-L69': '2声学 7浮力', 'GA24-L71': '1光纤 4吸盘 7避雷针 8家庭电路 15课标例题 16课标例题',
    'GA24-L74': '2表格信息 7图文信息 10图文信息 12多源信息 17电路/表格 18图象分析',
    'GA24-L76': '1光纤 3能源分类 6潜水艇 9地磅 12体育情境 16工程机械 17跨学科',
    'GA24-L78': '6潜水艇 9地磅 13杠杆建模 18弹簧参数',
    'GA24-L88': '1合成材料 4化学变化 17锂资源',
    'GA24-L91': '1文物材料 11铁器 16铜合金',
    'GA24-L94': '2营养物质 7生活化学 15氮循环', 'GA24-L99': '14实验分析',
    'GA25-L126': '1材料成分 15稀土 17古代工艺',
    'GA25-L127': '3膳食 6水资源', 'GA25-L128': '9绿色化学 12粗盐提纯',
    'GA25-L129': '14证据推理 15稀土元素 17证据推理 20证据推理',
    'GA25-L130': '19溶解度/表格 20燃烧模型',
    'GA25-L58': '20非遗情境 22机器人/数学建模 23黄金矩形/折叠 24隧道限高/数学建模',
    'GA25-L92': '23人物事迹', 'GH26-L18': '23职业与实践',
    'GM26-L6': '23旋转对称', 'GM26-L7': '3出口数据 6龙舟情境', 'GM26-L8': '25图形变化',
    'GP26-L10': '8握力器 16电动装置', 'GP26-L7': '4电吹风 12增氧装置 18干冰',
    'GP26-L8': '6家庭电路 9光路 13放大法 14餐盘情境',
    'GP26-L9': '15空气开关 17猜想论证', 'GS26-L31': '14作图',
    'GS26-L42': '2能源情境 10环境监测 13放大法', 'GHM-L7': '23劳动事迹',
}

# Sources give different contexts under these numbers. Preserve the attributed
# locations, but never present one as the verified question from the paper.
_CONFLICTS = {('2024', '物理'): {7}, ('2024', '化学'): {1, 17}}


def _review(row, text):
    cues = _CUES.get(row['id'], '')
    if cues:
        numbers = set(re.findall(r'\d+', text))
        mapped = {}
        for fragment in cues.split():
            number, tags = re.fullmatch(r'(\d+)(.+)', fragment).groups()
            if number not in numbers or number in mapped:
                raise ValueError('复核评析题号 '+row['id'])
            mapped[number] = tags.split('/')
        row['numbers'] = sorted(map(int, mapped))
        row['questionTags'] = mapped
        row['label'] = row['label'].split(' 第')[0] + ''.join(f' 第{n}题' for n in row['numbers'])
        row['body'] = ' '.join(f'第{n}题·{"/".join(mapped[str(n)])}' for n in row['numbers'])
    else:
        row['numbers'], row['questionTags'] = [], {}
        row['body'] = ' '.join(_tags(row['subject'], text)[:6]) or '仅段落定位'
    row['note'] += ' 标签是本地定位线索，不是原题或评分标准。'
    row['verifyNumbers'] = sorted(set(row['numbers']) & _CONFLICTS.get((row['period'],row['subject']), set()))
    if row['verifyNumbers']:
        row['note'] += ' 题号与情境有不同记述，需回查原卷：' + '、'.join(f'第{n}题' for n in row['verifyNumbers']) + '。'


def _find(pattern, raw):
    match = re.search(pattern, raw)
    return match.group(0) if match else UNKNOWN


def _school(text, *, level='', grade='', edition=''):
    compact = re.sub(r'[\s·•．\-、.]+', '', text)
    system = _find('五四学制|六三学制', compact)
    start = _find(r'[一三七]年级起点', compact)
    level = _find('小学|初中|高中', level or compact)
    grade = grade or _find(r'[1-9]-[1-9]年级|[一二三四五六七八九]年级', text.replace(start, ''))
    if grade == '高中':
        grade, level = UNKNOWN, '高中'
    if level == UNKNOWN:
        if grade in ('七年级', '八年级', '九年级') or (grade == '六年级' and system == '五四学制'):
            level = '初中'
        elif grade in ('一年级', '二年级', '三年级', '四年级', '五年级', '六年级'):
            level = '小学'
    return dict(stage=level, grade=grade, system=system,
                volume=_find(r'上册|下册|全一册|第[一二三四五六七八九十]+册', compact),
                edition=edition or UNKNOWN, start=start,
                revision=_find('新课标修订版|2022年版|新课标', compact))


def _metadata(row, meta):
    kind = row['kind']
    if kind == '教材':
        row.update(_school(meta['name']+' '+meta['tags'], grade=meta['grade'], edition=meta['edition']))
        row['publisher'] = meta['publisher'] or UNKNOWN
        row['body'] = ' '.join((meta['edition'], meta['publisher'], meta['tags'], meta['url']))
    elif kind == '课例':
        cols = list(meta['fields'])
        section = row['section'] = meta['section']
        if section in ('学科','特教'):
            # Restrict parsing to catalogue fields. Unit titles may refer to another grade.
            cols[2] = re.sub(r'[（(]主编[：:][^）)]*[）)]', '', cols[2])
            details = _school(' '.join(cols[:4]), level=cols[0 if section=='学科' else 1], edition=cols[2])
        else:
            stage_col = {'实验': 0, '阅读': 1, '人工智能': 2}[section]
            details = _school(cols[stage_col])
        row.update(details)
        row['body'] = ' '.join(cols[:-1])
    else:
        row.update(_school(meta['book'], edition=_find(r'人教版|统编版', meta['book'])))
        row['body'] = '、'.join(meta['items'])


def _local(root, relative):
    path = root / relative
    if path != path.resolve() or not path.is_file():
        raise ValueError('请核对公开索引路径 '+relative)
    return path


def _catalog(root, name, prefix=''):
    data = {}
    with _local(root, name+'.jsonl').open(encoding='utf-8') as source:
        for line in source:
            row = json.loads(line)
            key = prefix+row['id']
            if key in data:
                raise ValueError('目录编号重复 '+key)
            data[key] = row
    return data


def public_index(root: Path):
    """Return dict[str,list[dict]]. No generated private state or runtime dependency."""
    source_dir = Path(root).resolve() / 'school-agent/evidence'
    uri = _local(source_dir, 'local/school.sqlite').as_uri()+'?mode=ro'
    output = {k: [] for k in KINDS}
    metadata = {'教材': _catalog(source_dir, 'books', 'book-'),
                '课例': _catalog(source_dir, 'lessons'), '章节': _catalog(source_dir, 'chapters')}
    with closing(sqlite3.connect(uri, uri=True)) as db:
        db.row_factory = sqlite3.Row
        query = """SELECT id,kind,subject,period,sid,loc,label,body,note FROM entry
                   WHERE kind IN (?,?,?,?,?,?,?) ORDER BY id"""
        for entry in db.execute(query, KINDS):
            row = dict(entry)
            text = row.pop('body')
            kind = row['kind']
            if kind == '课标':
                tags = _tags(row['subject'], text)
                if not tags:
                    continue
                row['body'] = ' '.join(tags)
                row['page'] = int(row['id'].rsplit('-p',1)[1])
                row['note'] = '公开课标关键词按学科定位 PDF 物理页。识别有误差，不能仅据此推断考点。'
            elif kind in ('评析','一模'):
                _review(row, text)
            elif kind == '实验':
                row['body'] = '仅题套与页码定位'
            elif kind in metadata:
                meta = metadata[kind].pop(row['id'])
                if meta['subject'] != row['subject']:
                    raise ValueError('请同步学科元数据 '+row['id'])
                _metadata(row, meta)
            else:
                raise ValueError('未知类型 '+kind)
            output[kind].append(row)
        output['来源'] = [dict(r) for r in db.execute(
            "SELECT sid AS id,title,url,checked FROM source WHERE sid!='LOCAL' ORDER BY sid")]
    if any(metadata.values()):
        raise ValueError('请先同步课例、章节及教材索引')
    refs = {r['id'] for r in output['来源'] if r['url'].startswith(('https://','http://'))}
    if len(refs) != len(output['来源']) or any(r['sid'] not in refs for k in KINDS for r in output[k]):
        raise ValueError('来源未收录或缺少公开链接')
    # Improve browse order only. Missing system labels never establish a six-three match.
    for kind in ('教材','课例'):
        output[kind].sort(key=lambda r: (r['stage']!='初中', r['grade']!='九年级',
                                         r.get('section')=='特教',r['system']=='五四学制',r['id']))
    return output
