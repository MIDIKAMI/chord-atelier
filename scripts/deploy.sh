#!/bin/sh
# 빌드 결과(dist)를 gh-pages 브랜치로 올린다. GitHub Pages가 이 브랜치를 서비스한다.
set -e
cd "$(dirname "$0")/.."
npm test
npm run build
touch dist/.nojekyll
REMOTE=$(git remote get-url origin)
cd dist
rm -rf .git
git init -q -b gh-pages
git add -A
git -c user.name="$(git -C .. config user.name)" -c user.email="$(git -C .. config user.email)" commit -q -m "deploy $(date +%Y-%m-%dT%H:%M)"
git push -f -q "$REMOTE" gh-pages
rm -rf .git
echo "배포 완료"
