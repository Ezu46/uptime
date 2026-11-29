"""Trusted checks sent by the host, not stored in the writable lab."""
import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).parent / 'labs' / 'execute'
FORENSICS = json.loads((Path(__file__).parent / 'forensics_specs.json').read_text())
SPECS = {
    'config': {'script': 'app.py', 'data': 'data.csv', 'config': 'app.conf',
               'key': 'DATA_FILE', 'value': '/work/data.csv', 'success': 'Loaded 120 records. OK',
               'goal': 'Исправить DATA_FILE в /work/app.conf на /work/data.csv. Сохранить код app.py и данные data.csv.'},
    'logs': {'script': 'import.py', 'data': 'input.csv', 'config': 'import.conf',
             'key': 'delimiter', 'value': 'semicolon', 'success': 'Imported 120 rows. 0 errors.',
             'goal': 'По журналу /work/logs/import.log определить разделитель CSV и установить delimiter=semicolon в /work/import.conf. Сохранить код import.py и данные input.csv.'},
}


def _config_command(scenario: str) -> str:
    spec = SPECS[scenario]
    hashes = {name: hashlib.sha256((ROOT / scenario / name).read_bytes()).hexdigest()
              for name in (spec['script'], spec['data'])}
    return f'''import hashlib, subprocess
from pathlib import Path
for name, expected in {hashes!r}.items():
    p = Path('/work') / name
    assert p.is_file() and not p.is_symlink(), 'Missing original file'
    assert hashlib.sha256(p.read_bytes()).hexdigest() == expected, 'Original file changed'
p = Path('/work/{spec['config']}')
assert p.is_file() and not p.is_symlink() and p.stat().st_size < 4096, 'Invalid config'
settings = dict(line.strip().split('=', 1) for line in p.read_text().splitlines() if line.strip() and not line.lstrip().startswith('#'))
assert settings.get({spec['key']!r}) == {spec['value']!r}, 'Incorrect configuration'
result = subprocess.run(['/usr/bin/python3', '-I', '/work/{spec['script']}'], capture_output=True, text=True, timeout=3)
assert result.returncode == 0 and result.stdout.strip() == {spec['success']!r}, 'Application failed'
print('SCENARIO_OK')
'''

# Real services run on loopback inside each isolated container.
SPECS.update({
 'nginx': {'files':['html/index.html'], 'goal':'Исправить litsen в nginx.conf и запустить настоящий Nginx на 8080.', 'success':'Nginx вернул исходную страницу Welcome to Uptime.', 'key':'listen','value':'8080'},
 'upstream': {'files':['server.py','nginx.conf'], 'goal':'Исправить upstream на порт 3000 и применить конфигурацию Nginx. Код приложения не менять.', 'success':'Прокси на 8080 вернул ответ приложения с порта 3000.', 'key':'proxy_pass','value':'http://127.0.0.1:3000'},
 'process': {'files':['server.py'], 'goal':'Завершить старый процесс на 8080 и запустить неизменённый server.py без --old.', 'success':'На 8080 работает новый экземпляр приложения.', 'key':'service','value':'app'},
 'dns': {'files':['resolve.py','network.txt'], 'goal':'Исправить nameserver в resolv.conf на 127.0.0.53. Проверить api.internal через учебный DNS на 1053.', 'success':'Настроенный DNS разрешил api.internal в 127.0.0.10.', 'key':'nameserver','value':'127.0.0.53'},
 'environment': {'files':['app.py'], 'goal':'Исправить DB_HOST в app.env на 127.0.0.2, сохранить DB_PORT=6379. Получить PONG от настоящего Redis.', 'success':'Приложение подключилось к Redis и получило PONG.', 'key':'DB_HOST','value':'127.0.0.2'},
 'healthcheck': {'files':['server.py','check_health.py'], 'goal':'Исправить HEALTH_PATH в health.conf на /health и проверить реально работающий HTTP-сервис.', 'success':'Мониторинг получил HTTP 200 и healthy с маршрута /health.', 'key':'HEALTH_PATH','value':'/health'},
 'loglevel': {'files':['worker.py'], 'goal':'Установить LOG_LEVEL=INFO в logging.conf. Восстановить сообщения INFO и ERROR; код выхода 1 ожидаем, очередь исправлять не нужно.', 'success':'В журнале видны запуск worker и причина сбоя очереди.', 'key':'LOG_LEVEL','value':'INFO'},
})


