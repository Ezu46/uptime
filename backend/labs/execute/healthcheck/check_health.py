from pathlib import Path
import urllib.request,urllib.error
settings=dict(line.split('=',1) for line in Path('/work/health.conf').read_text().splitlines() if line.strip())
try:
    with urllib.request.urlopen('http://127.0.0.1:8080'+settings['HEALTH_PATH'],timeout=2) as r:
        assert r.status==200 and b'healthy' in r.read()
except (OSError,AssertionError) as exc:
    print('UNHEALTHY: '+str(exc));raise SystemExit(1)
print('HEALTHY: /health returned HTTP 200')
