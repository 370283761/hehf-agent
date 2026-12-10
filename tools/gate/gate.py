#!/usr/bin/env python3
"""合并门：九判据里先实现五条硬判据。用法：python3 tools/gate/gate.py <pr号>"""
import base64, json, os, re, sys, urllib.request

HOST="git.gzjunbo.net"; O="hehf"; R="hehf-agent"
def auth():
    for line in open(os.path.expanduser("~/.git-credentials")):
        if HOST in line: return base64.b64encode(line.strip().split("://",1)[1].rsplit("@",1)[0].encode()).decode()
    raise SystemExit("no credential")
def req(m,p,b=None):
    r=urllib.request.Request(f"https://{HOST}/api/v1{p}",data=json.dumps(b).encode() if b is not None else None,
        headers={"Authorization":"Basic "+auth(),"Content-Type":"application/json"},method=m)
    with urllib.request.urlopen(r,timeout=30) as x: return json.loads(x.read() or b"{}")

def reject(code, why):
    print(f"REJECT {code}: {why}"); sys.exit(1)

def main():
    n=int(sys.argv[1])
    pr=req("GET",f"/repos/{O}/{R}/pulls/{n}")
    body=pr.get("body") or ""
    head=pr["head"]["sha"]; branch=pr["head"]["ref"]
    files=req("GET",f"/repos/{O}/{R}/pulls/{n}/files")
    m=re.search(r"Closes\s+#(\d+)", body, re.I)
    if not m: reject("NO_TICKET","PR 描述里没有 Closes #N")
    issue=req("GET",f"/repos/{O}/{R}/issues/{int(m.group(1))}")
    labels=[l["name"] for l in issue["labels"]]
    if "hold" in labels: reject("HOLD", f"#{issue['number']} 上还有 hold")
    if "wontfix" in labels: reject("NO_TICKET","票已 wontfix")
    if not files: reject("RISK_UNKNOWN","读不到改动清单")
    if not re.match(r"^(feature|fix|docs|chore)/", branch): reject("BRANCH_REJECT", f"分支前缀不合规: {branch}")
    comments=req("GET",f"/repos/{O}/{R}/issues/{int(m.group(1))}/comments")
    cleared=[c for c in comments if re.search(r"cleared-for:\s*([0-9a-f]{7,40})", c.get("body") or "", re.I)]
    if not cleared: reject("NO_CLEARED","动运行时需要 cleared + cleared-for sha（示例：cleared-for: <head sha>）")
    sha=re.search(r"cleared-for:\s*([0-9a-f]{7,40})", cleared[-1]["body"], re.I).group(1)
    if not head.startswith(sha[:7]): reject("STALE_CLEARED", f"cleared-for {sha[:7]} != head {head[:7]}")
    if pr.get("mergeable") is False: reject("OUTDATED","分支与 master 冲突或落后，先 rebase")
    print(f"PASS: PR #{n} 五条硬判据全过（hold/票面/改动/分支/cleared+head）")
if __name__=="__main__": main()
