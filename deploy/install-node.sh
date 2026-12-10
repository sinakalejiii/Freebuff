#!/usr/bin/env bash
# نصب سینا فاکتور بدون Docker (Node.js + PM2 یا اجرای مستقیم) روی VPS
# اجرا: bash deploy/install-node.sh
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v node >/dev/null 2>&1; then
  echo "Node.js نصب نیست."
  echo "  Ubuntu/Debian:"
  echo "    curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash -"
  echo "    sudo apt-get install -y nodejs"
  exit 1
fi

NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" -lt 24 ]; then
  echo "هشدار: Node.js نسخهٔ $NODE_MAJOR نصب است. نسخهٔ ۲۴ یا بالاتر لازم است (ماژول node:sqlite)."
  echo "  نصب نسخهٔ جدید: curl -fsSL https://deb.nodesource.com/setup_24.x | sudo -E bash - && sudo apt-get install -y nodejs"
  exit 1
fi

if [ ! -f .env ]; then
  cp .env.example .env
  SECRET="$(openssl rand -hex 48 2>/dev/null || node -e "console.log(require('crypto').randomBytes(48).toString('hex'))")"
  if grep -q '^SINA_SECRET=' .env; then
    sed -i "s|^SINA_SECRET=.*|SINA_SECRET=${SECRET}|" .env
  else
    printf '\nSINA_SECRET=%s\n' "$SECRET" >> .env
  fi
  echo "فایل .env ساخته شد و کلید امنیتی تصادفی ذخیره شد."
else
  echo "فایل .env از قبل وجود دارد؛ تغییر نکرد."
fi

if [ "${SINA_FAST_INSTALL:-}" = "1" ] && [ -d node_modules ]; then
  echo "SINA_FAST_INSTALL=1 — نصب وابستگی‌ها رد شد (node_modules موجود است)."
else
  echo "در حال نصب وابستگی‌ها…"
  if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi
fi

if [ "${SINA_FAST_INSTALL:-}" = "1" ] && [ -d public/assets ]; then
  echo "SINA_FAST_INSTALL=1 — ساخت فرانت رد شد (public موجود است)."
else
  echo "در حال ساخت فرانت…"
  npm run build
fi

mkdir -p .run
ENV_PORT="$(grep -E '^PORT=' .env | tail -1 | cut -d= -f2 | tr -d '[:space:]' || true)"
PORT_NOW="${PORT:-${ENV_PORT:-4173}}"
export PORT="$PORT_NOW"

started=""
if command -v pm2 >/dev/null 2>&1; then
  pm2 start deploy/ecosystem.config.cjs --update-env
  pm2 save
  started="pm2"
else
  echo "PM2 نصب نیست؛ تلاش برای نصب خودکار…"
  if npm i -g pm2 --no-audit --no-fund >/dev/null 2>&1 && command -v pm2 >/dev/null 2>&1; then
    pm2 start deploy/ecosystem.config.cjs --update-env
    pm2 save
    started="pm2"
  else
    echo "نصب خودکار PM2 ممکن نشد؛ برنامه با nohup اجرا می‌شود."
    if [ -f .run/sina.pid ] && kill -0 "$(cat .run/sina.pid)" 2>/dev/null; then
      kill "$(cat .run/sina.pid)" 2>/dev/null || true
      sleep 1
    fi
    nohup node server/index.js > .run/server.log 2>&1 &
    echo $! > .run/sina.pid
    started="nohup"
  fi
fi

echo "در حال انتظار برای بالا آمدن سرویس…"
ok=""
for _ in $(seq 1 30); do
  if curl -fsS "http://127.0.0.1:${PORT_NOW}/api/health" >/dev/null 2>&1; then ok="1"; break; fi
  sleep 1
done

echo ""
if [ -n "$ok" ]; then
  echo "سینا فاکتور اجرا شد: http://SERVER-IP:${PORT_NOW}"
else
  echo "هشدار: سرویس در ۳۰ ثانیه پاسخ نداد. لاگ را ببینید:"
  if [ "$started" = "pm2" ]; then echo "  pm2 logs sina-factor"; else echo "  tail -n 50 .run/server.log"; fi
fi

if [ -f data/first-login.txt ]; then
  echo ""
  echo "اطلاعات ورود اولیه:"
  cat data/first-login.txt
else
  echo ""
  echo "اگر نصب قبلی است، با همان نام کاربری و رمز خودتان وارد شوید."
fi

echo ""
if [ "$started" = "pm2" ]; then
  echo "مدیریت سرویس: pm2 status | pm2 logs sina-factor | pm2 restart sina-factor"
else
  echo "مدیریت سرویس: kill \$(cat .run/sina.pid) برای توقف، سپس دوباره همین اسکریپت را اجرا کنید."
fi
echo "برای HTTPS: فایل deploy/nginx.conf را در Nginx قرار دهید (README را ببینید)."
