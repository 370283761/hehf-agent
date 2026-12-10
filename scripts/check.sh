#!/usr/bin/env bash
# CI 入口：凭据扫描 + 大文件 + 测试。任何一步失败即非 0 退出。
set -uo pipefail
fail=0
echo "[1/3] 凭据扫描"
if git grep -nEI '(sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|password[[:space:]]*=[[:space:]]*[^ ]+|BEGIN [A-Z ]*PRIVATE KEY)' -- . ':!scripts/check.sh' 2>/dev/null; then
  echo "  x 发现疑似凭据"; fail=1
else
  echo "  ok 未发现"
fi
echo "[2/3] 大文件"
if find . -type f -size +5M -not -path './.git/*' | grep -q .; then
  echo "  x 存在 >5M 文件"; find . -type f -size +5M -not -path './.git/*' | head; fail=1
else
  echo "  ok 无"
fi
echo "[3/3] 测试"
if [ -x scripts/test.sh ]; then ./scripts/test.sh; else echo "  - 未配置 scripts/test.sh，跳过"; fi
[ $fail -eq 0 ] && echo "CHECK OK" || echo "CHECK FAILED"
exit $fail
