#!/usr/bin/env python3
"""每日扫票：只读，按状态分组打印。用法：python3 scripts/flow/sweep.py"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from lib import repo, api

def main():
    o, r = repo()
    issues = api("GET", f"repos/{o}/{r}/issues?state=open&per_page=100")
    triage, ready, doing, verify, merge, hold = [], [], [], [], [], []
    for i in issues:
        if "pull_request" in i: continue
        names = [l["name"] for l in i["labels"]]
        row = f"#{i['number']} {i['title']}"
        if "hold" in names: hold.append(row)
        if "status/triage" in names: triage.append(row)
        elif "status/ready" in names: ready.append(row)
        elif "status/doing" in names: doing.append(row)
        elif "status/verify" in names: verify.append(row)
        elif "status/merge" in names: merge.append(row)
    def dump(title, rows, hint=""):
        print(f"\n{title}（{len(rows)}）" + (f" — {hint}" if hint else ""))
        for x in rows: print("  " + x)
    dump("待分诊", triage, "补 type/severity、写验收、打 ready+hold")
    dump("待领取", ready, "负责人摘 hold 后由开发 claim")
    dump("开发中", doing)
    dump("待验收", verify, "交给另一个 Agent 独立验收")
    dump("待合并", merge, "跑 gate，须 owner 确认")
    dump("挂起 hold", hold, "负责人决定何时放行")

if __name__ == "__main__": main()
