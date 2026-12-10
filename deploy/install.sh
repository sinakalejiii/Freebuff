#!/usr/bin/env bash
# نصب سریع سینا فاکتور روی هاست لینوکسی با Docker
# اجرا: bash deploy/install.sh
set -euo pipefail

cd "$(dirname "$0")/.."

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker نصب نیست. روی Ubuntu/Debian:"
  echo "  curl -fsSL https://get.docker.com | sudo sh"
  echo "  sudo usermod -aG docker \$USER   # سپس یک‌بار خارج و وارد شوید"
  echo "یا بدون Docker: bash deploy/install-node.sh"
  exit 1
fi

if docker compose version >/dev/null 2>&1; then
  COMPOSE="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
  COMPOSE="docker-compose"
else
  echo "Docker Compose نصب نیست. روی Ubuntu/Debian:"
  echo "  sudo apt-get install -y docker-compose-plugin"
  echo "یا بدون Docker: bash deploy/install-node.sh"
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
  if ! grep -q '^SINA_SECRET=.\{20,\}' .env; then
    echo "هشدار: SINA_SECRET کوتاه یا خالی است. یک مقدار تصادفی طولانی بگذارید."
  fi
fi

ENV_PORT="$(grep -E '^PORT=' .env | tail -1 | cut -d= -f2 | tr -d '[:space:]' || true)"
PORT_NOW="${PORT:-${ENV_PORT:-4173}}"

echo "در حال ساخت و اجرای کانتینر…"
$COMPOSE up -d --build

echo "در حال انتظار برای بالا آمدن سرویس…"
ok=""
for _ in $(seq 1 40); do
  if curl -fsS "http://127.0.0.1:${PORT_NOW}/api/health" >/dev/null 2>&1; then ok="1"; break; fi
  sleep 2
done

echo ""
$COMPOSE ps || true

if [ -n "$ok" ]; then
  echo "سینا فاکتور اجرا شد: http://SERVER-IP:${PORT_NOW}"
else
  echo "هشدار: سرویس پاسخ نداد. لاگ را ببینید: $COMPOSE logs --tail=80"
fi

echo ""
if $COMPOSE exec -T sina-factor test -f /app/data/first-login.txt 2>/dev/null; then
  echo "اطلاعات ورود اولیه:"
  $COMPOSE exec -T sina-factor cat /app/data/first-login.txt
else
  echo "اگر نصب قبلی است، با همان نام کاربری و رمز خودتان وارد شوید."
fi

echo ""
echo "مدیریت سرویس: $COMPOSE logs -f | $COMPOSE restart"
