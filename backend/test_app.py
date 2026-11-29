import asyncio
import time
from unittest.mock import AsyncMock

import pytest
from fastapi.testclient import TestClient
from backend import app as runner


@pytest.fixture
def api(monkeypatch, pg_database):
    runner.sessions.clear()
    # Each TestClient lifespan has its own loop; don't reuse a lock bound by another test.
    monkeypatch.setattr(runner, 'creation_lock', asyncio.Lock())
    fake = AsyncMock(return_value=(0, ""))
    monkeypatch.setattr(runner, "docker", fake)
    with TestClient(runner.app) as client:
        client.headers["X-Uptime-Request"] = "1"
        assert client.post("/api/account/register", json={"username":"tester", "password":"test-password-123", "name":"Тест"}).status_code == 201
        yield client, fake
    runner.sessions.clear()


def create(client):
    response = client.post("/api/sessions", json={"scenario": "execute"})
    assert response.status_code == 201
    s = response.json()
    return s, {"Authorization": f"Bearer {s['token']}"}


def test_session_lifecycle_and_isolation(api):
    client, docker = api
    s, headers = create(client)
    run = next(c.args for c in docker.await_args_list if c.args[0] == "run")
    assert run[run.index("--network") + 1] == "none"
    assert "--read-only" in run and "--cap-drop" in run
    assert not any(arg in run for arg in ("-v", "--volume", "--mount", "--privileged"))
    assert client.post("/api/sessions", json={"scenario": "execute"}).status_code == 409
    assert client.post(f"/api/sessions/{s['id']}/check").status_code == 403
    docker.return_value = (1, "")
    assert not client.post(f"/api/sessions/{s['id']}/check", headers=headers).json()["passed"]
    docker.return_value = (0, "Backup complete\n")
    assert client.post(f"/api/sessions/{s['id']}/check", headers=headers).json()["passed"]
    checker = docker.await_args.args[-1]
    assert runner.EXPECTED_HASH in checker and "test -x" in checker
    docker.return_value = (0, "")
    assert client.delete(f"/api/sessions/{s['id']}", headers=headers).status_code == 200
    assert client.get(f"/api/sessions/{s['id']}", headers=headers).status_code == 404


def test_expiry_and_origin(api):
    client, _ = api
    assert client.post("/api/sessions", json={"scenario": "execute"}, headers={"Origin": "https://evil.example"}).status_code == 403
    assert client.post("/api/sessions", json={"scenario": "unknown"}).status_code == 422
    s, headers = create(client)
    runner.sessions[s["id"]].expires = time.time() - 1
    assert client.post(f"/api/sessions/{s['id']}/check", headers=headers).status_code == 410
    assert client.delete(f"/api/sessions/{s['id']}", headers=headers).status_code == 200


def test_docker_unavailable(api):
    client, docker = api
    docker.return_value = (1, "daemon unavailable")
    assert client.get("/api/health").json()["ready"] is False
    assert client.post("/api/sessions", json={"scenario": "execute"}).status_code == 503
    assert not runner.sessions


def test_websocket_rejects_invalid_token(api):
    client, _ = api
    s, _ = create(client)
    with client.websocket_connect(f"/api/sessions/{s['id']}/terminal", headers={"Origin": "http://127.0.0.1:5173"}) as ws:
        ws.send_json({"token": "wrong"})
        assert ws.receive_json()["type"] == "error"
    assert not runner.sessions[s["id"]].terminal


@pytest.mark.parametrize('scenario', list(runner.SPECS))
def test_additional_scenario_lifecycle(api, scenario):
    client, docker = api
    response = client.post('/api/sessions', json={'scenario': scenario})
    assert response.status_code == 201
    s = response.json()
    assert s['scenario'] == scenario
    assert runner.sessions[s['id']].scenario == scenario
    run = next(c.args for c in docker.await_args_list if c.args[0] == 'run')
    assert f'UPTIME_SCENARIO={scenario}' in run
    headers = {'Authorization': f"Bearer {s['token']}"}
    docker.return_value = (1, 'Incorrect configuration')
    assert not client.post(f"/api/sessions/{s['id']}/check", headers=headers).json()['passed']
    docker.return_value = (0, 'SCENARIO_OK\n')
    assert client.post(f"/api/sessions/{s['id']}/check", headers=headers).json()['passed']
    assert 'hashlib.sha256' in docker.await_args.args[-1]
    docker.return_value = (0, '')


def test_forensic_review_contains_verified_citations(api, monkeypatch):
    client, docker = api
    response = client.post('/api/sessions', json={'scenario': 'ir-web'})
    assert response.status_code == 201
    s = response.json()
    headers = {'Authorization': f"Bearer {s['token']}"}
    review = AsyncMock(return_value={'source': 'rules', 'text': None})
    monkeypatch.setattr(runner, 'review', review)
    docker.return_value = (0, 'SCENARIO_OK\n')
    assert client.post(f"/api/sessions/{s['id']}/review", headers=headers).status_code == 200
    facts = review.await_args.args[0]
    assert facts['forensics'] is True
    assert facts['verifiedConfig']['report']['bytes_sent'] == {
        'value': 18432, 'source': 'app.txt', 'line': 2}
    assert facts['historyAvailable'] is False
