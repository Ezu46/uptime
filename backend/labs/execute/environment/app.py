from pathlib import Path
import os,socket
settings=dict(line.split('=',1) for line in Path('/work/app.env').read_text().splitlines() if line.strip())
os.environ.update(settings)
try:
    with socket.create_connection((os.environ['DB_HOST'],int(os.environ['DB_PORT'])),timeout=2) as db:
        db.sendall(b'*1\r\n$4\r\nPING\r\n')
        assert db.recv(512)==b'+PONG\r\n', 'Unexpected Redis response'
except (OSError,AssertionError) as exc:
    message='ERROR Redis connection failed: '+os.environ['DB_HOST']+':'+os.environ['DB_PORT']
    Path('/work/logs/app.log').write_text(message+'\nINFO Redis listens on 127.0.0.2:6379\n')
    print(message);raise SystemExit(1)
print('Connected to Redis: PONG. Application ready.')
