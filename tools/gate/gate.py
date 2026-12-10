#!/usr/bin/env python3
"""合并门：五条硬判据（GitHub 版，依赖 gh CLI）。用法：python3 tools/gate/gate.py <pr号>"""
import os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "scripts", "flow"))
from lib import repo, api

def reject(code, why):
    print(f"REJECT {code}: {why}"); sys.exit(1)

def main():
    n = int(sys.argv[1]); o, r = repo()
    pr = api("GET", f"repos/{o}/{r}/pulls/{n}")
    body = pr.get("body") or ""; head = pr["head"]["sha"]; branch = pr["head"]["ref"]
    files = api("GET", f"repos/{o}/{r}/pulls/{n}/files")
    m = re.search(r"Closes\s+#(\d+)", body, re.I)
    if not m: reject("NO_TICKET","PR 描述里没有 Closes #N")
    issue = api("GET", f"repos/{o}/{r}/issues/{int(m.group(1))}")
    labels = [l["name"] for l in issue["labels"]]
    if "hold" in labels: reject("HOLD", f"#{issue['number']} 上还有 hold")
    if "wontfix" in labels: reject("NO_TICKET","票已 wontfix")
    if not files: reject("RISK_UNKNOWN","读不到改动清单")
    if not re.match(r"^(feature|fix|docs|chore)/", branch): reject("BRANCH_REJECT", f"分支前缀不合规: {branch}")
    comments = api("GET", f"repos/{o}/{r}/issues/{int(m.group(1))}/comments")
    cleared = [c for c in comments if re.search(r"cleared-for:\s*([0-9a-f]{7,40})", c.get("body") or "", re.I)]
    if not cleared: reject("NO_CLEARED","需要 cleared-for: <head sha> 评论")
    sha = re.search(r"cleared-for:\s*([0-9a-f]{7,40})", cleared[-1]["body"], re.I).group(1)
    if not head.startswith(sha[:7]): reject("STALE_CLEARED", f"cleared-for {sha[:7]} != head {head[:7]}")
    print(f"PASS: PR #{n} 五条硬判据全过")

if __name__ == "__main__": main()
