"""Build reproducible family and student downloads with an explicit allowlist."""
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

HERE = Path(__file__).resolve().parent
OUT = HERE.parent / 'output' / 'grade9-release' / 'grade9-v0.2.0'
STUDENT = ('01-初三全科学伴.txt', '03-一条消息启动.txt', '04-广州初三随身资料.txt')
PARENT = '02-家长带练与试用说明.txt'


def load(path):
    if not path.is_file() or path.resolve() != path.absolute():
        raise ValueError(path.name)
    txt = path.read_text(encoding='utf-8')
    if not txt.strip() or any(w in txt for w in ('\ufffd', '.family-local', 'C:\\Users', '开发对话', 'github_pat_')):
        raise ValueError('Unexpected contents in ' + path.name)
    return txt.rstrip().encode('utf-8') + b'\n'


def build():
    OUT.mkdir(exist_ok=True, parents=True)
    files = {'00-先读我.txt': load(HERE / '00-先读我.txt')}
    files.update({s: load(HERE / 'student' / s) for s in STUDENT})
    files['LICENSE'] = load(HERE.parent / 'LICENSE')
    for role in ('student', 'family'):
        if role == 'family':
            files[PARENT] = load(HERE / 'family' / PARENT)
        buf = BytesIO()
        with ZipFile(buf, 'w') as z:
            for name, body in sorted(files.items()):
                item = ZipInfo(name)
                item.compress_type = ZIP_DEFLATED
                item.external_attr = 0o100644 << 16
                z.writestr(item, body)
        with ZipFile(buf) as z:
            if z.testzip() or z.namelist() != sorted(files) or any(z.read(k) != v for k, v in files.items()):
                raise ValueError('ZIP verification failed')
        target = OUT / ('grade9-' + role + '.zip')
        target.write_bytes(buf.getvalue())
        print(target.name, sha256(buf.getvalue()).hexdigest(), sorted(files))


if __name__ == '__main__':
    build()