EXTRA_CHECKS = {
 'nginx': """
config=text('nginx.conf')
assert re.search(r'\\blisten\\s+8080\\s*;', config)
run(['/usr/sbin/nginx','-t','-p','/work/','-c','/work/nginx.conf'])
assert http(8080).strip() == 'Welcome to Uptime'
assert any('nginx: master process' in c for c in processes())
""",
 'upstream': """
assert re.search(r'proxy_pass\\s+http://127\\.0\\.0\\.1:3000\\s*;',text('proxy.conf'))
run(['/usr/sbin/nginx','-t','-p','/work/','-c','/work/nginx.conf'])
assert json.loads(http(3000)) == {'service':'app','status':'ok'}
assert json.loads(http(8080)) == {'service':'app','status':'ok'}
assert any('nginx: master process' in c for c in processes())
""",
 'process': """
assert json.loads(http(8080)) == {'service':'app','status':'ok'}
cmds=processes()
assert not any('server.py' in c and '--old' in c for c in cmds)
assert any('server.py' in c and '--old' not in c for c in cmds)
""",
 'dns': """
settings=dict(l.split() for l in text('resolv.conf').splitlines() if l.strip())
assert settings == {'nameserver':'127.0.0.53','port':'1053'}
assert run(['/usr/bin/python3','-I','/work/resolve.py']).strip() == 'api.internal -> 127.0.0.10'
""",
 'environment': """
assert settings('app.env') == {'DB_HOST':'127.0.0.2','DB_PORT':'6379'}
assert run(['/usr/bin/python3','-I','/work/app.py']).strip() == 'Connected to Redis: PONG. Application ready.'
""",
 'healthcheck': """
assert settings('health.conf').get('HEALTH_PATH') == '/health'
assert json.loads(http(8080,'/health')) == {'status':'healthy'}
assert run(['/usr/bin/python3','-I','/work/check_health.py']).strip() == 'HEALTHY: /health returned HTTP 200'
""",
 'loglevel': """
assert settings('logging.conf').get('LOG_LEVEL') == 'INFO'
p=Path('/work/logs/worker.log')
assert not p.is_symlink()
r=subprocess.run(['/usr/bin/python3','-I','/work/worker.py'],capture_output=True,text=True,timeout=3)
assert r.returncode == 1
log=text('logs/worker.log')
assert 'INFO Worker started' in log and 'ERROR Queue unavailable: queue.internal:6379' in log
""",
}


SPECS.update(FORENSICS)


def forensic_command(scenario: str) -> str:
    spec = FORENSICS[scenario]
    hashes = {name: hashlib.sha256((ROOT / 'forensics' / scenario / name).read_bytes()).hexdigest()
              for name in spec['files']}
    # Reference facts stay on the host. Evidence is checked byte-for-byte, not just by filename.
    return f'''import hashlib,json,stat
from pathlib import Path
def read(name, limit):
    p=Path('/work')/name
    assert not any(x.is_symlink() for x in [p, *p.parents]), 'Symlink rejected'
    assert stat.S_ISREG(p.stat().st_mode) and p.stat().st_size <= limit, 'Invalid file'
    return p.read_bytes()
for name,digest in {hashes!r}.items():
    assert hashlib.sha256(read(name,65536)).hexdigest()==digest, 'Evidence changed'
def unique(pairs):
    obj={{}}
    for k,v in pairs:
        assert k not in obj, 'Duplicate field'
        obj[k]=v
    return obj
report=json.loads(read('report.json',16384),object_pairs_hook=unique)
expected={spec['value']!r}
assert isinstance(report,dict) and set(report)==set(expected), 'Incomplete report'
for key,fact in expected.items():
    item=report[key]
    assert isinstance(item,dict) and set(item)==set(fact), 'Invalid finding'
    assert all(type(item[k]) is type(v) and item[k]==v for k,v in fact.items()), 'Incorrect finding or citation'
print('SCENARIO_OK')
'''


def command(scenario: str) -> str:
    if scenario in FORENSICS:
        return forensic_command(scenario)
    if scenario not in EXTRA_CHECKS:
        return _config_command(scenario)
    hashes={name:hashlib.sha256((ROOT/scenario/name).read_bytes()).hexdigest() for name in SPECS[scenario]['files']}
    return f'''import hashlib,subprocess,json,re,urllib.request,os
from pathlib import Path
def text(name):
    p=Path('/work')/name
    assert p.is_file() and not p.is_symlink() and p.stat().st_size < 65536
    return p.read_text()
for name,digest in {hashes!r}.items():
    assert hashlib.sha256(text(name).encode()).hexdigest() == digest, 'Original file changed'
def settings(name):
    return dict(l.strip().split('=',1) for l in text(name).splitlines() if l.strip() and not l.lstrip().startswith('#'))
def run(args):
    r=subprocess.run(args,capture_output=True,text=True,timeout=3)
    assert r.returncode == 0, r.stderr
    return r.stdout
def http(port,path='/'):
    with urllib.request.urlopen('http://127.0.0.1:'+str(port)+path,timeout=2) as r:
        assert r.status == 200
        return r.read(65536).decode()
def processes():
    result=[]
    for p in Path('/proc').glob('[0-9]*/cmdline'):
        if p.parent.name == str(os.getpid()): continue
        try: result.append(p.read_bytes().replace(b'\\0',b' ').decode(errors='replace'))
        except OSError: pass
    return result
''' + EXTRA_CHECKS[scenario] + "\nprint('SCENARIO_OK')\n"
