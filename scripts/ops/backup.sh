#!/usr/bin/env bash
# 全量 bundle 备份，保留最近 7 份。用法：scripts/ops/backup.sh [目标目录]
set -euo pipefail
root="$(git rev-parse --show-toplevel)"
dest="${1:-$root/../rd-backups}"
mkdir -p "$dest"
name="$(basename "$root")-$(date +%Y%m%d-%H%M).bundle"
git -C "$root" bundle create "$dest/$name" --all
echo "backup: $dest/$name ($(du -h "$dest/$name" | cut -f1))"
ls -1t "$dest"/*.bundle 2>/dev/null | tail -n +8 | xargs -r rm -f
echo "kept: $(ls -1 "$dest"/*.bundle | wc -l | tr -d ' ') 份"
