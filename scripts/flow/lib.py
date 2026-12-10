#!/usr/bin/env python3
"""flow/gate 共用：从 git remote 识别 owner/repo，用 gh api 调 GitHub。"""
import json, re, subprocess, sys

def repo():
    try:
        url = subprocess.run(["git","remote","get-url","origin"],capture_output=True,text=True,check=True).stdout.strip()
    except Exception:
        raise SystemExit("无法读取 git remote origin")
    m = re.search(r"github\.com[:/]([^/]+)/([^/]+?)(?:\.git)?$", url)
    if not m: raise SystemExit(f"origin 不是 GitHub 仓库: {url}")
    return m.group(1), m.group(2)

def api(method, path, body=None):
    cmd = ["gh","api","--method",method,path]
    if body is not None:
        cmd += ["--input","-"]
    p = subprocess.run(cmd, input=json.dumps(body) if body is not None else None,
                       capture_output=True, text=True)
    if p.returncode != 0:
        raise SystemExit(f"gh api 失败: {p.stderr.strip()[:300]}")
    return json.loads(p.stdout) if p.stdout.strip() else {}
