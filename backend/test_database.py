"""Real PostgreSQL transaction, contention, and SQLite cutover regression tests."""
from concurrent.futures import ThreadPoolExecutor
import hashlib
from pathlib import Path
import secrets
import sqlite3
import threading
import time

from fastapi import HTTPException, Request, Response
import psycopg
import pytest

from backend import accounts, database, mail_auth
from backend.migrate_sqlite import migrate


def add_user():
    salt = secrets.token_hex(16)
    with database.db() as conn:
        conn.execute('INSERT INTO users VALUES (%s,%s,%s,%s)',
                     ('user-1', 'postgres-user', 'Ученик', salt + ':' + accounts.password_hash('old-password', salt)))


def together(actions):
    barrier = threading.Barrier(len(actions))
    def call(action):
        barrier.wait(timeout=10)
        try:
            return action()
        except HTTPException as exc:
            return exc.status_code
    with ThreadPoolExecutor(max_workers=len(actions)) as workers:
        return list(workers.map(call, actions))


def test_parallel_progress_and_atomic_throttle(storage):
    add_user()
    together([lambda: accounts.complete('user-1', 'execute')] * 12)
    with database.db() as conn:
        assert conn.execute('SELECT count(*) FROM progress').fetchone()['count'] == 1
        first_date = conn.execute('SELECT date FROM progress').fetchone()['date']
    accounts.complete('user-1', 'execute')
    with database.db() as conn:
        assert conn.execute('SELECT date FROM progress').fetchone()['date'] == first_date
    assert sorted(together([lambda: database.attempt('parallel')] * 12)) == list(range(1, 13))
    with database.db() as conn:
        conn.execute('UPDATE attempts SET started=%s WHERE ip=%s', (time.time() - 901, 'parallel'))
    assert database.attempt('parallel') == 1


def test_transaction_rollback_and_foreign_keys(storage):
    with pytest.raises(ValueError), database.db() as conn:
        conn.execute("INSERT INTO users VALUES ('rollback', 'rollback', 'Rollback', 'hash')")
        raise ValueError('abort')
    with database.db() as conn:
        assert conn.execute('SELECT count(*) FROM users').fetchone()['count'] == 0
    with pytest.raises(psycopg.errors.ForeignKeyViolation):
        accounts.complete('missing-user', 'execute')
    database.ping()  # A failed transaction must not poison the pooled connection.


def test_concurrent_reset_consumes_link_once_and_revokes_login(storage):
    add_user()
    token = secrets.token_urlsafe(32)
    with database.db() as conn:
        conn.execute('INSERT INTO logins VALUES (%s,%s,%s)', ('old-session', 'user-1', time.time() + 300))
        conn.execute('INSERT INTO email_links VALUES (%s,%s,%s,%s,%s)',
                     (accounts.digest(token), 'user-1', 'student@example.org', 'reset', time.time() + 300))
    body = mail_auth.Reset(token=token, password='new-password', confirmation='new-password')
    results = together([lambda: mail_auth.reset(body)] * 4)
    assert sum(isinstance(result, dict) for result in results) == 1
    assert results.count(400) == 3
    with database.db() as conn:
        assert conn.execute('SELECT count(*) FROM logins').fetchone()['count'] == 0
        assert conn.execute('SELECT count(*) FROM email_links').fetchone()['count'] == 0


def test_concurrent_email_claim_has_one_winner(storage):
    add_user()
    with database.db() as conn:
        conn.execute("INSERT INTO users VALUES ('user-2', 'other-user', 'Other', 'hash')")
        tokens = [secrets.token_urlsafe(32) for _ in range(2)]
        for index, token in enumerate(tokens, 1):
            conn.execute('INSERT INTO email_links VALUES (%s,%s,%s,%s,%s)',
                         (accounts.digest(token), f'user-{index}', 'same@example.org', 'verify', time.time() + 300))
    results = together([lambda token=token: mail_auth.verify(mail_auth.Token(token=token)) for token in tokens])
    assert sum(isinstance(result, dict) for result in results) == 1
    assert results.count(400) == 1


def test_login_racing_password_reset_cannot_leave_old_password_session(storage, monkeypatch):
    add_user()
    token = secrets.token_urlsafe(32)
    with database.db() as conn:
        conn.execute('INSERT INTO email_links VALUES (%s,%s,%s,%s,%s)',
                     (accounts.digest(token), 'user-1', 'student@example.org', 'reset', time.time() + 300))
    hashing = threading.Event()
    release = threading.Event()
    original_hash = accounts.password_hash
    def paused_hash(password, salt):
        if password == 'old-password':
            hashing.set()
            assert release.wait(10)
        return original_hash(password, salt)
    monkeypatch.setattr(accounts, 'password_hash', paused_hash)
    response = Response()
    request = Request({'type': 'http', 'client': ('race-test', 1)})
    with ThreadPoolExecutor(max_workers=2) as workers:
        login = workers.submit(accounts.authenticate,
                               accounts.Credentials(username='postgres-user', password='old-password'), request, response)
        try:
            assert hashing.wait(10)
            reset = workers.submit(mail_auth.reset,
                                   mail_auth.Reset(token=token, password='new-password', confirmation='new-password'))
            # Wait for reset's row lock to actually block, rather than relying on a sleep.
            deadline = time.monotonic() + 5
            while time.monotonic() < deadline:
                with database.db() as conn:
                    waiting = conn.execute("SELECT 1 FROM pg_stat_activity WHERE application_name='uptime-api' AND wait_event_type='Lock'").fetchone()
                if waiting:
                    break
                time.sleep(.01)
            assert waiting, 'Reset must wait for the in-flight login transaction'
        finally:
            release.set()
        assert login.result(timeout=10)['user']['id'] == 'user-1'
        assert reset.result(timeout=10)['message']
    with database.db() as conn:
        assert conn.execute('SELECT count(*) FROM logins').fetchone()['count'] == 0


