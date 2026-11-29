#!/bin/sh
set -eu
scenario=${UPTIME_SCENARIO:-execute}
mkdir -p /work/logs
case "$scenario" in
  execute) cp /opt/uptime/backup.sh /work/backup.sh; chmod 644 /work/backup.sh ;;
  ir-ssh|ir-web|ir-integrity)
    cp -R "/opt/uptime/forensics/$scenario/." /work/ ;;
  config|logs|nginx|upstream|process|dns|environment|healthcheck|loglevel)
    cp -R "/opt/uptime/$scenario/." /work/ ;;
  *) exit 1 ;;
esac
case "$scenario" in
  logs) python3 /work/import.py || true ;;
  nginx) nginx -t -p /work/ -c /work/nginx.conf > /work/logs/start.log 2>&1 || true ;;
  upstream)
    python3 /work/server.py --port 3000 > /work/logs/app.log 2>&1 &
    nginx -p /work/ -c /work/nginx.conf ;;
  process)
    python3 /work/server.py --old > /work/logs/old.log 2>&1 &
    echo $! > /work/old.pid ;;
  dns)
    dnsmasq --conf-file=/dev/null --no-daemon --port=1053 --listen-address=127.0.0.53 --bind-interfaces --no-resolv --no-hosts --address=/api.internal/127.0.0.10 --pid-file=/work/dns.pid --log-facility=/work/logs/dns.log > /work/logs/dns-start.log 2>&1 &
    ;;
  environment)
    redis-server --bind 127.0.0.2 --port 6379 --save '' --appendonly no --daemonize no > /work/logs/redis.log 2>&1 &
    python3 /work/app.py || true ;;
  healthcheck) python3 /work/server.py > /work/logs/server.log 2>&1 &
    ;;
  loglevel) python3 /work/worker.py || true ;;
esac
# Wait for supporting services; a broken lab configuration must not mask a boot failure.
case "$scenario" in
 upstream) port=3000; host=127.0.0.1 ;;
 process|healthcheck) port=8080; host=127.0.0.1 ;;
 environment) port=6379; host=127.0.0.2 ;;
 dns) port=1053; host=127.0.0.53 ;;
 *) port=0; host=127.0.0.1 ;;
esac
if [ "$port" != 0 ]; then
 python3 - "$host" "$port" <<'PY'
import socket,sys,time
for attempt in range(40):
    try:
        with socket.create_connection((sys.argv[1],int(sys.argv[2])),.1): pass
        break
    except OSError: time.sleep(.05)
else: raise SystemExit('Supporting service failed to start')
PY
fi
touch /work/.ready
exec sleep 1800
