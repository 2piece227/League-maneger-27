#!/bin/sh
# Cloudflare 배포용 정적 파일 묶음 (wrangler가 배포 전에 실행 · 결과는 dist/, 커밋하지 않음)
#   dist/        ← 소개 페이지 (site/)
#   dist/play/   ← 게임 (저장소 루트 그대로)
# 이렇게 주소와 같은 모양으로 놓으면 정적 파일은 워커를 거치지 않고 바로 나간다 (무료 플랜 하루 요청 한도에 안 세어짐)
set -e
rm -rf dist
mkdir -p dist/play
tar -cf - --exclude=./dist --exclude=./.git --exclude=./.github --exclude=./.claude --exclude=./.wrangler --exclude=./node_modules \
  --exclude=./tools --exclude=./next --exclude=./mockup --exclude=./supabase --exclude=./site --exclude='*.md' --exclude=./worker.js --exclude=./wrangler.jsonc \
  --exclude=./.assetsignore --exclude=./build.sh --exclude=./.gitignore . | tar -xf - -C dist/play
# 3.0.0부터 첫 화면은 새 구조 (next.html). 옛 index.html로 되돌리려면 이 줄만 지운다
cp dist/play/next.html dist/play/index.html
cp -R site/. dist/
echo "dist: $(find dist -type f | wc -l) files"
