import asyncio
import time

import httpx
import pytest

from backend import gigachat
from backend.check_gigachat import check


def test_token_cache_expiry_and_key_rotation(monkeypatch):
    monkeypatch.setenv('GIGACHAT_AUTH_KEY', 'first')
    monkeypatch.setattr(gigachat, '_credentials', None)
    calls = []
    def handler(request):
        calls.append(request)
        return httpx.Response(200, json={'access_token': f'token-{len(calls)}', 'expires_at': (time.time() + 1800) * 1000})
    async def run():
        async with httpx.AsyncClient(transport=httpx.MockTransport(handler)) as client:
            assert await gigachat.access_token(client) == 'token-1'
            assert await gigachat.access_token(client) == 'token-1'
            monkeypatch.setattr(gigachat, '_expires', time.time() + 20)
            assert await gigachat.access_token(client) == 'token-2'
            monkeypatch.setenv('GIGACHAT_AUTH_KEY', 'second')
            assert await gigachat.access_token(client) == 'token-3'
    asyncio.run(run())
    assert len(calls) == 3


def test_missing_key_no_network(monkeypatch, capsys):
    monkeypatch.setenv('UPTIME_AI_PROVIDER', 'gigachat')
    monkeypatch.delenv('GIGACHAT_AUTH_KEY', raising=False)
    assert asyncio.run(check(False)) == 1
    assert 'GIGACHAT_AUTH_KEY' in capsys.readouterr().out


@pytest.mark.parametrize('status', [401, 403, 429, 500])
def test_diagnostics_do_not_disclose_secrets(status):
    request = httpx.Request('GET', 'https://example.com', headers={'Authorization': 'secret'})
    response = httpx.Response(status, request=request, text='private provider body')
    error = httpx.HTTPStatusError('secret', request=request, response=response)
    message = gigachat.diagnostic_error(error)
    assert 'secret' not in message and 'private' not in message


def test_api_url_restricts_credential_destinations(monkeypatch):
    monkeypatch.delenv('GIGACHAT_BASE_URL', raising=False)
    assert gigachat.api_url() == gigachat.BASE_URL
    monkeypatch.setenv('GIGACHAT_BASE_URL', 'https://gigachat.devices.sberbank.ru/api/v1/')
    assert gigachat.api_url() == 'https://gigachat.devices.sberbank.ru/api/v1'
    monkeypatch.setenv('GIGACHAT_BASE_URL', 'https://untrusted.example/v1')
    with pytest.raises(ValueError):
        gigachat.api_url()
