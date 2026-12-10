#!/usr/bin/env python3
"""Issue 状态机最小实现：claim / ready / verify / merge / close。

用法：
  python3 scripts/flow/flow.py claim 12
  python3 scripts/flow/flow.py ready 12 --hold
  python3 scripts/flow/flow.py verify 12
  python3 scripts/flow/flow.py merge 12 --hold
  python3 scripts/flow/flow.py close 12
凭据：~/.git-credentials 里 git.gzjunbo.net 那一行；仓库：hehf/hehf-agent。
"""
import base64, json, os, sys, urllib.request, urllib.error

HOST = "git.gzjunbo.net"; O = "hehf"; R = "hehf-agent"
STATUS = ["status/triage","status/ready","status/doing","status/verify","status/merge","status/done"]
NEXT = {"triage":"ready","ready":"doing","doing":"verify","verify":"merge","merge":"done","done":None}

def auth():
    for line in open(os.path.expanduser("~/.git-credentials")):
        if HOST in line:
            return base64.b64encode(line.strip().split("://",1)[1].rsplit("@",1)[0].encode()).decode()
    raise SystemExit("no credential for " + HOST)

def req(method, path, body=None):
    r = urllib.request.Request(f"https://{HOST}/api/v1{path}",
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Authorization":"Basic "+auth(),"Content-Type":"application/json"}, method=method)
    with urllib.request.urlopen(r, timeout=30) as x:
        return json.loads(x.read() or b"{}")

def set_status(n, target, hold=None):
    cur = [l["name"] for l in req("GET", f"/repos/{O}/{R}/issues/{n}")["labels"]]
    keep = [l for l in cur if not (l.startswith("status/") or l in ("hold","rework","needs-info"))]
    labels = keep + ["status/"+target]
    if hold is True: labels.append("hold")
    if hold is False:
        req("DELETE", f"/repos/{O}/{R}/issues/{n}/labels/hold")
    req("PUT", f"/repos/{O}/{R}/issues/{n}/labels", {"labels": labels})
    print(f"#{n} -> status/{target}" + (" +hold" if hold else ""))

def main():
    if len(sys.argv) < 3: raise SystemExit(__doc__)
    cmd, n = sys.argv[1], int(sys.argv[2])
    hold = True if "--hold" in sys.argv else (False if "--unhold" in sys.argv else None)
    if cmd == "claim":
        set_status(n, "doing")
        req("POST", f"/repos/{O}/{R}/issues/{n}/comments", {"body": f"claim: {os.environ.get('USER','hehf')}"})
        print("claim comment written")
    elif cmd == "ready": set_status(n, "ready", hold)
    elif cmd == "verify": set_status(n, "verify")
    elif cmd == "merge": set_status(n, "merge", hold)
    elif cmd == "close":
        set_status(n, "done")
        req("PATCH", f"/repos/{O}/{R}/issues/{n}", {"state":"closed"})
        print("closed")
    else: raise SystemExit(__doc__)

if __name__ == "__main__": main()
