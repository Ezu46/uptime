#!/bin/bash
# Run as root on the dedicated Ubuntu VM after OS installation.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get install -y docker.io nginx python3-venv qemu-guest-agent ca-certificates
usermod -aG docker amael
install -d -o amael -g amael -m 750 /opt/uptime
chmod 755 /opt/uptime
install -d -o amael -g amael -m 700 /opt/uptime/.docker
tar -xzf /home/amael/uptime-release.tar.gz -C /opt/uptime
chown -R amael:amael /opt/uptime
if test -f /home/amael/uptime-server.env; then
    install -o amael -g amael -m 600 /home/amael/uptime-server.env /opt/uptime/backend/.env
fi
test -s /opt/uptime/backend/.env
runuser -u amael -- python3 -m venv /opt/uptime/backend/.venv
runuser -u amael -- /opt/uptime/backend/.venv/bin/pip install --no-cache-dir -r /opt/uptime/backend/requirements.lock.txt
# PostgreSQL must already be provisioned; migrate existing SQLite before installing this release.
runuser -u amael -- /opt/uptime/backend/.venv/bin/python - <<'PY'
import os
import sys
os.chdir('/opt/uptime')
sys.path.insert(0, '/opt/uptime')
from dotenv import load_dotenv
from backend import database
import psycopg
load_dotenv('/opt/uptime/backend/.env')
try:
    with psycopg.connect(database.url(), connect_timeout=5) as conn:
        conn.execute('SELECT 1')
except (psycopg.Error, RuntimeError):
    sys.exit('PostgreSQL is not ready. Follow /opt/uptime/deploy/postgresql.md before starting the API.')
PY
systemctl enable --now docker
docker build -t uptime-labs:alt-p11-v4 /opt/uptime/backend/labs/execute
cat >/etc/ssh/sshd_config.d/00-uptime-key-only.conf <<'EOF'
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitRootLogin no
EOF
sshd -t
systemctl reload ssh
cat >/etc/systemd/system/uptime-api.service <<'EOF'
[Unit]
Description=Uptime training API
After=network-online.target docker.service
Wants=network-online.target
Requires=docker.service
[Service]
User=amael
Group=amael
SupplementaryGroups=docker
WorkingDirectory=/opt/uptime
EnvironmentFile=/opt/uptime/backend/.env
Environment=DOCKER_CONFIG=/opt/uptime/.docker
ExecStart=/opt/uptime/backend/.venv/bin/uvicorn backend.app:app --host 127.0.0.1 --port 8000 --workers 1
Restart=on-failure
RestartSec=5
TimeoutStopSec=30
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectHome=true
[Install]
WantedBy=multi-user.target
EOF
cat >/etc/nginx/sites-available/uptime <<'EOF'
server {
    listen 80 default_server;
    server_name _;
    root /opt/uptime/frontend/dist;
    index index.html;
    server_tokens off;
    client_max_body_size 1m;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy same-origin always;
    location / { try_files $uri $uri/ /index.html; }
    location /api/ {
        proxy_pass http://127.0.0.1:8000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_read_timeout 1900s;
        proxy_buffering off;
    }
    location ~ /\. { deny all; }
}
EOF
rm -f /etc/nginx/sites-enabled/default
ln -sfn /etc/nginx/sites-available/uptime /etc/nginx/sites-enabled/uptime
nginx -t
systemctl daemon-reload
systemctl enable --now nginx uptime-api
systemctl reload nginx
touch /var/lib/uptime-bootstrap-complete
echo 'Uptime installation complete: http://10.19.84.168/'
