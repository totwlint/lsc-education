"""Build the offline parent page and source bundle using Python 3.9+.
SPDX-License-Identifier: GPL-3.0-only
"""
import json
import html
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent
OUT = ROOT / 'output'
PAGE = OUT / '家长试用.html'
ARCHIVE = OUT / '李涉川家庭教育skill-4个Skill-GPL3.zip'
NAMES = ['lsc-education-check-homework', 'lsc-education-review-exam', 'lsc-education-practice-variants', 'lsc-education-explore-curiosity']
ENTRY = 'lsc-education'
STANDALONE = OUT / 'lsc-education.zip'
PLAIN = OUT / '李涉川家庭教育skill.txt'


def read(file):
    return (ROOT / file).read_text(encoding='utf-8-sig')


def instructions(name):
    head, meta, body = read(name + '/SKILL.md').split('---\n', 2)
    if head or 'name: ' + name not in meta.splitlines() or not body.strip():
        raise ValueError('Invalid skill header or empty body in ' + name)
    return body.strip()


def entry_files(cards):
    """Use one source of truth for the installed router and the portable prompt."""
    router, marker, lookup = instructions(ENTRY).partition('## 按需读取执行规则')
    if not marker:
        raise ValueError('Missing local dispatch section')
    files = [ENTRY + '/SKILL.md', ENTRY + '/agents/openai.yaml']
    (ROOT / ENTRY / 'references').mkdir(exist_ok=True)
    for card in cards:
        relative = 'references/' + card['id'] + '.md'
        if f'({relative})' not in lookup:
            raise ValueError('Missing reference to ' + relative)
        dest = ENTRY + '/' + relative
        (ROOT / dest).write_bytes((card['body'] + '\n').encode('utf-8'))
        files.append(dest)
    with ZipFile(STANDALONE, 'w', compression=ZIP_DEFLATED) as archive:
        for file in files:
            archive.write(ROOT / file, file)
        archive.write(ROOT / 'LICENSE', ENTRY + '/LICENSE')
    with ZipFile(STANDALONE) as archive:
        if archive.testzip() or any(archive.read(f) != (ROOT / f).read_bytes() for f in files):
            raise ValueError('Incomplete standalone Skill')
    parts = [
        '请在本次对话中担任李涉川家庭教育skill。下面是使用规则，示例都不是真实作业。只处理我随附或随后发来的内容。',
        router.strip(),
        '下面是四种处理方式的详细规则。仅按需使用相关部分。优先遵守上文对阅读对象和澄清的要求。',
        *(c['body'] for c in cards),
        '以上是规则。现在请看我实际附上的图片或文字。如果尚无材料且没有待接续的问题，只问我想看哪道题或孩子问了什么，等我发来。不要列出菜单。'
    ]
    PLAIN.write_bytes('\n\n'.join(parts).encode('utf-8'))
    return files


def build():
    OUT.mkdir(exist_ok=True)
    cards = json.loads(read('examples.json'))
    if [card['id'] for card in cards] != NAMES:
        raise ValueError('Check the four skill IDs and order in examples.json')
    files = ['LICENSE', 'README.md', 'examples.json', 'parent-page.html.in', 'build.py',
             'lsc-education-maintainer/SKILL.md', 'lsc-education-maintainer/agents/openai.yaml',
             'lsc-education-maintainer/scripts/check.py',
             'output/模拟作业.png', 'output/模拟订正.png']
    for card in cards:
        name = card['id']
        skill = name + '/SKILL.md'
        card['body'] = instructions(name)
        files += [skill, name + '/agents/openai.yaml']
    files += entry_files(cards)
    files.append(PLAIN.relative_to(ROOT).as_posix())
    for card in cards:
        del card['body']
    payload = json.dumps({'cards': cards, 'prompt': read(PLAIN)}, ensure_ascii=False, indent=2).replace('<', r'\u003c')
    source = read('parent-page.html.in')
    if source.count('@@CARDS@@') != 1 or source.count('@@LICENSE@@') != 1:
        raise ValueError('Missing page template markers')
    page = source.replace('@@LICENSE@@', html.escape(read('LICENSE'))).replace('@@CARDS@@', payload)
    PAGE.write_bytes(page.encode('utf-8'))
    files.append(PAGE.relative_to(ROOT).as_posix())

    with ZipFile(ARCHIVE, 'w', compression=ZIP_DEFLATED) as archive:
        for file in files:
            archive.write(ROOT / file, file)
        for name in [ENTRY] + NAMES:
            archive.write(ROOT / 'LICENSE', name + '/LICENSE')
    with ZipFile(ARCHIVE) as archive:
        if archive.testzip() is not None or len(archive.namelist()) != len(files) + len(NAMES) + 1:
            raise ValueError('Archive integrity error')
        for file in files:
            if archive.read(file) != (ROOT / file).read_bytes():
                raise ValueError('File mismatch in ' + file)
    print(PAGE)
    print(STANDALONE)
    print(PLAIN)
    print(ARCHIVE)


if __name__ == '__main__':
    build()
