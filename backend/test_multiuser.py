from concurrent.futures import ThreadPoolExecutor
from backend.test_app import api, create
from backend import accounts, app as runner


def cookies_for(client, username):
    response=client.post('/api/account/register',json={'username':username,'password':'test-password-123'})
    assert response.status_code==201
    return {'Cookie':f'{accounts.COOKIE}={client.cookies.get(accounts.COOKIE)}'}


def test_separate_containers_progress_and_logout(api):
    client,docker=api
    first=cookies_for(client,'first')
    a=client.post('/api/sessions',headers=first,json={'scenario':'execute'}).json()
    second=cookies_for(client,'second')
    b=client.post('/api/sessions',headers=second,json={'scenario':'execute'}).json()
    assert a['id']!=b['id'] and a['token']!=b['token']
    assert runner.sessions[a['id']].container != runner.sessions[b['id']].container
    assert len(runner.sessions)==2
    stolen={**first,'Authorization':'Bearer '+b['token']}
    for method,path in [('GET',''),('POST','/check'),('POST','/review'),('DELETE','')]:
        assert client.request(method,'/api/sessions/'+b['id']+path,headers=stolen).status_code==403
    docker.return_value=(0,'Backup complete')
    assert client.post('/api/sessions/'+a['id']+'/check',headers={**first,'Authorization':'Bearer '+a['token']}).json()['passed']
    assert 'execute' in client.get('/api/account',headers=first).json()['progress']
    assert client.get('/api/account',headers=second).json()['progress']=={}
    docker.return_value=(0,'')
    assert client.post('/api/account/logout',headers=first).status_code==200
    assert a['id'] not in runner.sessions and b['id'] in runner.sessions


def test_concurrent_requests_enforce_capacity_and_release(api,monkeypatch):
    client,docker=api
    monkeypatch.setattr(runner,'MAX_SESSIONS',2)
    users=[cookies_for(client,f'user{i}') for i in range(3)]
    def start(headers):return client.post('/api/sessions',headers=headers,json={'scenario':'nginx'})
    with ThreadPoolExecutor(max_workers=3) as pool: responses=list(pool.map(start,users))
    assert sorted(r.status_code for r in responses)==[201,201,503]
    assert len(runner.sessions)==2
    denied=next(i for i,r in enumerate(responses) if r.status_code==503)
    assert responses[denied].headers['Retry-After']=='15'
    accepted=next(i for i,r in enumerate(responses) if r.status_code==201)
    session=responses[accepted].json()
    assert client.delete('/api/sessions/'+session['id'],headers={**users[accepted],'Authorization':'Bearer '+session['token']}).status_code==200
    assert start(users[denied]).status_code==201


def test_concurrent_same_user_and_expired_slot(api,monkeypatch):
    client,_=api
    monkeypatch.setattr(runner,'MAX_SESSIONS',1)
    def start(_):return client.post('/api/sessions',json={'scenario':'execute'})
    with ThreadPoolExecutor(max_workers=2) as pool:responses=list(pool.map(start,range(2)))
    assert sorted(r.status_code for r in responses)==[201,409]
    old=next(iter(runner.sessions.values()));old.expires=0
    assert start(None).status_code==201
    assert old.id not in runner.sessions
