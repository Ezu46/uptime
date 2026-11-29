"""Exercise real lab sessions through the deployed HTTP/WebSocket proxy."""
import os
import asyncio
import json
import sys
import re
from pathlib import Path

import httpx
import websockets


async def main(origin):
    async with httpx.AsyncClient(base_url=origin, timeout=45, headers={"X-Uptime-Request":"1"}) as client:
        response = await client.post('/api/account/login', json={'username':os.environ['UPTIME_TEST_USERNAME'], 'password':os.environ['UPTIME_TEST_PASSWORD']})
        response.raise_for_status()
        response = await client.get('/api/health')
        response.raise_for_status()
        assert response.json()['ready'], response.text
        assert (await client.get('/api/health', headers={'Origin': 'https://invalid.example'})).status_code == 403
        catalog=json.loads(Path(__file__).with_name('scenario-solutions.json').read_text())
        commands={s['id']: '\n'.join(s['solution']) for s in catalog}
        for scenario, command in commands.items():
            response = await client.post('/api/sessions', json={'scenario': scenario})
            response.raise_for_status()
            session = response.json()
            path = '/api/sessions/' + session['id']
            headers = {'Authorization': 'Bearer ' + session['token']}
            try:
                assert (await client.post(path + '/check')).status_code == 403
                assert not (await client.post(path + '/check', headers=headers)).json()['passed']
                socket_url = origin.replace('http://', 'ws://').replace('https://', 'wss://') + path + '/terminal'
                async with websockets.connect(socket_url, origin=origin, additional_headers={"Cookie":"; ".join(f"{k}={v}" for k,v in client.cookies.items())}) as ws:
                    await ws.send(json.dumps({'token': session['token']}))
                    while json.loads(await asyncio.wait_for(ws.recv(), 20)).get('type') != 'ready':
                        pass
                    await ws.send(json.dumps({'type': 'input', 'data': command + '\necho UPTIME_SMOKE_DONE\n'}))
                    output = ''
                    while not re.search(r'(?:^|[\r\n])UPTIME_SMOKE_DONE[\r\n]', re.sub(r'\x1b\[[0-?]*[ -/]*[@-~]', '', output)):
                        message = json.loads(await asyncio.wait_for(ws.recv(), 20))
                        if message.get('type') == 'output':
                            output += message['data']
                for attempt in range(10):
                    result = await client.post(path + '/check', headers=headers)
                    result.raise_for_status()
                    if result.json()['passed']: break
                    await asyncio.sleep(.2)
                assert result.json()['passed'], result.text + '\nTerminal: ' + output
                print(scenario + ': initial failure, terminal and successful check OK', flush=True)
                if '--review' in sys.argv:
                    result = await client.post(path + '/review', headers=headers)
                    result.raise_for_status()
                    review = result.json()
                    assert review['evidence']['terminalSession']['text'].strip()
                    assert review['source'] == 'ai', review['notice']
                    print(json.dumps({'reviewSource': review['source'], 'notice': review['notice'], 'text': review.get('text', '')[:180]}, ensure_ascii=False), flush=True)
            finally:
                result = await client.delete(path, headers=headers)
                result.raise_for_status()
        profile = (await client.get('/api/account')).json()
        assert set(commands).issubset(profile['progress'])
        print(f'All test sessions cleaned up; all {len(commands)} completions persisted.', flush=True)


if __name__ == '__main__':
    asyncio.run(main(sys.argv[1].rstrip('/')))
