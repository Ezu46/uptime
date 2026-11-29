"""Each integration test gets its own PostgreSQL schema, never application tables."""
import os
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
import uuid

from dotenv import dotenv_values
import psycopg
from psycopg import sql
import pytest


class TestDatabaseURL(str):
    def __repr__(self):
        return '<isolated PostgreSQL test schema>'


@pytest.fixture
def pg_database(monkeypatch):
    base = os.getenv('UPTIME_TEST_DATABASE_URL')
    if not base:
        base = dotenv_values(Path(__file__).with_name('.env')).get('UPTIME_DATABASE_URL')
    if not base:
        pytest.fail('Start PostgreSQL as described in backend/README.md, or set UPTIME_TEST_DATABASE_URL.')
    schema = 'uptime_test_' + uuid.uuid4().hex
    try:
        admin = psycopg.connect(base, autocommit=True, connect_timeout=5)
    except psycopg.Error:
        pytest.fail('Test PostgreSQL is unavailable. Start the database before running API tests.', pytrace=False)
    with admin:
        admin.execute(sql.SQL('CREATE SCHEMA {}').format(sql.Identifier(schema)))
        parts = urlsplit(base)
        query = [(k, v) for k, v in parse_qsl(parts.query) if k != 'options']
        query.append(('options', '-csearch_path=' + schema))
        test_url = urlunsplit(parts._replace(query=urlencode(query)))
        monkeypatch.setenv('UPTIME_DATABASE_URL', test_url)
        try:
            yield TestDatabaseURL(test_url)
        finally:
            admin.execute(sql.SQL('DROP SCHEMA {} CASCADE').format(sql.Identifier(schema)))


@pytest.fixture
def storage(pg_database):
    from backend import database
    database.start()
    try:
        yield pg_database
    finally:
        database.stop()
