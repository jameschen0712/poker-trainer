#!/bin/sh
# 從 game 分支目前的提交產生加了版本碼的正式版，推上 main（GitHub Pages 會自動部署）
set -e
cd "$(dirname "$0")/.."
test -z "$(git status --porcelain)" || { echo "還有沒提交的修改"; exit 1; }
SRC=$(git rev-parse HEAD); D=$(mktemp -d); IDX=$(mktemp -u)
git archive "$SRC" | tar x -C "$D"; (cd "$D" && node tools/stamp.mjs && node tools/stamp.mjs --check)
export GIT_INDEX_FILE="$IDX"; GIT_WORK_TREE="$D" git add -A; TREE=$(git write-tree); unset GIT_INDEX_FILE
git fetch -q origin main; C=$(git commit-tree "$TREE" -p origin/main -p "$SRC" -m "上線：$1"); git push origin "$C:refs/heads/main"
rm -rf "$D" "$IDX"; echo "已推送 $C"
