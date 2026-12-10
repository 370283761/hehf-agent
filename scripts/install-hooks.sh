#!/usr/bin/env bash
# 装 pre-push 钩子：推之前跑 check.sh，失败不推。
set -euo pipefail
root="$(git rev-parse --show-toplevel)"; mkdir -p "$root/.git/hooks"
cat > "$root/.git/hooks/pre-push" <<'EOF'
#!/usr/bin/env bash
set -e
root="$(git rev-parse --show-toplevel)"
echo "[pre-push] 跑 scripts/check.sh"
"$root/scripts/check.sh"
EOF
chmod +x "$root/.git/hooks/pre-push"
echo "installed: $root/.git/hooks/pre-push"