def test_pool_restart_keeps_progress(storage):
    add_user()
    accounts.complete('user-1', 'nginx')
    database.stop()
    database.start()
    assert 'nginx' in accounts.snapshot({'id': 'user-1'})['progress']


def legacy_db(path):
    salt = '12' * 16
    password = salt + ':' + accounts.password_hash('legacy-password', salt)
    with sqlite3.connect(path) as conn:
        conn.executescript('''
            CREATE TABLE users(id TEXT PRIMARY KEY, username TEXT UNIQUE, name TEXT, password TEXT);
            CREATE TABLE logins(token TEXT PRIMARY KEY, user_id TEXT, expires REAL);
            CREATE TABLE progress(user_id TEXT, scenario TEXT, date TEXT, PRIMARY KEY(user_id,scenario));
            CREATE TABLE attempts(ip TEXT PRIMARY KEY, started REAL, count INTEGER);
            CREATE TABLE emails(user_id TEXT PRIMARY KEY, address TEXT UNIQUE);
            CREATE TABLE email_links(token TEXT PRIMARY KEY, user_id TEXT, address TEXT, purpose TEXT, expires REAL);
        ''')
        conn.execute('INSERT INTO users VALUES (?,?,?,?)', ('legacy', 'legacy-user', 'Александр', password))
        conn.execute('INSERT INTO logins VALUES (?,?,?)', (accounts.digest('legacy-cookie'), 'legacy', time.time() + 600.123456))
        conn.execute('INSERT INTO progress VALUES (?,?,?)', ('legacy', 'ir-ssh', '2026-11-30T10:30:00+00:00'))
        conn.execute('INSERT INTO attempts VALUES (?,?,?)', ('legacy-ip', time.time(), 2))
        conn.execute('INSERT INTO emails VALUES (?,?)', ('legacy', 'legacy@example.org'))
        conn.execute('INSERT INTO email_links VALUES (?,?,?,?,?)',
                     (accounts.digest('legacy-recovery-token'), 'legacy', 'legacy@example.org', 'reset', time.time() + 600))
    return password


def test_migration_preserves_credentials_progress_and_refuses_merge(storage, tmp_path):
    source = tmp_path / 'legacy.sqlite3'
    password = legacy_db(source)
    before = hashlib.sha256(source.read_bytes()).digest()
    result = migrate(source, storage)
    assert all(count == 1 for count in result['rows'].values())
    assert Path(result['backup']).stat().st_mode & 0o777 == 0o600
    assert hashlib.sha256(source.read_bytes()).digest() == before
    with database.db() as conn:
        assert conn.execute('SELECT password FROM users').fetchone()['password'] == password
    user = accounts.current('legacy-cookie')
    assert accounts.snapshot(user)['progress']['ir-ssh']['date'] == '2026-11-30T10:30:00+00:00'
    # The preserved scrypt hash must work through the real authentication code.
    request = Request({'type': 'http', 'client': ('migration-test', 1)})
    result = accounts.authenticate(accounts.Credentials(username='legacy-user', password='legacy-password'), request, Response())
    assert result['user']['id'] == 'legacy'
    with pytest.raises(ValueError, match='not empty'):
        migrate(source, storage)
    with database.db() as conn:
        assert conn.execute('SELECT count(*) FROM users').fetchone()['count'] == 1


def test_migration_with_invalid_reference_rolls_back(storage, tmp_path):
    source = tmp_path / 'orphan.sqlite3'
    legacy_db(source)
    with sqlite3.connect(source) as conn:
        conn.execute("UPDATE progress SET user_id='missing'")
    with pytest.raises(psycopg.errors.ForeignKeyViolation):
        migrate(source, storage)
    with database.db() as conn:
        for table in ('users', 'logins', 'progress', 'attempts', 'emails', 'email_links'):
            assert conn.execute(f'SELECT count(*) FROM {table}').fetchone()['count'] == 0


def test_migration_accepts_legacy_database_without_email_tables(storage, tmp_path):
    source = tmp_path / 'before-email.sqlite3'
    legacy_db(source)
    with sqlite3.connect(source) as conn:
        conn.executescript('DROP TABLE email_links; DROP TABLE emails;')
    result = migrate(source, storage)
    assert result['rows']['users'] == 1
    assert result['rows']['emails'] == result['rows']['email_links'] == 0
