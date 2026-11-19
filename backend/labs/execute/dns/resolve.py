from pathlib import Path
import subprocess
settings=dict(line.split() for line in Path('/work/resolv.conf').read_text().splitlines() if line.strip())
result=subprocess.run(['dig','@'+settings['nameserver'],'-p',settings['port'],'api.internal','+short','+time=1','+tries=1'],capture_output=True,text=True,timeout=3)
if result.returncode or result.stdout.strip() != '127.0.0.10':
    print('DNS lookup failed: '+result.stdout.strip());raise SystemExit(1)
print('api.internal -> 127.0.0.10')
