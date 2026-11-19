"""Persistent accounts and verified progress. Only password hashes and token hashes are stored."""
from contextlib import contextmanager
import hashlib
import hmac
import os
import re
import secrets
import sqlite3
import time
from pathlib import Path
from datetime import datetime, timezone
from fastapi import APIRouter, HTTPException, Request, Response
from pydantic import BaseModel, Field

router = APIRouter(prefix='/api/account')
COOKIE = 'uptime_account'
TTL = 30 * 86400

@contextmanager
def db():
    path = Path(os.getenv('UPTIME_DATABASE_PATH', str(Path(__file__).parent.parent / 'data/uptime.sqlite3')))
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, timeout=10)
    conn.row_factory = sqlite3.Row
    conn.executescript('''
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, name TEXT NOT NULL, password TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS logins(token TEXT PRIMARY KEY, user_id TEXT NOT NULL, expires REAL NOT NULL);
    CREATE TABLE IF NOT EXISTS progress(user_id TEXT NOT NULL, scenario TEXT NOT NULL, date TEXT NOT NULL, PRIMARY KEY(user_id,scenario));
    CREATE TABLE IF NOT EXISTS attempts(ip TEXT PRIMARY KEY, started REAL NOT NULL, count INTEGER NOT NULL);
    ''')
    try:
        with conn:
            yield conn
    finally:
        conn.close()

def digest(value):
    return hashlib.sha256(value.encode()).hexdigest()

def password_hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1).hex()

def current(token):
    with db() as c:
        row = c.execute('SELECT u.id,u.username,u.name FROM users u JOIN logins l ON u.id=l.user_id WHERE l.token=? AND l.expires>?', (digest(token or ''),time.time())).fetchone()
    if not row:
        raise HTTPException(401, 'Войдите в профиль, чтобы продолжить.')
    return dict(row)

def complete(user_id, scenario):
    with db() as c:
        c.execute('INSERT OR IGNORE INTO progress VALUES (?,?,?)', (user_id,scenario,datetime.now(timezone.utc).isoformat()))

def snapshot(user):
    with db() as c:
        rows = c.execute('SELECT scenario,date FROM progress WHERE user_id=?', (user['id'],)).fetchall()
    return {'user':user,'progress':{r['scenario']:{'date':r['date']} for r in rows}}

class Credentials(BaseModel):
    username: str = Field(min_length=3,max_length=32)
    password: str = Field(min_length=8,max_length=128)
    name: str = Field(default='',max_length=60)

class Name(BaseModel):
    name: str = Field(min_length=1,max_length=60)

def authenticate(body, request, response, register=False):
    username = body.username.strip().lower()
    if not re.fullmatch(r'[a-z0-9_.-]{3,32}', username):
        raise HTTPException(400,'Логин: 3–32 латинские буквы, цифры, точки, дефисы или подчёркивания.')
    ip = request.client.host if request.client else 'unknown'
    with db() as c:
        now = time.time()
        c.execute('DELETE FROM attempts WHERE started<?',(now-900,))
        c.execute('INSERT INTO attempts VALUES (?,?,1) ON CONFLICT(ip) DO UPDATE SET count=count+1',(ip,now))
        count = c.execute('SELECT count FROM attempts WHERE ip=?',(ip,)).fetchone()[0]
    if count > 30:
        raise HTTPException(429,'Слишком много попыток. Повторите через 15 минут.')
    with db() as c:
        if register:
            salt=secrets.token_hex(16)
            try:
                c.execute('INSERT INTO users VALUES (?,?,?,?)',(secrets.token_hex(16),username,body.name.strip() or username,salt+':'+password_hash(body.password,salt)))
            except sqlite3.IntegrityError:
                raise HTTPException(409,'Этот логин уже занят.')
        row=c.execute('SELECT * FROM users WHERE username=?',(username,)).fetchone()
        salt, expected = row['password'].split(':') if row else ('00'*16,'00'*64)
        valid=hmac.compare_digest(password_hash(body.password,salt),expected)
        if not row or not valid:
            raise HTTPException(401,'Неверный логин или пароль.')
        token=secrets.token_urlsafe(32)
        c.execute('DELETE FROM logins WHERE expires<?',(time.time(),))
        c.execute('INSERT INTO logins VALUES (?,?,?)',(digest(token),row['id'],time.time()+TTL))
    response.set_cookie(COOKIE,token,max_age=TTL,httponly=True,samesite='lax',secure=os.getenv('UPTIME_PUBLIC_ORIGIN','').startswith('https://'),path='/')
    response.headers['Cache-Control']='no-store'
    return snapshot({k:row[k] for k in ('id','username','name')})

@router.post('/register',status_code=201)
def register(body:Credentials,request:Request,response:Response):
    return authenticate(body,request,response,True)

@router.post('/login')
def login(body:Credentials,request:Request,response:Response):
    return authenticate(body,request,response)

@router.get('')
def profile(request:Request):
    return snapshot(current(request.cookies.get(COOKIE)))

@router.patch('')
def rename(body:Name,request:Request):
    user=current(request.cookies.get(COOKIE))
    name=body.name.strip()
    if not name:
        raise HTTPException(400,'Введите имя.')
    with db() as c:
        c.execute('UPDATE users SET name=? WHERE id=?',(name,user['id']))
    user['name']=name
    return snapshot(user)

@router.post('/logout')
def logout(request:Request,response:Response):
    with db() as c:
        c.execute('DELETE FROM logins WHERE token=?',(digest(request.cookies.get(COOKIE,'')),))
    response.delete_cookie(COOKIE,path='/')
    return {'ok':True}

class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)
    confirmation: str = Field(min_length=8, max_length=128)

@router.post('/password')
def change_password(body: PasswordChange, request: Request):
    token = digest(request.cookies.get(COOKIE, ''))
    user = current(request.cookies.get(COOKIE))
    if body.new_password != body.confirmation:
        raise HTTPException(400, 'Пароли не совпадают.')
    with db() as c:
        now = time.time()
        key = 'password:' + user['id']
        c.execute('DELETE FROM attempts WHERE started<?', (now - 900,))
        c.execute('INSERT INTO attempts VALUES (?,?,1) ON CONFLICT(ip) DO UPDATE SET count=count+1', (key, now))
        count = c.execute('SELECT count FROM attempts WHERE ip=?', (key,)).fetchone()[0]
    if count > 10:
        raise HTTPException(429, 'Слишком много попыток. Повторите через 15 минут.')
    with db() as c:
        # Serialize credential changes and session revocation in one transaction.
        c.execute('BEGIN IMMEDIATE')
        if not c.execute('SELECT 1 FROM logins WHERE token=? AND user_id=? AND expires>?', (token, user['id'], time.time())).fetchone():
            raise HTTPException(401, 'Войдите в профиль, чтобы продолжить.')
        stored = c.execute('SELECT password FROM users WHERE id=?', (user['id'],)).fetchone()[0]
        salt, expected = stored.split(':')
        if not hmac.compare_digest(password_hash(body.current_password, salt), expected):
            raise HTTPException(400, 'Текущий пароль указан неверно.')
        if body.new_password == body.current_password:
            raise HTTPException(400, 'Новый пароль должен отличаться от текущего.')
        salt = secrets.token_hex(16)
        c.execute('UPDATE users SET password=? WHERE id=?', (salt + ':' + password_hash(body.new_password, salt), user['id']))
        c.execute('DELETE FROM logins WHERE user_id=? AND token<>?', (user['id'], token))
        if c.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='email_links'").fetchone():
            c.execute('DELETE FROM email_links WHERE user_id=?', (user['id'],))
    return snapshot(user)
