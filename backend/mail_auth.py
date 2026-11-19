"""Email verification and single-use password recovery links."""
import hashlib
import os
import secrets
import smtplib
import ssl
import time
from email.message import EmailMessage
from urllib.parse import quote
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
from backend import accounts

router = APIRouter(prefix='/api/account')

def setup():
    with accounts.db() as c:
        c.executescript('''
        CREATE TABLE IF NOT EXISTS emails(user_id TEXT PRIMARY KEY, address TEXT UNIQUE NOT NULL);
        CREATE TABLE IF NOT EXISTS email_links(token TEXT PRIMARY KEY, user_id TEXT NOT NULL, address TEXT NOT NULL, purpose TEXT NOT NULL, expires REAL NOT NULL);
        ''')

def ready():
    return all(os.getenv(k) for k in ('UPTIME_SMTP_HOST','UPTIME_SMTP_FROM','UPTIME_PUBLIC_ORIGIN'))

def address(value):
    value=value.strip().lower()
    import re
    if len(value)>254 or not re.fullmatch(r'[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+',value):
        raise HTTPException(400,'Введите корректный email.')
    return value

def throttle(key, limit):
    with accounts.db() as c:
        c.execute('DELETE FROM attempts WHERE started<?',(time.time()-900,))
        c.execute('INSERT INTO attempts VALUES (?,?,1) ON CONFLICT(ip) DO UPDATE SET count=count+1',(key,time.time()))
        count=c.execute('SELECT count FROM attempts WHERE ip=?',(key,)).fetchone()[0]
    if count>limit:
        raise HTTPException(429,'Слишком много запросов. Повторите через 15 минут.')

def send(address, token, purpose):
    link=os.environ['UPTIME_PUBLIC_ORIGIN'].rstrip('/')+'/#'+('verify-email' if purpose=='verify' else 'reset-password')+'?token='+quote(token)
    msg=EmailMessage()
    msg['From']=os.environ['UPTIME_SMTP_FROM'];msg['To']=address
    msg['Subject']='Аптайм — '+('подтверждение почты' if purpose=='verify' else 'восстановление пароля')
    msg.set_content(('Подтвердите почту' if purpose=='verify' else 'Задайте новый пароль')+f', открыв ссылку:\n{link}\n\nСсылка действует 30 минут и может быть использована один раз. Если вы не запрашивали это письмо, проигнорируйте его.')
    host=os.environ['UPTIME_SMTP_HOST'];port=int(os.getenv('UPTIME_SMTP_PORT','465'))
    implicit=os.getenv('UPTIME_SMTP_TLS','ssl')=='ssl'
    smtp=smtplib.SMTP_SSL(host,port,timeout=12,context=ssl.create_default_context()) if implicit else smtplib.SMTP(host,port,timeout=12)
    with smtp:
        if not implicit: smtp.starttls(context=ssl.create_default_context())
        if os.getenv('UPTIME_SMTP_USER'): smtp.login(os.environ['UPTIME_SMTP_USER'],os.environ['UPTIME_SMTP_PASSWORD'])
        smtp.send_message(msg)

def issue(user_id, email, purpose):
    token=secrets.token_urlsafe(32); hashed=accounts.digest(token)
    with accounts.db() as c:
        c.execute('DELETE FROM email_links WHERE expires<?',(time.time(),))
        c.execute('INSERT INTO email_links VALUES (?,?,?,?,?)',(hashed,user_id,email,purpose,time.time()+1800))
    try: send(email,token,purpose)
    except Exception:
        with accounts.db() as c: c.execute('DELETE FROM email_links WHERE token=?',(hashed,))
        raise HTTPException(503,'Не удалось отправить письмо. Попробуйте позже.')

def require_mail():
    if not ready(): raise HTTPException(503,'Отправка писем ещё не подключена.')
    setup()

class Email(BaseModel):
    email: str = Field(min_length=3,max_length=254)
class VerifyEmail(Email):
    current_password: str = Field(min_length=1,max_length=128)
class Token(BaseModel):
    token: str = Field(min_length=20,max_length=128)
