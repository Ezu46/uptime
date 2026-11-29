"""Generate local PostgreSQL credentials without printing or replacing existing secrets."""
from pathlib import Path
import os
import secrets
from urllib.parse import quote
from dotenv import dotenv_values, set_key


def main():
    path = Path(__file__).with_name('.env')
    path.touch(mode=0o600, exist_ok=True)
    os.chmod(path, 0o600)
    settings = dotenv_values(path)
    if settings.get('UPTIME_DATABASE_URL'):
        print('PostgreSQL is already configured; settings unchanged.')
        return
    password = settings.get('UPTIME_POSTGRES_PASSWORD') or secrets.token_urlsafe(32)
    port = int(settings.get('UPTIME_POSTGRES_PORT') or '55432')
    if not 1 <= port <= 65535:
        raise ValueError('Invalid UPTIME_POSTGRES_PORT.')
    for key, value in {
        'UPTIME_POSTGRES_PASSWORD': password,
        'UPTIME_POSTGRES_PORT': str(port),
        'UPTIME_DATABASE_URL': f'postgresql://uptime:{quote(password, safe="")}@127.0.0.1:{port}/uptime',
    }.items():
        set_key(path, key, value)
    os.chmod(path, 0o600)
    print('PostgreSQL settings saved in backend/.env; credentials are not displayed.')


if __name__ == '__main__':
    main()
