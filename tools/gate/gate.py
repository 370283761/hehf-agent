#!/usr/bin/env python3
"""合并门：八条判据（GitHub）。用法：python3 tools/gate/gate.py <pr号>

判据：HOLD / NO_TICKET / RISK_UNKNOWN / BRANCH_REJECT / NO_CLEARED / STALE_CLEARED
      / CI_NOT_GREEN / NO_ANALYSIS / OUTDATED
"""
import os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "scripts", "flow"))
from lib import repo, api

def reject(code, why):
    print(f"REJECT {code}: {why}"); sys.exit(1)

def main():
    n = int(sys.argv[1]); o, r = repo()
    pr = api("GET", f"repos/{o}/{r}/pulls/{n}")
    body = pr.get("body") or ""; head = pr["head"]["sha"]; branch = pr["head"]["ref"]
    created = pr["created_at"]

    files = api("GET", f"repos/{o}/{r}/pulls/{n}/files")
    if not files: reject("RISK_UNKNOWN", "读不到改动清单")

    if not re.match(r"^(feature|fix|docs|chore)/", branch):
        reject("BRANCH_REJECT", f"分支前缀不合规: {branch}")

    m = re.search(r"Closes\s+#(\d+)", body, re.I)
    if not m: reject("NO_TICKET", "PR 描述里没有 Closes #N")
    num = int(m.group(1))
    issue = api("GET", f"repos/{o}/{r}/issues/{num}")
    labels = [l["name"] for l in issue["labels"]]
    if "hold" in labels: reject("HOLD", f"#{num} 上还有 hold")
    if "wontfix" in labels: reject("NO_TICKET", "票已 wontfix")

    comments = api("GET", f"repos/{o}/{r}/issues/{num}/comments")
    cleared = [c for c in comments if re.search(r"cleared-for:\s*([0-9a-f]{7,40})", c.get("body") or "", re.I)]
    if not cleared: reject("NO_CLEARED", "需要 cleared-for: <head sha> 评论")
    sha = re.search(r"cleared-for:\s*([0-9a-f]{7,40})", cleared[-1]["body"], re.I).group(1)
    if not head.startswith(sha[:7]): reject("STALE_CLEARED", f"cleared-for {sha[:7]} != head {head[:7]}")

    # 分析评论：必须早于 PR 创建
    has_analysis = any(len((c.get("body") or "")) >= 40 and c["created_at"] < created for c in comments)
    if not has_analysis: reject("NO_ANALYSIS", "票上没有早于 PR 创建的分析评论（≥40 字）")

    # CI：无检查显式跳过
    checks = api("GET", f"repos/{o}/{r}/commits/{head}/check-runs")
    if checks.get("total_count", 0) == 0:
        print("CI: 未配置检查，跳过")
    else:
        bad = [c for c in checks.get("check_runs", []) if c.get("conclusion") not in ("success", "neutral", "skipped", None)]
        if bad: reject("CI_NOT_GREEN", f"{len(bad)} 个检查未通过")

    # 基于最新 master
    master_sha = api("GET", f"repos/{o}/{r}/branches/master")["commit"]["sha"]
    if pr["base"]["sha"] != master_sha:
        reject("OUTDATED", f"PR base {pr['base']['sha'][:7]} != master {master_sha[:7]}")

    print(f"PASS: PR #{n} 八条判据全过")

if __name__ == "__main__": main()
