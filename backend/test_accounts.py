from fastapi.testclient import TestClient
from backend import app as runner, accounts
from backend.test_app import api, create


def test_verified_progress_persists_and_is_private(api):
    client, docker = api
    session, headers = create(client)
    path=f"/api/sessions/{session['id']}/check"
    docker.return_value=(1,'')
    client.post(path,headers=headers)
    assert client.get('/api/account').json()['progress']=={}
    docker.return_value=(0,'Backup complete')
    assert client.post(path,headers=headers).json()['passed']
    first=client.get('/api/account').json()['progress']
    client.post(path,headers=headers)
    assert client.get('/api/account').json()['progress']==first
    assert 'execute' in first
    with TestClient(runner.app, headers={'X-Uptime-Request':'1'}) as other:
        assert other.get('/api/account').status_code==401
        assert other.post('/api/sessions',json={'scenario':'execute'}).status_code==401
        assert other.post('/api/account/register',json={'username':'second','password':'another-password'}).status_code==201
        assert other.get('/api/account').json()['progress']=={}
        # Lifespan doesn't mutate dictionary; ownership blocks even a leaked lab token.
        assert other.post(path,headers=headers).status_code==403
        with other.websocket_connect(f"/api/sessions/{session['id']}/terminal",headers={'Origin':'http://127.0.0.1:5173'}) as ws:
            ws.send_json({'token':session['token']})
            assert ws.receive_json()['type']=='error'
    with accounts.db() as c:
        assert c.execute('SELECT count(*) FROM progress').fetchone()['count']==1
        assert 'test-password' not in c.execute("SELECT password FROM users WHERE username='tester'").fetchone()['password']
    docker.return_value=(0,'')
    assert client.post('/api/account/logout').status_code==200
    assert client.get('/api/account').status_code==401
    assert client.post('/api/account/login',json={'username':'tester','password':'test-password-123'}).status_code==200
    assert client.get('/api/account').json()['progress']==first


def test_login_validation_cookie_csrf_and_rename(api):
    client,_=api
    r=client.post('/api/account/register',json={'username':'tester','password':'test-password-123'})
    assert r.status_code==409
    assert client.post('/api/account/login',json={'username':'tester','password':'wrong-password'}).status_code==401
    response=client.post('/api/account/login',json={'username':'tester','password':'test-password-123'})
    assert 'HttpOnly' in response.headers['set-cookie'] and 'SameSite=lax' in response.headers['set-cookie']
    assert client.patch('/api/account',json={'name':'Александр'}).json()['user']['name']=='Александр'
    assert client.patch('/api/account',json={'name':'   '}).status_code==400
    assert client.post('/api/account/logout',headers={'X-Uptime-Request':''}).status_code==403
    assert client.post('/api/account/logout',headers={'Origin':'https://evil.example'}).status_code==403
    assert client.post('/api/account/login',json={'username':'tester','password':'x'}).status_code==422


def test_password_change_revokes_other_logins_and_keeps_progress(api):
    client, _ = api
    old = 'test-password-123'
    new = 'new-test-password-456'
    user = client.get('/api/account').json()['user']
    accounts.complete(user['id'], 'execute')
    other = TestClient(runner.app, headers={'X-Uptime-Request':'1'})
    assert other.post('/api/account/login',json={'username':'tester','password':old}).status_code == 200
    body = {'current_password':old,'new_password':new,'confirmation':new}
    assert client.post('/api/account/password',json={**body,'current_password':'wrong'}).status_code == 400
    assert client.post('/api/account/password',json={**body,'confirmation':'different-password'}).status_code == 400
    assert client.post('/api/account/password',json={**body,'new_password':'short','confirmation':'short'}).status_code == 422
    assert client.post('/api/account/password',json={**body,'new_password':old,'confirmation':old}).status_code == 400
    assert client.post('/api/account/password',json=body,headers={'X-Uptime-Request':''}).status_code == 403
    assert other.get('/api/account').status_code == 200
    result = client.post('/api/account/password',json=body)
    assert result.status_code == 200
    assert 'execute' in result.json()['progress']
    assert client.get('/api/account').status_code == 200
    assert other.get('/api/account').status_code == 401
    assert other.post('/api/account/password',json=body).status_code == 401
    assert other.post('/api/account/login',json={'username':'tester','password':old}).status_code == 401
    assert other.post('/api/account/login',json={'username':'tester','password':new}).status_code == 200
    assert 'execute' in other.get('/api/account').json()['progress']
    other.close()


def test_password_change_rate_limit(api):
    client, _ = api
    body = {'current_password':'wrong','new_password':'new-password-123','confirmation':'new-password-123'}
    for _ in range(10):
        assert client.post('/api/account/password',json=body).status_code == 400
    assert client.post('/api/account/password',json=body).status_code == 429


def test_database_outage_is_reported_without_details(api, monkeypatch):
    from backend import database
    client, _ = api
    def unavailable(*args):
        raise database.DatabaseUnavailable('private database details')
    monkeypatch.setattr(database, 'ping', unavailable)
    assert client.get('/api/health').json()['ready'] is False
    monkeypatch.setattr(accounts, 'current', unavailable)
    for method, path in [('get', '/api/account'), ('post', '/api/sessions'), ('post', '/api/account/logout')]:
        response = getattr(client, method)(path)
        assert response.status_code == 503
        assert 'private' not in response.text
        assert response.headers['Cache-Control'] == 'no-store'
