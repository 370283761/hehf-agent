#!/usr/bin/env python3
"""合并门：十条判据（GitHub）。用法：python3 tools/gate/gate.py <pr号>

判据：HOLD / NO_TICKET / RISK_UNKNOWN / BRANCH_REJECT / SCOPE_UNDECLARED / NO_CLEARED
      / STALE_CLEARED / CI_NOT_GREEN / NO_ANALYSIS / OUTDATED
"""
import os, re, sys
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "scripts", "flow"))
from lib import repo, api

def reject(code, why):
    print(f"REJECT {code}: {why}"); sys.exit(1)

def normalize_decl(line):
    """归一：去列表符号、去反引号、去 ./ 前缀、trim。大小写敏感。"""
    s = line.strip()
    s = s.lstrip("-*+").strip()
    s = s.strip("`").strip()
    if s.startswith("./"):
        s = s[2:]
    return s

def parse_declared_files(body):
    """解析 '## 改动文件' / '### 改动文件' 一节，返回 (paths, error)。"""
    lines = body.splitlines()
    start = None
    for i, line in enumerate(lines):
        if re.match(r"^#{2,3}\s*改动文件\s*$", line.strip()):
            start = i + 1
            break
    if start is None:
        return None, "未找到『改动文件』节（需 ## 改动文件）"
    paths = []
    for line in lines[start:]:
        if re.match(r"^#{1,6}\s+", line.strip()):
            break
        p = normalize_decl(line)
        if p:
            paths.append(p)
    if not paths:
        return None, "『改动文件』节为空"
    return paths, None

def main():
    n = int(sys.argv[1]); o, r = repo()
    pr = api("GET", f"repos/{o}/{r}/pulls/{n}")
    body = pr.get("body") or ""; head = pr["head"]["sha"]; branch = pr["head"]["ref"]
    created = pr["created_at"]

    files = api("GET", f"repos/{o}/{r}/pulls/{n}/files?per_page=100")
    if not files: reject("RISK_UNKNOWN", "读不到改动清单")

    if not re.match(r"^(feature|fix|docs|chore)/", branch):
        reject("BRANCH_REJECT", f"分支前缀不合规: {branch}")

    # ── 第十条：PR 必须声明改动范围（早于 NO_CLEARED，负例测试不必先攒签字）──
    if len(files) >= 100:
        reject("SCOPE_LIMIT", "改动文件达到 100 条上限，files 接口可能被截断；拒绝按前 100 个比对")

    declared, derr = parse_declared_files(body)
    if derr:
        reject("SCOPE_UNDECLARED", derr)
    actual = [f["filename"] for f in files]
    missing = [p for p in actual if p not in set(declared)]
    if missing:
        reject("SCOPE_UNDECLARED", "以下文件未声明：\n" + "\n".join(f"  - {p}" for p in missing))
    extra = [p for p in declared if p not in set(actual)]
    if extra:
        print("WARN: 声明了但实际未改动（重命名/回滚常见）：" + ", ".join(extra))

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

    print(f"PASS: PR #{n} 十条判据全过")

if __name__ == "__main__": main()
