#!/bin/bash
# version 4
# Использование: bash s.sh ЛОГИН_АДМИНА ДОМЕН
set -e
ADMIN="$1"
DOMAIN="$2"
if [ -z "$ADMIN" ] || [ -z "$DOMAIN" ]; then
  echo "Использование: bash s.sh ЛОГИН_АДМИНА ДОМЕН"
  exit 1
fi

export DEBIAN_FRONTEND=noninteractive
echo 'Acquire::ForceIPv4 "true";' > /etc/apt/apt.conf.d/99force-ipv4

echo "=== 1/5 Ставлю программы ==="
apt-get update
apt-get install -y curl git caddy xz-utils libatomic1

echo "=== 2/5 Ставлю Node.js ==="
if ! command -v node >/dev/null 2>&1; then
  V=v26.13.1
  F=node-$V-linux-x64.tar.xz
  for URL in "https://nodejs.org/dist/$V/$F" "https://npmmirror.com/mirrors/node/$V/$F" "https://registry.npmmirror.com/-/binary/node/$V/$F"; do
    echo "Пробую: $URL"
    if curl -fL --connect-timeout 20 --max-time 900 "$URL" -o /tmp/node.tar.xz; then
      tar -xJf /tmp/node.tar.xz -C /usr/local --strip-components=1 && break
    fi
  done
fi
if ! command -v node >/dev/null 2>&1; then
  echo "НЕ УДАЛОСЬ поставить Node.js"
  exit 1
fi
node -v

if ! curl -fsS --connect-timeout 10 -o /dev/null https://registry.npmjs.org/express; then
  echo "npm недоступен напрямую, использую зеркало"
  npm config set registry https://registry.npmmirror.com
fi
if ! command -v pm2 >/dev/null 2>&1; then
  npm install -g pm2
fi

echo "=== 3/5 Скачиваю сайт ==="
mkdir -p /root/secret-santa/public
cd /root/secret-santa
BASES="https://raw.githubusercontent.com/VoronRD/secret-santa/main https://cdn.jsdelivr.net/gh/VoronRD/secret-santa@main"
fetch() {
  for i in 1 2; do
    for B in $BASES; do
      if curl -4 -fsSL --connect-timeout 15 --max-time 60 "$B/$1" -o "$1"; then
        return 0
      fi
    done
  done
  rm -f "$1"
  return 1
}
for f in server.js draw.js admin.js package.json package-lock.json; do
  fetch "$f" || echo "нет файла: $f"
done
for f in index.html login.html register.html profile.html wishes.html secret.html style.css deco.js reveal.js falling.js; do
  fetch "public/$f" || echo "нет файла: public/$f"
done
if [ ! -f server.js ] || [ ! -f package.json ]; then
  echo "НЕ УДАЛОСЬ скачать server.js или package.json"
  exit 1
fi
npm install

echo "=== 4/5 Запускаю сайт ==="
pm2 delete santa >/dev/null 2>&1 || true
ADMIN_LOGIN="$ADMIN" pm2 start server.js --name santa
pm2 save
pm2 startup systemd -u root --hp /root >/dev/null
pm2 save

echo "=== 5/5 Включаю HTTPS ==="
cat > /etc/caddy/Caddyfile <<EOF
$DOMAIN, www.$DOMAIN {
    reverse_proxy localhost:3000
}
EOF
if ufw status | grep -q "Status: active"; then
  ufw allow 22
  ufw allow 80
  ufw allow 443
fi
systemctl restart caddy
sleep 3
pm2 status
echo ""
echo "ГОТОВО! Открой: https://$DOMAIN"
