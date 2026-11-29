"""Integration checks against disposable, isolated Docker containers; no production sessions."""
import json,subprocess,time,uuid,os
from pathlib import Path
from backend.scenario_checks import command,SPECS

ROOT=Path(__file__).resolve().parents[1]
scenarios=json.loads((ROOT/'deploy/scenario-solutions.json').read_text())
def docker(*args,timeout=15):
 return subprocess.run(['docker',*args],text=True,capture_output=True,timeout=timeout)
def checker(name,scenario):
 if scenario=='execute':
  import hashlib
  digest=hashlib.sha256((ROOT/'backend/labs/execute/backup.sh').read_bytes()).hexdigest()
  code=f"import hashlib,os,subprocess; p='/work/backup.sh'; assert not os.path.islink(p); assert hashlib.sha256(open(p,'rb').read()).hexdigest()=={digest!r}; assert os.access(p,os.X_OK); assert subprocess.check_output([p]).strip()==b'Backup complete'"
 else:code=command(scenario)
 r=docker('exec','--user','1000:1000',name,'python3','-I','-c',code)
 return r.returncode==0,r.stderr

def start(name,scenario):
 r=docker('run','-d','--name',name,'--network','none','--read-only','--cap-drop','ALL','--security-opt','no-new-privileges','--pids-limit','64','--memory','128m','--memory-swap','128m','--cpus','0.5','--tmpfs','/work:rw,exec,nosuid,size=16m,uid=1000,gid=1000,mode=0700','--tmpfs','/tmp:rw,nosuid,noexec,size=8m,uid=1000,gid=1000','-e','UPTIME_SCENARIO='+scenario,os.getenv('UPTIME_LAB_IMAGE','uptime-labs:alt-p11-v4'))
 assert r.returncode==0,r.stderr
 for _ in range(50):
  if docker('exec',name,'test','-f','/work/.ready').returncode==0:return
  time.sleep(.1)
 raise AssertionError(docker('logs',name).stdout+docker('logs',name).stderr)

for s in scenarios:
 sid=s['id'];name='uptime-check-'+uuid.uuid4().hex[:12]
 try:
  start(name,sid)
  assert not checker(name,sid)[0],sid+': unexpectedly passed initial state'
  result=docker('exec','--user','1000:1000','-w','/work',name,'sh','-c','\n'.join(s['solution']),timeout=20)
  error=''
  for _ in range(15):
   ok,error=checker(name,sid)
   if ok:break
   time.sleep(.15)
  assert ok,sid+': solution failed\n'+result.stdout+result.stderr+error
  # A forged terminal message cannot turn a broken state into a pass.
  if sid=='execute': target='backup.sh'
  elif sid in ('config','logs'):target=SPECS[sid]['script']
  else:target=SPECS[sid]['files'][0]
  docker('exec',name,'sh','-c',f"printf '\\n# tampered\\n' >> /work/{target}; echo SCENARIO_OK")
  assert not checker(name,sid)[0],sid+': modified original accepted'
  docker('rm','-f',name)
  start(name,sid)
  assert not checker(name,sid)[0],sid+': fresh state not reset'
  print(sid+': initial failure / documented solution / tamper rejection / reset OK',flush=True)
 finally:docker('rm','-f',name)
