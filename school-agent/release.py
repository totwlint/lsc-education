"""Verify student/family separation, then package explicit, separate whitelists."""
from io import BytesIO
from pathlib import Path
import zipfile
import hashlib
import json
import re
import subprocess
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parent.parent
OUTPUT = ROOT / "output"
SOURCE = OUTPUT / "初三全科"
TARGET = OUTPUT / "初三全科试用包-家长保管.zip"
STUDENT = OUTPUT / "自适应学习-学生试用包.zip"
NAMES = ("01-初三全科学伴.txt", "02-家长带练与试用说明.txt", "03-一条消息启动.txt", "04-广州初三随身资料.txt")
TRIAL = OUTPUT / "初三全科学伴-1.0.0"
SINGLE = "学生版-只传这份.txt"


def trial():
    contents = {}
    canonical = json.loads(subprocess.check_output(
        ["node", "--input-type=module", "-e",
         "import {standalone} from './school-agent/build.mjs'; console.log(JSON.stringify(standalone()))"],
        cwd=ROOT).decode("utf-8"))
    if [f["name"] for f in canonical] != [SINGLE, NAMES[2], NAMES[1]]:
        raise ValueError("文件清单不符")
    for item in canonical:
        name, body = item["name"], item["text"]
        path = TRIAL / name
        if path.resolve() != path.absolute() or path.read_bytes() != body.encode("utf-8"):
            raise ValueError("交付文件与源文件不符，先运行 node school-agent/build.mjs")
        if re.search(r"(?i)\.family-local|\.sqlite|Users[\\/]|\.mjs|<script|�|sk-[A-Za-z0-9]{12}", body):
            raise ValueError("交付文件出现不应公开的内容")
        contents[name] = body.encode("utf-8")
    student = contents[SINGLE].decode() + contents[NAMES[2]].decode()
    for file, fields in (("rounds.jsonl", ("key", "verify", "h1", "h2")),
                         ("transfer.jsonl", ("rubric",)),
                         ("evidence/exercises.jsonl", ("hint", "check", "criteria"))):
        for line in (ROOT / "school-agent" / file).read_text(encoding="utf-8").splitlines():
            row = json.loads(line)
            hidden = [row[k] for k in fields] + [i["example"] for i in row.get("items", [])]
            if any(v and v in student for v in hidden):
                raise ValueError("请检查学生和家长材料隔离 " + row["id"])
    license_text = (ROOT / "LICENSE").read_bytes()
    starter = "日常只传「学生版-只传这份.txt」，同时发一句“按附件陪我学，先看我这道题”。\n不能传文件时，改为粘贴 03 全文。先遮住姓名、学校、号码和二维码。\n新聊天可只说一个卡点，或粘贴自己愿意保留的一行进度，不会自动读到上次的题。\n选用当地支持、年龄和账号条件允许的工具，未成年人请先和监护人确认。\n"
    common = {"00-开始.txt": starter.encode(), SINGLE: contents[SINGLE],
              NAMES[2]: contents[NAMES[2]], "LICENSE": license_text}
    import sys
    subprocess.run([sys.executable, "-B", "-X", "utf8", str(ROOT / "school-agent/listening/verify.py")], check=True)
    audio_dir = TRIAL / "英语听力"
    audio = {"学生听力/" + name: (audio_dir / name).read_bytes() for name in
             ("00-英语听力学生练习.txt", "01.wav", "02.wav", "03.wav", "04.wav")}
    script = "英语听力-家长朗读与核对.txt"
    common.update(audio)
    common["00-开始.txt"] += "听力可在解压后的学生听力文件夹里使用，先看题纸再播放同编号录音。\n".encode()
    write_checked(TRIAL / "学生试用包-1.0.0.zip", common)
    write_checked(TRIAL / "家庭试用包-1.0.0.zip", {**common, NAMES[1]: contents[NAMES[1]],
                  "家长核对/" + script: (audio_dir / script).read_bytes()})


def local_toolkit():
    # Guardian-only code bundle. Keep runtime files, previous databases and sample answers out of student archives.
    names = (
        "profile/host.mjs", "profile/store.mjs", "profile/model.mjs", "profile/study.mjs", "profile/demo.mjs",
        "profile/README.md", "adaptive.mjs", "plan.mjs", "practice.mjs", "session.mjs", "memory.mjs",
        "transfer.mjs", "transfer.jsonl", "rounds.jsonl", "evidence/exercises.jsonl", "bank/common.mjs",
        "bank/language.mjs", "bank/math.mjs", "bank/scenarios.mjs", "bank/subjects.mjs",
    )
    files = {"LICENSE": (ROOT/"LICENSE").read_bytes()}
    for name in names:
        path = ROOT/"school-agent"/name
        if not path.is_file() or path.resolve() != path.absolute():
            raise ValueError(name)
        files["school-agent/"+name] = path.read_bytes()
    files["00-家长先读.md"] = files["school-agent/profile/README.md"]
    target = TRIAL / "本机档案工具-1.0.0.zip"
    write_checked(target, files)
    with TemporaryDirectory(dir=OUTPUT) as folder:
        with zipfile.ZipFile(target) as z:
            if set(z.namelist()) != set(files):
                raise ValueError("本机文件清单不符")
            z.extractall(folder)
        def node(*args, text=""):
            return subprocess.check_output(["node", *args], cwd=folder, input=text.encode(), timeout=45).decode("utf-8")
        demo = json.loads(node("school-agent/profile/demo.mjs"))
        assert demo["独立完成"] == 2 and demo["其中隔日独立"] == 1
        topics = json.loads(node("school-agent/profile/host.mjs", "catalog"))
        assert len(topics) >= 60
        assert "今天到这里" in node("school-agent/session.mjs", "--demo", text="结束\\n")
        node("--input-type=module", "-e", "import './school-agent/profile/study.mjs'")
        print("本机工具独立解压测试通过", len(topics), "个目标索引")


def package():
    trial()
    local_toolkit()
    raw = {}
    for name in NAMES:
        path = SOURCE / name
        if path.resolve() != path.absolute() or not path.is_file():
            raise ValueError("缺少本地生成文件，请先运行 node school-agent/build.mjs")
        raw[name] = path.read_bytes()
        content = raw[name].decode("utf-8")
        if "初三" not in content or not 200 < len(content) < 9000:
            raise ValueError("输入文件不符合预期")
    write_checked(TARGET, raw)
    write_checked(STUDENT, {n: raw[n] for n in (NAMES[0], NAMES[2], NAMES[3])})


def write_checked(target, raw):
    data = BytesIO()
    with zipfile.ZipFile(data, "w") as archive:
        for name, value in raw.items():
            entry = zipfile.ZipInfo(name)
            entry.compress_type = zipfile.ZIP_DEFLATED
            entry.external_attr = 0o100644 << 16
            archive.writestr(entry, value)
    with zipfile.ZipFile(data) as archive:
        if (archive.testzip() or archive.namelist() != list(raw)
                or any(archive.read(n) != v for n, v in raw.items())):
            raise ValueError("校验失败")
    if target.resolve() != target.absolute():
        raise ValueError("输出位置不正确")
    target.write_bytes(data.getvalue())
    print(target.name, hashlib.sha256(data.getvalue()).hexdigest(), list(raw))


if __name__ == "__main__":
    package()