class Reset(Token):
    password: str = Field(min_length=8,max_length=128)
    confirmation: str = Field(min_length=8,max_length=128)

@router.get('/email')
def status(request:Request):
    user=accounts.current(request.cookies.get(accounts.COOKIE));setup()
    with accounts.db() as c:
        row=c.execute('SELECT address FROM emails WHERE user_id=?',(user['id'],)).fetchone()
    return {'email':row[0] if row else None,'available':ready()}

@router.post('/email')
def request_verification(body:VerifyEmail,request:Request):
    user=accounts.current(request.cookies.get(accounts.COOKIE));require_mail()
    email=address(body.email)
    throttle('verify:'+user['id'],5)
    with accounts.db() as c:
        stored=c.execute('SELECT password FROM users WHERE id=?',(user['id'],)).fetchone()[0]
    salt,expected=stored.split(':')
    import hmac
    if not hmac.compare_digest(accounts.password_hash(body.current_password,salt),expected):
        raise HTTPException(400,'Текущий пароль указан неверно.')
    # Don't disclose whether an email is attached to another account.
    with accounts.db() as c:
        taken=c.execute('SELECT 1 FROM emails WHERE address=? AND user_id<>?',(email,user['id'])).fetchone()
    if not taken: issue(user['id'],email,'verify')
    return {'message':'Если адрес доступен, на него отправлено письмо. Перейдите по ссылке, чтобы подтвердить почту.'}

@router.post('/email/verify')
def verify(body:Token):
    setup()
    with accounts.db() as c:
        c.execute('BEGIN IMMEDIATE')
        row=c.execute('SELECT * FROM email_links WHERE token=? AND purpose="verify" AND expires>?',(accounts.digest(body.token),time.time())).fetchone()
        if not row: raise HTTPException(400,'Ссылка недействительна или устарела. Запросите новое письмо.')
        if c.execute('SELECT 1 FROM emails WHERE address=? AND user_id<>?',(row['address'],row['user_id'])).fetchone():
            raise HTTPException(400,'Этот адрес недоступен. Укажите другую почту в профиле.')
        c.execute('INSERT INTO emails VALUES (?,?) ON CONFLICT(user_id) DO UPDATE SET address=excluded.address',(row['user_id'],row['address']))
        c.execute('DELETE FROM email_links WHERE user_id=?',(row['user_id'],))
    return {'message':'Почта подтверждена. Теперь её можно использовать для восстановления пароля.'}

@router.post('/forgot-password')
def forgot(body:Email,request:Request):
    require_mail();email=address(body.email)
    throttle('forgot-ip:'+(request.client.host if request.client else 'unknown'),15)
    throttle('forgot-email:'+accounts.digest(email),5)
    with accounts.db() as c:
        row=c.execute('SELECT user_id FROM emails WHERE address=?',(email,)).fetchone()
    if row:
        try: issue(row[0],email,'reset')
        except HTTPException: pass # Same response for registered and unknown addresses.
    return {'message':'Если эта почта подтверждена в профиле, на неё отправлена ссылка для восстановления пароля.'}

@router.post('/reset-password')
def reset(body:Reset):
    setup()
    if body.password!=body.confirmation: raise HTTPException(400,'Пароли не совпадают.')
    with accounts.db() as c:
        c.execute('BEGIN IMMEDIATE')
        row=c.execute('SELECT * FROM email_links WHERE token=? AND purpose="reset" AND expires>?',(accounts.digest(body.token),time.time())).fetchone()
        if not row: raise HTTPException(400,'Ссылка недействительна или устарела. Запросите новое письмо.')
        salt=secrets.token_hex(16)
        c.execute('UPDATE users SET password=? WHERE id=?',(salt+':'+accounts.password_hash(body.password,salt),row['user_id']))
        c.execute('DELETE FROM logins WHERE user_id=?',(row['user_id'],))
        c.execute('DELETE FROM email_links WHERE user_id=?',(row['user_id'],))
    return {'message':'Пароль изменён. Войдите в профиль с новым паролем.'}
