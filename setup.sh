#!/bin/bash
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
apt-get install -y curl git caddy

echo "=== 2/5 Ставлю Node.js ==="
if ! (curl -fsSL https://deb.nodesource.com/setup_26.x -o /tmp/nodesetup.sh && bash /tmp/nodesetup.sh); then
  curl -fsSL https://deb.nodesource.com/setup_24.x -o /tmp/nodesetup.sh
  bash /tmp/nodesetup.sh
fi
apt-get install -y nodejs
npm install -g pm2

echo "=== 3/5 Скачиваю сайт ==="
if [ -d /root/secret-santa/.git ]; then
  cd /root/secret-santa
  git pull
else
  git clone https://github.com/VoronRD/secret-santa.git /root/secret-santa
  cd /root/secret-santa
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
