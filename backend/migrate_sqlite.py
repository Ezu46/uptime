"""One-time, transactional SQLite -> PostgreSQL import. Stop the API before running."""
import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import sqlite3

import psycopg
from psycopg import sql
from psycopg.rows import dict_row
from dotenv import load_dotenv
from backend import database

TABLES = {
    'users': ('id', 'username', 'name', 'password'),
    'logins': ('token', 'user_id', 'expires'),
    'progress': ('user_id', 'scenario', 'date'),
    'attempts': ('ip', 'started', 'count'),
    'emails': ('user_id', 'address'),
    'email_links': ('token', 'user_id', 'address', 'purpose', 'expires'),
}


def migrate(source, destination, backup_dir=None):
    source = Path(source).resolve(strict=True)
    directory = Path(backup_dir) if backup_dir else source.parent / 'backups'
    directory.mkdir(mode=0o700, parents=True, exist_ok=True)
    stamp = datetime.now(timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
    backup = directory / f'pre-postgres-{stamp}.sqlite3'
    # SQLite's backup API includes committed WAL data and gives a consistent snapshot.
    fd = os.open(backup, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    os.close(fd)
    reader = sqlite3.connect(source.as_uri() + '?mode=ro', uri=True)
    snapshot = sqlite3.connect(backup)
    try:
        reader.backup(snapshot)
        present = {r[0] for r in snapshot.execute("SELECT name FROM sqlite_master WHERE type='table'")}
        if not {'users', 'logins', 'progress', 'attempts'} <= present:
            raise ValueError('Source is not an Uptime SQLite database: required tables are missing.')
        rows = {table: snapshot.execute(f'SELECT {",".join(columns)} FROM {table}').fetchall()
                if table in present else [] for table, columns in TABLES.items()}
    finally:
        snapshot.close()
        reader.close()
    with psycopg.connect(destination, row_factory=dict_row, connect_timeout=5) as conn:
        database.initialize(conn)
        # Prevent concurrent imports or account writes between the emptiness check and commit.
        conn.execute(sql.SQL('LOCK TABLE {} IN ACCESS EXCLUSIVE MODE').format(
            sql.SQL(', ').join(map(sql.Identifier, TABLES))))
        for table in TABLES:
            if conn.execute(sql.SQL('SELECT 1 FROM {} LIMIT 1').format(sql.Identifier(table))).fetchone():
                raise ValueError('Destination is not empty; nothing was imported. Use a new PostgreSQL database.')
        for table, columns in TABLES.items():
            query = sql.SQL('INSERT INTO {} ({}) VALUES ({})').format(
                sql.Identifier(table), sql.SQL(',').join(map(sql.Identifier, columns)),
                sql.SQL(',').join(sql.Placeholder() for _ in columns))
            with conn.cursor() as cursor:
                cursor.executemany(query, rows[table])
            copied = conn.execute(sql.SQL('SELECT {} FROM {}').format(
                sql.SQL(',').join(map(sql.Identifier, columns)), sql.Identifier(table))).fetchall()
            if sorted(tuple(row[c] for c in columns) for row in copied) != sorted(rows[table]):
                raise ValueError('Data verification failed; the import has been rolled back.')
    return {'rows': {table: len(data) for table, data in rows.items()}, 'backup': str(backup)}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--backup-dir', type=Path)
    args = parser.parse_args()
    load_dotenv(Path(__file__).with_name('.env'))
    try:
        result = migrate(args.source, database.url(), args.backup_dir)
    except (psycopg.Error, sqlite3.Error, ValueError, OSError, RuntimeError) as exc:
        # Database exceptions can contain row contents; never print credentials or hashes.
        message = str(exc) if isinstance(exc, ValueError) else type(exc).__name__
        parser.exit(1, f'Import failed ({message}). PostgreSQL data was not partially imported.\n')
    print(json.dumps(result, ensure_ascii=False, indent=2))


if __name__ == '__main__':
    main()
