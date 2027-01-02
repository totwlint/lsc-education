"""Read one public reference locally. Never follow URLs or accept arbitrary file paths."""
import argparse
import hashlib
import json
import re
import sqlite3
from pathlib import Path

root = Path(__file__).resolve().parent
cache = root / "local" / "v3"


def rows(path):
    with path.open(encoding="utf-8") as f:
        for line in f:
            if line.strip():
                yield json.loads(line)


def lookup(key, loc=None):
    if not re.fullmatch(r"[A-Za-z0-9-]{1,64}", key):
        raise ValueError("只接受资料编号")
    if loc:
        if not re.fullmatch(r"[A-Z0-9]+", key) or not re.fullmatch(r"[Lp][1-9][0-9]{0,4}", loc):
            raise ValueError("请提供采集来源编号及页号或行号")
        meta = json.loads((cache / (key + ".json")).read_bytes())
        path = cache / (key + ".jsonl")
        if meta["id"] != key or hashlib.sha256(path.read_bytes()).hexdigest() != meta["textSHA256"]:
            raise ValueError("缓存校验失败")
        part = next((r for r in rows(path) if r["loc"] == loc), None)
        if part:
            return dict(id=key, loc=loc, url=meta["url"], scope="采集页或行，内容须人工复核", text=part["text"][:320])
        raise ValueError("无该页或行")
    for row in rows(root / "paper-notes-v3.jsonl"):
        ref = row["loc"].split()[0]
        if key not in (ref, row["id"]):
            continue
        db = sqlite3.connect((root / "local/school.sqlite").as_uri() + "?mode=ro", uri=True)
        try:
            data = db.execute("SELECT url, body FROM entry JOIN source USING(sid) WHERE id=?", (ref,)).fetchone()
        finally:
            db.close()
        # Guangzhou publishes the same 2024 post via two URLs.
        aliases = {"https://jyj.gz.gov.cn/gkmlpt/content/9/9738/mpost_9738644.html",
                   "https://jyj.gz.gov.cn/gk/zfxxgkml/ywgz/zsks/content/post_9738644.html"}
        if not data or not data[1] or (data[0] != row["url"] and {data[0], row["url"]} != aliases):
            raise ValueError("原段或同源关系待核")
        return dict(id=ref, url=data[0], scope="命题评析原段节选，不能代替题面", text=data[1][:480])
    for row in rows(cache / "verified-snippets.jsonl"):
        if row["id"] == key:
            return row
    raise ValueError("没有对应原文，不能用同一网页的其他摘录替代")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("id")
    parser.add_argument("--loc")
    args = parser.parse_args()
    try:
        print(json.dumps(lookup(args.id, args.loc), ensure_ascii=False))
    except (OSError, sqlite3.Error, ValueError, KeyError) as error:
        parser.error(str(error) if type(error) is ValueError else "本机未采集或缓存异常")
