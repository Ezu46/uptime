from backend.transcript import Transcript, LIMIT
from backend.test_app import api, create
from backend import app as runner
from unittest.mock import AsyncMock


def test_chunks_and_ansi_preserve_command_output():
    t = Transcript()
    t.append('\x1b[3')
    t.append('2m$ chmod 777 backup.sh\x1b[0m\r\nBackup complete\r\n')
    t.append('\x1b]0;window title\x07$ ')
    assert t.snapshot()['text'] == '$ chmod 777 backup.sh\nBackup complete\n$ '
    assert not t.snapshot()['truncated']


def test_bounded_history_and_isolation():
    t = Transcript()
    t.append('x' * LIMIT)
    t.append('tail')
    assert len(t.raw) == LIMIT
    assert t.snapshot()['truncated'] and t.snapshot()['text'].endswith('tail')
    assert Transcript().snapshot()['text'] == ''


def test_review_uses_server_history_and_invalidates_cache(api, monkeypatch):
    client, docker = api
    s, headers = create(client)
    session = runner.sessions[s['id']]
    session.transcript.append('$ chmod 777 backup.sh\n')
    mock = AsyncMock(return_value={'source': 'ai', 'retryable': False})
    monkeypatch.setattr(runner, 'review', mock)
    docker.side_effect = [(0, 'Backup complete'), (0, '777')] * 2
    url = f"/api/sessions/{s['id']}/review"
    assert client.post(url, headers=headers).status_code == 200
    facts = mock.call_args.args[0]
    assert facts['historyAvailable'] is True
    assert 'chmod 777' in facts['terminalSession']['text']
    session.transcript.append('$ ls -l backup.sh\n')
    assert client.post(url, headers=headers).status_code == 200
    assert mock.await_count == 2
    docker.side_effect = None
