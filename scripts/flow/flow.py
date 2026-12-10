#!/usr/bin/env python3
"""状态机：claim / ready / verify / merge / close（GitHub 版，依赖 gh CLI）。"""
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from lib import repo, api

def labels(n, o, r): return [l["name"] for l in api("GET", f"repos/{o}/{r}/issues/{n}")["labels"]]

def set_status(n, o, r, target, hold=None):
    cur = labels(n, o, r)
    keep = [l for l in cur if not l.startswith("status/") and l not in ("hold","rework","needs-info")]
    new = keep + ["status/"+target]
    if hold: new.append("hold")
    api("PUT", f"repos/{o}/{r}/issues/{n}/labels", {"labels": new})
    print(f"#{n} -> status/{target}" + (" +hold" if hold else ""))

def main():
    if len(sys.argv) < 3: raise SystemExit(__doc__)
    cmd, n = sys.argv[1], int(sys.argv[2]); o, r = repo()
    hold = True if "--hold" in sys.argv else None
    if cmd == "claim":
        set_status(n,o,r,"doing")
        api("POST", f"repos/{o}/{r}/issues/{n}/comments", {"body": f"claim: {os.environ.get('USER','me')}"})
        print("claim comment written")
    elif cmd == "ready": set_status(n,o,r,"ready",hold)
    elif cmd == "verify": set_status(n,o,r,"verify")
    elif cmd == "merge": set_status(n,o,r,"merge",hold)

    elif cmd == "pr":
        import subprocess
        title = sys.argv[3] if len(sys.argv) > 3 else f"PR for #{n}"
        out = subprocess.run(["gh","pr","create","--repo",f"{o}/{r}","--base","master",
            "--title",title,"--body",f"Closes #{n}"],capture_output=True,text=True)
        print(out.stdout.strip() or out.stderr.strip())
    elif cmd == "close":
        set_status(n,o,r,"done"); api("PATCH", f"repos/{o}/{r}/issues/{n}", {"state":"closed"}); print("closed")
    else: raise SystemExit(__doc__)

if __name__ == "__main__": main()
