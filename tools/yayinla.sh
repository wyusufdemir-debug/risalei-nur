#!/usr/bin/env bash
# Nur Takip: derle, kaynağı main'e, derlenmiş siteyi gh-pages'e gönder.
# Kullanım (depo kökünde): bash tools/yayinla.sh "Ne değişti"
set -euo pipefail
cd "$(dirname "$0")/.."
MSG="${1:-Güncelleme}"
TRAILER=$'\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_012t3ixyos7Z4Bgk2mdjFvZB'
node build.mjs
git add -A
git diff --cached --quiet || git commit -q -m "${MSG}${TRAILER}"
git -c push.negotiate=true push origin HEAD:main
ORIGIN=$(git remote get-url origin); REV=$(git rev-parse --short HEAD)
AN=$(git log -1 --format=%an); AE=$(git log -1 --format=%ae)
TMP=$(mktemp -d); cp -r dist/. "$TMP"/; touch "$TMP/.nojekyll"
( cd "$TMP" && git init -q -b gh-pages && git add -A \
  && git -c user.name="$AN" -c user.email="$AE" commit -q -m "Yayın: $REV" \
  && git remote add origin "$ORIGIN" && git -c push.negotiate=true push -q -f origin gh-pages )
rm -rf "$TMP"
echo "Yayında: https://wyusufdemir-debug.github.io/risalei-nur/  (kaynak $REV)"
