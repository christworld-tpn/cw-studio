#!/bin/bash
# Sets up PeerTube (Docker) on the CW Studios video server. Run as: sudo bash setup-server.sh
# Passwords are made here at random and kept only in /root/cw-secrets.env (readable by root only).
set -eu
IP=$(curl -fsS https://api.ipify.org)
HOST="${CW_HOST:-$(echo $IP | tr . -).sslip.io}"
EMAIL="${CW_EMAIL:-thepriestnation.inc@gmail.com}"
D=/opt/peertube; S=/root/cw-secrets.env
echo "== host $HOST"
echo "== firewall (Oracle Ubuntu blocks web ports by default)"
for p in 80 443 1935; do iptables -C INPUT -p tcp --dport $p -j ACCEPT 2>/dev/null || iptables -I INPUT 6 -m state --state NEW -p tcp --dport $p -j ACCEPT; done
netfilter-persistent save >/dev/null 2>&1 || true
echo "== swap + packages"
[ -f /swapfile ] || { fallocate -l 4G /swapfile; chmod 600 /swapfile; mkswap /swapfile >/dev/null; swapon /swapfile; echo '/swapfile none swap sw 0 0' >> /etc/fstab; }
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq && apt-get install -y -qq ca-certificates curl jq ffmpeg >/dev/null
command -v docker >/dev/null || curl -fsSL https://get.docker.com | sh >/dev/null
command -v node >/dev/null || { curl -fsSL https://deb.nodesource.com/setup_20.x | bash - >/dev/null; apt-get install -y -qq nodejs >/dev/null; }
echo "== secrets"
if [ ! -f $S ]; then
  umask 077
  { echo "PG_PASS=$(openssl rand -hex 20)"; echo "PT_SECRET=$(openssl rand -hex 32)"; echo "PT_USER=root"; echo "PT_PASS=$(openssl rand -base64 18 | tr -d '/+=')"; echo "PT_URL=https://$HOST"; } > $S
fi
. $S
echo "== PeerTube files"
mkdir -p $D/docker-volume/nginx $D/docker-volume/certbot/conf && cd $D
B=https://raw.githubusercontent.com/Chocobozzz/PeerTube/master
curl -fsSL $B/support/docker/production/docker-compose.yml -o docker-compose.yml
curl -fsSL $B/support/docker/production/.env -o .env
curl -fsSL $B/support/nginx/peertube -o docker-volume/nginx/peertube
sed -i "s|<MY POSTGRES USERNAME>|peertube|; s|<MY POSTGRES PASSWORD>|$PG_PASS|; s|<MY DOMAIN>|$HOST|g; s|<MY PEERTUBE SECRET>|$PT_SECRET|; s|<MY EMAIL ADDRESS>|$EMAIL|" .env
grep -q PT_INITIAL_ROOT_PASSWORD .env || echo "PT_INITIAL_ROOT_PASSWORD=$PT_PASS" >> .env
chmod 600 .env
echo "== certificate (Let's Encrypt)"
if [ ! -d docker-volume/certbot/conf/live/$HOST ]; then
  docker run --rm -p 80:80 -v "$D/docker-volume/certbot/conf:/etc/letsencrypt" certbot/certbot certonly --standalone -d $HOST -m $EMAIL --agree-tos --non-interactive --no-eff-email
fi
echo "== start"
docker compose up -d
echo -n "waiting for PeerTube"; for i in $(seq 1 90); do curl -fsS https://$HOST/api/v1/config >/dev/null 2>&1 && break; echo -n .; sleep 5; done; echo
echo "== settings"
CL=$(curl -fsS https://$HOST/api/v1/oauth-clients/local)
TOK=$(curl -fsS https://$HOST/api/v1/users/token --data-urlencode client_id=$(echo $CL | jq -r .client_id) --data-urlencode client_secret=$(echo $CL | jq -r .client_secret) \
  --data-urlencode grant_type=password --data-urlencode username=root --data-urlencode "password=$PT_PASS" | jq -r .access_token)
CFG=$(curl -fsS -H "Authorization: Bearer $TOK" https://$HOST/api/v1/config/custom)
NEW=$(echo "$CFG" | jq '.instance.name="CW Studios" | .signup.enabled=false | .transcoding.enabled=true | .transcoding.hls.enabled=true
  | .transcoding.webVideos.enabled=false | .transcoding.originalFile.keep=true | .transcoding.resolutions."0p"=false
  | .transcoding.resolutions."240p"=false | .transcoding.resolutions."360p"=true | .transcoding.resolutions."480p"=true | .transcoding.resolutions."720p"=true
  | .transcoding.resolutions."1080p"=true | .transcoding.resolutions."1440p"=false | .transcoding.resolutions."2160p"=false | .transcoding.threads=3
  | .videoFile.update.enabled=true | .live.enabled=true | .live.allowReplay=true | .live.maxDuration=-1 | .live.transcoding.enabled=true
  | .live.transcoding.resolutions."720p"=true | .live.transcoding.resolutions."480p"=true | .live.transcoding.resolutions."360p"=true
  | .user.videoQuota=-1 | .user.videoQuotaDaily=-1 | .contactForm.enabled=false
  | .defaults.publish.privacy=1 | .import.videos.http.enabled=true' 2>/dev/null || echo "$CFG")
curl -fsS -X PUT -H "Authorization: Bearer $TOK" -H 'Content-Type: application/json' -d "$NEW" https://$HOST/api/v1/config/custom >/dev/null && echo "settings saved"
echo "== CW cutter"
mkdir -p /opt/cw && cd /opt/cw
curl -fsSL https://raw.githubusercontent.com/christworld-tpn/cw-studio/cw-server/server/oracle/cw-cutter.mjs -o cw-cutter.mjs
[ -f package.json ] || npm init -y >/dev/null; npm i -s firebase-admin >/dev/null 2>&1
cat > /etc/systemd/system/cw-cutter.service <<UNIT
[Unit]
Description=CW Studios cutter
After=network-online.target docker.service
ConditionPathExists=/opt/cw/firebase-admin.json
[Service]
EnvironmentFile=$S
Environment=GOOGLE_APPLICATION_CREDENTIALS=/opt/cw/firebase-admin.json
WorkingDirectory=/opt/cw
ExecStart=/usr/bin/node /opt/cw/cw-cutter.mjs
Restart=always
RestartSec=30
[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload; systemctl enable cw-cutter >/dev/null 2>&1 || true
echo
echo "ALL DONE. PeerTube: https://$HOST   (admin user: root, password saved in $S)"
