#!/usr/bin/env python3
"""每日扫票：只读，按状态分组打印。用法：python3 scripts/flow/sweep.py [--json]"""
import json, os, sys
from datetime import datetime, timezone
sys.path.insert(0, os.path.dirname(__file__))
from lib import repo, api

# key, 中文标题, 文本模式的提示语
GROUPS = [
    ("triage", "待分诊", "补 type/severity、写验收、打 ready+hold"),
    ("ready", "待领取", "负责人摘 hold 后由开发 claim"),
    ("doing", "开发中", ""),
    ("verify", "待验收", "交给另一个 Agent 独立验收"),
    ("merge", "待合并", "跑 gate，须 owner 确认"),
    ("hold", "挂起 hold", "负责人决定何时放行"),
]

# 参数白名单：未识别参数一律拒绝，避免静默回退成文本被下游当 JSON 解析
KNOWN_FLAGS = ("--json",)

def parse_flags(argv):
    unknown = [a for a in argv if a not in KNOWN_FLAGS]
    if unknown:
        sys.stderr.write(
            "sweep.py: 未知参数 %s\n用法: python3 scripts/flow/sweep.py [--json]\n"
            % " ".join(unknown)
        )
        raise SystemExit(2)
    return "--json" in argv

def collect(issues):
    """按状态分桶。hold 是叠加标记：挂了 hold 的票同时出现在原状态桶和 hold 桶。"""
    buckets = {k: [] for k, _, _ in GROUPS}
    for i in issues:
        if "pull_request" in i: continue
        names = [l["name"] for l in i["labels"]]
        item = {"number": i["number"], "title": i["title"],
                "url": i["html_url"], "labels": names,
                "held": "hold" in names}
        if "hold" in names: buckets["hold"].append(item)
        if "status/triage" in names: buckets["triage"].append(item)
        elif "status/ready" in names: buckets["ready"].append(item)
        elif "status/doing" in names: buckets["doing"].append(item)
        elif "status/verify" in names: buckets["verify"].append(item)
        elif "status/merge" in names: buckets["merge"].append(item)
    return buckets

def main():
    as_json = parse_flags(sys.argv[1:])
    o, r = repo()
    issues = api("GET", f"repos/{o}/{r}/issues?state=open&per_page=100")
    buckets = collect(issues)

    if as_json:
        # --json 模式：stdout 只允许出现这一行 JSON
        payload = {
            "repo": f"{o}/{r}",
            "generated_at": datetime.now(timezone.utc).replace(microsecond=0)
                            .isoformat().replace("+00:00", "Z"),
            "groups": [
                {"key": k, "title": t, "items": buckets[k]}
                for k, t, _ in GROUPS
            ],
        }
        print(json.dumps(payload, ensure_ascii=False))
        return

    for k, t, hint in GROUPS:
        print(f"\n{t}（{len(buckets[k])}）" + (f" — {hint}" if hint else ""))
        for it in buckets[k]:
            print(f"  #{it['number']} {it['title']}")

if __name__ == "__main__": main()
