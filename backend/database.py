"""PostgreSQL storage, shared by HTTP handlers and background lab checks."""
from contextlib import contextmanager
import os
import threading

import psycopg
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool, PoolTimeout


class DatabaseUnavailable(RuntimeError):
    pass


_lock = threading.Lock()
_pool = None
_users = 0


def url():
    value = os.getenv('UPTIME_DATABASE_URL', '')
    if not value.startswith(('postgresql://', 'postgres://')):
        raise RuntimeError('Set UPTIME_DATABASE_URL to a PostgreSQL connection URL; see backend/README.md.')
    return value


def initialize(conn):
    """Run schema setup once at startup, never during an account request."""
    with conn.transaction():
        conn.execute('SELECT pg_advisory_xact_lock(875462013)')
        conn.execute('''
            CREATE TABLE IF NOT EXISTS schema_migrations(version INTEGER PRIMARY KEY);
            CREATE TABLE IF NOT EXISTS users(
                id TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL, password TEXT NOT NULL);
            CREATE TABLE IF NOT EXISTS logins(
                token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                expires DOUBLE PRECISION NOT NULL);
            CREATE TABLE IF NOT EXISTS progress(
                user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                scenario TEXT NOT NULL, date TEXT NOT NULL, PRIMARY KEY(user_id, scenario));
            CREATE TABLE IF NOT EXISTS attempts(
                ip TEXT PRIMARY KEY, started DOUBLE PRECISION NOT NULL, count INTEGER NOT NULL);
            CREATE TABLE IF NOT EXISTS emails(
                user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
                address TEXT UNIQUE NOT NULL);
            CREATE TABLE IF NOT EXISTS email_links(
                token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                address TEXT NOT NULL, purpose TEXT NOT NULL CHECK(purpose IN ('verify', 'reset')),
                expires DOUBLE PRECISION NOT NULL);
            CREATE INDEX IF NOT EXISTS logins_user_idx ON logins(user_id);
            CREATE INDEX IF NOT EXISTS logins_expiry_idx ON logins(expires);
            CREATE INDEX IF NOT EXISTS links_user_idx ON email_links(user_id);
            CREATE INDEX IF NOT EXISTS links_expiry_idx ON email_links(expires);
            CREATE INDEX IF NOT EXISTS attempts_started_idx ON attempts(started);
            INSERT INTO schema_migrations VALUES (1) ON CONFLICT DO NOTHING;
        ''')
        version = conn.execute('SELECT max(version) AS version FROM schema_migrations').fetchone()['version']
        if version != 1:
            raise RuntimeError('Unsupported database schema version.')


def start():
    """Reference counting also supports nested application lifespans in API tests."""
    global _pool, _users
    with _lock:
        if _pool is None:
            pool = ConnectionPool(
                url(), min_size=1, max_size=8, timeout=5, open=False,
                kwargs={'row_factory': dict_row, 'connect_timeout': 5,
                        'application_name': 'uptime-api'},
                check=ConnectionPool.check_connection,
            )
            try:
                pool.open(wait=True, timeout=10)
                with pool.connection() as conn:
                    initialize(conn)
            except (psycopg.Error, PoolTimeout):
                pool.close()
                raise DatabaseUnavailable('PostgreSQL is unavailable. Check database settings and start PostgreSQL.') from None
            except Exception:
                pool.close()
                raise
            _pool = pool
        _users += 1


def stop():
    global _pool, _users
    with _lock:
        if _users:
            _users -= 1
        if not _users and _pool is not None:
            _pool.close()
            _pool = None


@contextmanager
def db():
    if _pool is None:
        raise DatabaseUnavailable('PostgreSQL connection pool is not started.')
    try:
        with _pool.connection() as conn:
            yield conn
    except (psycopg.OperationalError, psycopg.InterfaceError, PoolTimeout):
        raise DatabaseUnavailable('PostgreSQL is temporarily unavailable.') from None


def ping():
    with db() as conn:
        conn.execute('SELECT 1')


def attempt(key):
    """Atomically count attempts, resetting only this key's expired window."""
    import time
    now = time.time()
    with db() as conn:
        return conn.execute('''
            INSERT INTO attempts VALUES (%s, %s, 1)
            ON CONFLICT(ip) DO UPDATE SET
                count=CASE WHEN attempts.started < EXCLUDED.started-900 THEN 1 ELSE attempts.count+1 END,
                started=CASE WHEN attempts.started < EXCLUDED.started-900 THEN EXCLUDED.started ELSE attempts.started END
            RETURNING count
        ''', (key, now)).fetchone()['count']


def cleanup():
    """Bound expired authentication data without adding contention to each login."""
    import time
    now = time.time()
    with db() as conn:
        conn.execute('DELETE FROM attempts WHERE started < %s', (now - 900,))
        conn.execute('DELETE FROM logins WHERE expires < %s', (now,))
        conn.execute('DELETE FROM email_links WHERE expires < %s', (now,))
