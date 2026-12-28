"""Read-only integrity checks for lsc-education. SPDX-License-Identifier: GPL-3.0-only"""
import json
import re
import sys
from pathlib import Path
from zipfile import ZipFile

def check(root):
    def text(path):
        return (root / path).read_text(encoding="utf-8-sig").replace("\r\n", "\n")
    def require(ok, reason):
        if not ok:
            raise ValueError(reason)

    entry = "lsc-education"
    manager = entry + "-maintainer"
    cards = json.loads(text("examples.json"))
    names = [c["id"] for c in cards]
    require(names and len(set(names)) == len(names), "duplicated or empty examples")
    for name in names:
        require(re.fullmatch(r"lsc-education-[a-z0-9]+(?:-[a-z0-9]+)*", name)
                and name != manager, f"invalid ID: {name}")
    expected = {entry, manager, *names}
    require({p.parent.name for p in root.glob("*/SKILL.md")} == expected, "skill inventory mismatch")
    for name in sorted(expected):
        header = text(name + "/SKILL.md").split("---\n", 2)[1]
        require("name: " + name in header.splitlines(), f"header mismatch: {name}")
        require(re.search(r"\$" + name + r"(?![-a-z0-9])", text(name + "/agents/openai.yaml")),
                f"default prompt mismatch: {name}")

    docs = text(entry + "/SKILL.md")
    refs = {f"references/{name}.md" for name in names}
    require(set(re.findall(r"\((references/[^)]+)\)", docs)) == refs, "router links mismatch")
    require({p.name for p in (root / entry / "references").iterdir()} ==
            {name + ".md" for name in names}, "unexpected reference files")
    page = text("output/家长试用.html")
    data = json.loads(page.split('id="data" type="application/json">',1)[1].split("</script>",1)[0])
    require(data["cards"] == cards and data["prompt"] == text("output/李涉川家庭教育skill.txt"),
            "parent page is stale")
    for name in names:
        body = text(name + "/SKILL.md").split("---\n", 2)[2].strip()
        require(body == text(f"{entry}/references/{name}.md").strip()
                and body in data["prompt"], f"rule mismatch: {name}")
    files = {entry + "/" + f for f in refs | {"SKILL.md", "agents/openai.yaml", "LICENSE"}}
    with ZipFile(root / "output/lsc-education.zip") as z:
        require(len(z.namelist()) == len(files) and set(z.namelist()) == files and not z.testzip(),
                "unexpected package contents")
        for f in files:
            require(z.read(f).decode("utf8").replace("\r\n", "\n") ==
                    text("LICENSE" if f.endswith("/LICENSE") else f), f"stale file: {f}")
    print(f"PASS {len(expected)} skills, {len(names)} references, examples, offline page and installation ZIP")

if __name__ == "__main__":
    try:
        check(Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve())
    except Exception as exc:
        sys.exit(f"FAIL {exc}")
