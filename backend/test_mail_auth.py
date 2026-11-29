import time
import pytest
from fastapi.testclient import TestClient
from backend import accounts, mail_auth, app as runner
from backend.test_app import api

@pytest.fixture
def mailbox(api,monkeypatch):
    monkeypatch.setenv('UPTIME_SMTP_HOST','smtp.test')
    monkeypatch.setenv('UPTIME_SMTP_FROM','noreply@example.com')
    monkeypatch.setenv('UPTIME_PUBLIC_ORIGIN','http://testserver')
    sent=[]
    monkeypatch.setattr(mail_auth,'send',lambda *args:sent.append(args))
    return api[0],sent

def test_verification_reset_and_single_use(mailbox):
    c,sent=mailbox
    assert c.post('/api/account/forgot-password',json={'email':'student@example.com'}).status_code==200
    assert not sent
    assert c.post('/api/account/email',json={'email':'student@example.com','current_password':'wrong'}).status_code==400
    assert c.post('/api/account/email',json={'email':'student@example.com','current_password':'test-password-123'}).status_code==200
    email,verify,purpose=sent[-1];assert purpose=='verify'
    assert c.get('/api/account/email').json()['email'] is None
    assert c.post('/api/account/reset-password',json={'token':verify,'password':'new-password','confirmation':'new-password'}).status_code==400
    assert c.post('/api/account/email/verify',json={'token':verify}).status_code==200
    assert c.post('/api/account/email/verify',json={'token':verify}).status_code==400
    assert c.get('/api/account/email').json()['email']==email
    user=c.get('/api/account').json()['user'];accounts.complete(user['id'],'execute')
    assert c.post('/api/account/forgot-password',json={'email':email}).status_code==200
    _,token,purpose=sent[-1];assert purpose=='reset'
    with accounts.db() as conn:
        assert conn.execute('SELECT token FROM email_links').fetchone()['token']!=token
    body={'token':token,'password':'new-password','confirmation':'different-password'}
    assert c.post('/api/account/reset-password',json=body).status_code==400
    body['confirmation']=body['password']
    assert c.post('/api/account/reset-password',json=body).status_code==200
    assert c.get('/api/account').status_code==401
    assert c.post('/api/account/reset-password',json=body).status_code==400
    assert c.post('/api/account/login',json={'username':'tester','password':'test-password-123'}).status_code==401
    assert c.post('/api/account/login',json={'username':'tester','password':'new-password'}).status_code==200
    assert 'execute' in c.get('/api/account').json()['progress']

def test_expired_link_and_mail_failure(mailbox,monkeypatch):
    c,sent=mailbox
    c.post('/api/account/email',json={'email':'student@example.com','current_password':'test-password-123'})
    with accounts.db() as conn:conn.execute('UPDATE email_links SET expires=%s',(time.time()-1,))
    assert c.post('/api/account/email/verify',json={'token':sent[-1][1]}).status_code==400
    def fail(*args):raise RuntimeError('smtp unavailable')
    monkeypatch.setattr(mail_auth,'send',fail)
    assert c.post('/api/account/email',json={'email':'student@example.com','current_password':'test-password-123'}).status_code==503
    with accounts.db() as conn:assert conn.execute('SELECT count(*) FROM email_links').fetchone()['count']==0

def test_email_not_reassigned_and_unavailable(mailbox,monkeypatch):
    c,sent=mailbox
    c.post('/api/account/email',json={'email':'student@example.com','current_password':'test-password-123'})
    c.post('/api/account/email/verify',json={'token':sent[-1][1]})
    c.post('/api/account/register',json={'username':'second','password':'second-password'})
    count=len(sent)
    assert c.post('/api/account/email',json={'email':'student@example.com','current_password':'second-password'}).status_code==200
    assert len(sent)==count
    assert c.get('/api/account/email').json()['email'] is None
    monkeypatch.delenv('UPTIME_SMTP_HOST')
    assert not c.get('/api/account/email').json()['available']
    assert c.post('/api/account/forgot-password',json={'email':'student@example.com'}).status_code==503
