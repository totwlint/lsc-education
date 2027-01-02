"""Reviewed public CC sources. No accounts, mirror services or third-party loaders."""
import json
import hashlib
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

HERE = Path(__file__).resolve().parents[1] / 'local' / 'v5' / 'human'
PIN = 'b4d7ca5b2c9249df80b509b185d1bff483cde037'
HF = '617524a00b307ff6f9933702f724131fe12ca7ce'
GH = 'https://raw.githubusercontent.com/xiaoyang111222/cn-math-taxonomy/' + PIN + '/'
TAX = dict(chinese='语文', history='历史', geography='地理', morality='道德与法治',
           biology='生物学', ai_literacy='信息科技', science='科学')
EVAL = dict(history='历史', geography='地理', biology='生物学', politics='道德与法治',
            physics='物理', chemistry='化学', mathematics='数学')


def read(name):
    return json.loads((HERE / name).read_bytes())


def run(pair):
    name, url = pair
    dest = HERE / name
    if dest.is_symlink() or dest.parent.resolve() != HERE:
        raise ValueError(name)
    if dest.exists():
        return name, 'cached'
    proc = subprocess.run(['curl.exe', '-q', '-fsSL', '--proto', '=https',
                           '--retry', '1', '--max-time', '60', '--max-filesize',
                           '7000000', '--connect-timeout', '12', url], capture_output=True)
    if proc.returncode:
        return name, 'unavailable'
    if name.endswith('.json'):
        doc = json.loads(proc.stdout)
        if name.startswith('ceval-') and '-0.json' in name and not doc.get('rows'):
            raise ValueError(name)
    elif not proc.stdout.startswith(b'Attribution-NonCommercial'):
        raise ValueError(name)
    dest.write_bytes(proc.stdout)
    return name, 'downloaded'


def ceval_batches():
    card = read('ceval-info.json')
    if card['sha'] != HF or card['cardData']['license'] != 'cc-by-nc-sa-4.0':
        raise ValueError('C-Eval version/license changed')
    configs = {t['config_name']: t for t in card['cardData']['dataset_info']}
    for key in EVAL:
        config = 'middle_school_' + key
        for spec in configs[config]['splits']:
            split = spec['name']
            if split not in ('test', 'val', 'dev'):
                raise ValueError(split)
            for offset in range(0, spec['num_examples'], 100):
                url = ('https://datasets-server.huggingface.co/rows?dataset=ceval%2Fceval-exam'
                       f'&config={config}&split={split}&offset={offset}&length=100')
                yield (key, split, offset, spec['num_examples'],
                       f'ceval-{key}-{split}-{offset}.json', url)


def catalog():
    source = read('taxonomy-info.json')
    if source['sha'] != PIN:
        raise ValueError('taxonomy version changed')
    manifest = {r['path']: r for r in source['tree']}
    for key in ['topics'] + list(TAX):
        rel = 'data/topics.json' if key == 'topics' else f'data/questions/{key}.json'
        yield key + '.json', GH + rel, manifest[rel]


def taxonomy(name, entry):
    raw = (HERE / name).read_bytes()
    # Match the public data snapshot to the GitHub tree.
    blob = b'blob ' + str(len(raw)).encode() + b'\0' + raw
    if len(raw) != entry['size'] or hashlib.sha1(blob).hexdigest() != entry['sha']:
        raise ValueError(name + ': unexpected bytes')
    return json.loads(raw)


def main():
    HERE.mkdir(parents=True, exist_ok=True)
    if HERE.resolve() != HERE:
        raise ValueError('unexpected cache path')
    for pair in [
        ('taxonomy-info.json', f'https://api.github.com/repos/xiaoyang111222/cn-math-taxonomy/git/trees/{PIN}?recursive=1'),
        ('taxonomy-license.txt', GH + 'LICENSE'),
        ('ceval-info.json', 'https://huggingface.co/api/datasets/ceval/ceval-exam'),
        ('ceval-license.txt', 'https://raw.githubusercontent.com/hkust-nlp/ceval/main/LICENSE-DATA'),
    ]:
        if run(pair)[1] == 'unavailable':
            raise RuntimeError(pair[0])
    files = [(name, url) for name, url, _ in catalog()]
    files.extend((name, url) for _, _, _, _, name, url in ceval_batches())
    with ThreadPoolExecutor(max_workers=3) as pool:
        for result in pool.map(run, files):
            print(*result, flush=True)
    for name, _, entry in catalog():
        taxonomy(name, entry)


if __name__ == '__main__':
    main()
