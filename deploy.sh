#!/bin/sh
# 股镜 Pro — GitHub Pages 一键部署
# 用法:
#   sh deploy.sh            # 提交并推送(自动生成提交信息)
#   sh deploy.sh "改动说明"  # 提交并推送(自定义提交信息)
# 依赖环境变量 GITHUB_TOKEN (需 repo+workflow 权限)，token 不落盘。
set -e
cd "$(dirname "$0")"

REPO="Yanjun86824/stocklens-pro"
PAGES_URL="https://yanjun86824.github.io/stocklens-pro/"

# 1) 检查 token
if [ -z "$GITHUB_TOKEN" ]; then
  echo "❌ 未检测到 GITHUB_TOKEN 环境变量，无法推送。"
  echo "   请先在 nanoMuse 设置环境变量 GITHUB_TOKEN 后重试。"
  exit 1
fi

# 2) 本地 git 身份 (仅首次，仓库级，不落 token)
git config user.name  >/dev/null 2>&1 || git config user.name  "Yanjun86824"
git config user.email >/dev/null 2>&1 || git config user.email "Yanjun86824@users.noreply.github.com"

# 3) 确保远程存在 (URL 不含 token，认证走 credential helper)
if ! git remote get-url origin >/dev/null 2>&1; then
  git remote add origin "https://github.com/$REPO.git"
fi

# 4) 提交
git add -A
MSG="${1:-更新 $(date '+%Y-%m-%d %H:%M')}"
if git diff --cached --quiet; then
  echo "ℹ️  没有改动需要提交。"
else
  git commit -m "$MSG" >/dev/null
  echo "✅ 已提交: $MSG"
fi

# 5) 推送 (token 通过内联 credential helper 注入，不写入磁盘)
echo "⏳ 推送到 GitHub..."
git -c credential.helper='!f(){ echo "username=x-access-token"; echo "password=$GITHUB_TOKEN"; }; f' \
    push -u origin main 2>&1 | grep -v "password=" || true
echo "✅ 已推送 main"

# 6) 等待 Pages 重新构建
echo "⏳ 等待 GitHub Pages 重新构建..."
for i in 1 2 3 4 5 6 7 8 9 10; do
  sleep 6
  ST=$(curl -s -H "Authorization: token $GITHUB_TOKEN" \
            -H "Accept: application/vnd.github+json" \
            "https://api.github.com/repos/$REPO/pages/builds/latest" \
       | python3 -c "import sys,json;print(json.load(sys.stdin).get('status','?'))" 2>/dev/null || echo "?")
  echo "   [$i] $ST"
  [ "$ST" = "built" ] && break
done

echo ""
echo "🎉 部署完成 → $PAGES_URL"
