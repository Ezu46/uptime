"""Bounded multi-user lab runner with isolated containers and account ownership."""
import asyncio
import codecs
import contextlib
import fcntl
import hashlib
import hmac
import json
import logging
import os
import pty
import re
import secrets
import signal
import struct
import termios
import time
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlsplit
from typing import Literal

from fastapi import FastAPI, Header, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.middleware.trustedhost import TrustedHostMiddleware
from backend import accounts, mail_auth, database
from backend.review import evidence, review
from backend.transcript import Transcript
from backend.scenario_checks import SPECS, command

IMAGE = os.getenv("UPTIME_LAB_IMAGE", "uptime-labs:alt-p11-v4")
LABEL = "app.uptime.local-runner=execute-v1"
TTL = 1800
MAX_SESSIONS = int(os.getenv("UPTIME_MAX_SESSIONS", "4"))
if not 1 <= MAX_SESSIONS <= 32:
    raise ValueError("UPTIME_MAX_SESSIONS must be between 1 and 32")
ORIGINS = {f"http://{host}:{port}" for host in ("localhost", "127.0.0.1") for port in (5173, 8000)}
PUBLIC_ORIGIN = os.getenv("UPTIME_PUBLIC_ORIGIN", "").rstrip("/")
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "testserver"]
if PUBLIC_ORIGIN:
    public_url = urlsplit(PUBLIC_ORIGIN)
    if (public_url.scheme not in {"http", "https"} or not public_url.hostname
            or public_url.username or public_url.password or public_url.path
            or public_url.query or public_url.fragment or "*" in PUBLIC_ORIGIN):
        raise ValueError("UPTIME_PUBLIC_ORIGIN must be an exact http(s) origin")
    ORIGINS.add(PUBLIC_ORIGIN)
    ALLOWED_HOSTS.append(public_url.hostname)
EXPECTED_HASH = hashlib.sha256((Path(__file__).parent / "labs/execute/backup.sh").read_bytes()).hexdigest()
log = logging.getLogger("uptime")


async def docker(*args: str, timeout: float = 10) -> tuple[int, str]:
    try:
        proc = await asyncio.create_subprocess_exec("docker", *args, stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.STDOUT)
    except FileNotFoundError:
        raise HTTPException(503, "Docker CLI не установлен.")
    try:
        output, _ = await asyncio.wait_for(proc.communicate(), timeout)
    except (asyncio.TimeoutError, asyncio.CancelledError) as exc:
        with contextlib.suppress(ProcessLookupError):
            proc.kill()
        await proc.communicate()
        if isinstance(exc, asyncio.CancelledError):
            raise
        raise HTTPException(503, "Docker не ответил вовремя. Проверьте Docker.")
    return proc.returncode, output.decode(errors="replace")[:4000]


@dataclass
class Session:
    id: str
    token: str
    expires: float
    container: str
    scenario: str = "execute"
    user_id: str = ""
    terminal: bool = False
    reviews: dict = field(default_factory=dict)
    review_attempts: int = 0
    transcript: Transcript = field(default_factory=Transcript)
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)


sessions: dict[str, Session] = {}
creation_lock = asyncio.Lock()


async def remove_session(s: Session):
    async with s.lock:
        code, output = await docker("rm", "-f", s.container)
        if code and "No such container" not in output:
            raise HTTPException(503, "Не удалось удалить среду. Проверьте Docker и повторите.")
        sessions.pop(s.id, None)


async def reap():
    next_cleanup = 0
    while True:
        await asyncio.sleep(5)
        if time.monotonic() >= next_cleanup:
            try:
                await asyncio.to_thread(database.cleanup)
            except database.DatabaseUnavailable:
                log.warning("PostgreSQL unavailable during expired account data cleanup; will retry")
            next_cleanup = time.monotonic() + 300
        for s in list(sessions.values()):
            if s.expires <= time.time():
                try:
                    await remove_session(s)
                except HTTPException:
                    log.warning("Docker unavailable during expired session cleanup; will retry")


@asynccontextmanager
async def lifespan(app: FastAPI):
    await asyncio.to_thread(database.start)
    try:
        # A single API process is supported; clean only this runner's labelled containers.
        try:
            code, output = await docker("ps", "-aq", "--filter", f"label={LABEL}")
            if not code:
                for cid in output.split():
                    await docker("rm", "-f", cid)
        except HTTPException:
            pass  # Health endpoint reports Docker readiness; API still starts.
        task = asyncio.create_task(reap())
        try:
            yield
        finally:
            task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await task
            for s in list(sessions.values()):
                with contextlib.suppress(HTTPException):
                    await remove_session(s)
    finally:
        await asyncio.to_thread(database.stop)


app = FastAPI(title="Аптайм — локальный runner", lifespan=lifespan)
app.include_router(accounts.router)
app.include_router(mail_auth.router)
app.add_middleware(TrustedHostMiddleware, allowed_hosts=ALLOWED_HOSTS)


def database_error():
    return JSONResponse({"detail": "База данных временно недоступна. Попробуйте позже."},
                        status_code=503, headers={"Cache-Control": "no-store", "Retry-After": "5"})


@app.exception_handler(database.DatabaseUnavailable)
async def database_unavailable(request, exc):
    return database_error()


@app.middleware("http")
async def local_origin(request: Request, call_next):
    origin = request.headers.get("origin")
    if origin and origin not in ORIGINS:
        return JSONResponse({"detail": "Недопустимый Origin"}, status_code=403)
    if request.method not in {"GET", "HEAD", "OPTIONS"} and request.headers.get("X-Uptime-Request") != "1":
        return JSONResponse({"detail": "Отсутствует заголовок защиты запроса"}, status_code=403)
    if request.url.path.startswith("/api/sessions"):
        try:
            user = await asyncio.to_thread(accounts.current, request.cookies.get(accounts.COOKIE))
            request.state.user = user
            sid = request.url.path.split("/")[3] if request.url.path.count("/") >= 3 else None
            if sid in sessions and sessions[sid].user_id != user["id"]:
                return JSONResponse({"detail": "Нет доступа к этой среде."}, status_code=403)
        except database.DatabaseUnavailable:
            return database_error()
        except HTTPException as exc:
            return JSONResponse({"detail": exc.detail},status_code=exc.status_code)
    if request.url.path == "/api/account/logout" and request.method == "POST":
        try:
            user = await asyncio.to_thread(accounts.current, request.cookies.get(accounts.COOKIE))
            for session in list(sessions.values()):
                if session.user_id == user["id"]:
                    await remove_session(session)
        except database.DatabaseUnavailable:
            return database_error()
        except HTTPException as exc:
            if exc.status_code != 401:
                return JSONResponse({"detail": exc.detail},status_code=exc.status_code)
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


class CreateSession(BaseModel):
    scenario: Literal["execute", "config", "logs", "nginx", "upstream", "process", "dns", "environment", "healthcheck", "loglevel", "ir-ssh", "ir-web", "ir-integrity"]


@app.get("/api/health")
async def health():
    try:
        await asyncio.to_thread(database.ping)
    except database.DatabaseUnavailable:
        return {"ready": False, "message": "База данных временно недоступна. Попробуйте позже."}
    try:
        code, _ = await docker("ps", "--format", "{{.ID}}", timeout=4)
        if code:
            return {"ready": False, "message": "Запустите Docker и дождитесь готовности."}
        code, _ = await docker("image", "inspect", IMAGE, "--format", "{{.Id}}", timeout=4)
        if code:
            return {"ready": False, "message": "Учебный образ не найден. Администратору нужно собрать образ, указанный в UPTIME_LAB_IMAGE."}
        return {"ready": True, "message": "Docker готов. Можно запускать задачу."}
    except HTTPException as exc:
        return {"ready": False, "message": exc.detail}


@app.post("/api/sessions", status_code=201)
async def create_session(body: CreateSession, request: Request):
    async with creation_lock:
        # Serialize admission and startup so concurrent requests cannot exceed either limit.
        for expired in list(sessions.values()):
            if expired.expires <= time.time():
                await remove_session(expired)
        if any(s.user_id == request.state.user["id"] for s in sessions.values()):
            raise HTTPException(409, "У вас уже запущена учебная среда. Завершите её в открытой вкладке или дождитесь истечения 30 минут.")
        if len(sessions) >= MAX_SESSIONS:
            raise HTTPException(503, "Все учебные места сейчас заняты. Попробуйте запустить задание чуть позже.", headers={"Retry-After": "15"})
        ready = await health()
        if not ready["ready"]:
            raise HTTPException(503, ready["message"])
        sid = secrets.token_hex(16)
        name = f"uptime-local-{sid}"
        try:
            code, _ = await docker(
                "run", "-d", "--rm", "--name", name, "--label", LABEL,
                "--network", "none", "--read-only", "--cap-drop", "ALL",
                "--security-opt", "no-new-privileges", "--pids-limit", "64",
                "--memory", "128m", "--memory-swap", "128m", "--cpus", "0.5",
                "--tmpfs", "/work:rw,exec,nosuid,size=16m,uid=1000,gid=1000,mode=0700",
                "--tmpfs", "/tmp:rw,nosuid,noexec,size=8m,uid=1000,gid=1000",
                "--log-driver", "none", "--env", f"UPTIME_SCENARIO={body.scenario}", IMAGE, timeout=20,
            )
            if code:
                raise HTTPException(503, "Не удалось запустить контейнер. Проверьте Docker и учебный образ.")
            for _ in range(20):
                code, _ = await docker("exec", name, "test", "-f", "/work/.ready")
                if not code:
                    break
                await asyncio.sleep(0.1)
            else:
                raise HTTPException(503, "Учебная среда не подготовилась.")
        except BaseException:
            with contextlib.suppress(HTTPException):
                await docker("rm", "-f", name)
            raise
        s = Session(sid, secrets.token_urlsafe(32), time.time() + TTL, name, scenario=body.scenario, user_id=request.state.user["id"])
        sessions[sid] = s
        return {"id": s.id, "token": s.token, "expiresAt": s.expires, "scenario": body.scenario}


def authorized(sid: str, authorization: str | None) -> Session:
    s = sessions.get(sid)
    if not s:
        raise HTTPException(404, "Среда завершена или бэкенд был перезапущен. Запустите новую задачу.")
    if not authorization or not hmac.compare_digest(authorization, f"Bearer {s.token}"):
        raise HTTPException(403, "Нет доступа к этой среде.")
    return s


def alive(s: Session):
    if s.expires <= time.time():
        raise HTTPException(410, "Время среды истекло. Запустите задачу заново.")


@app.get("/api/sessions/{sid}")
async def get_session(sid: str, authorization: str | None = Header(default=None)):
    s = authorized(sid, authorization)
    alive(s)
    code, output = await docker("inspect", s.container, "--format", "{{.State.Running}}")
    if code or output.strip() != "true":
        raise HTTPException(410, "Контейнер остановлен. Завершите сессию и запустите новую.")
    return {"id": s.id, "expiresAt": s.expires, "scenario": s.scenario}


@app.delete("/api/sessions/{sid}")
async def delete_session(sid: str, authorization: str | None = Header(default=None)):
    s = authorized(sid, authorization)
    await remove_session(s)
    return {"deleted": True}


@app.post("/api/sessions/{sid}/check")
async def check(sid: str, authorization: str | None = Header(default=None)):
    s = authorized(sid, authorization)
    async with s.lock:
        alive(s)
        if s.scenario in SPECS:
            code, output = await docker("exec", "--user", "1000:1000", s.container,
                                        "/usr/bin/python3", "-I", "-c", command(s.scenario), timeout=5)
            passed = code == 0 and output.strip() == "SCENARIO_OK"
            if passed:
                await asyncio.to_thread(accounts.complete, s.user_id, s.scenario)
            return {"passed": passed, "message": SPECS[s.scenario]["success"] if passed else
                    ("Проверьте report.json: нужны все факты, источники и номера строк. Материалы evidence должны остаться неизменными."
                     if SPECS[s.scenario].get('forensics') else
                     "Пока не готово. Проверьте условия задания, настройки и работу службы. Сохраните исходный код и данные.")}
        # Fixed commands only. Checker is not a writable script inside /work.
        code, output = await docker("exec", "--user", "1000:1000", s.container, "/bin/sh", "-c",
            f'test -f /work/backup.sh && test ! -L /work/backup.sh && '
            f'test "$(sha256sum /work/backup.sh | cut -d " " -f 1)" = "{EXPECTED_HASH}" && '
            'test -x /work/backup.sh && /work/backup.sh', timeout=5)
        passed = code == 0 and output.strip() == "Backup complete"
        if passed:
            await asyncio.to_thread(accounts.complete, s.user_id, s.scenario)
        return {"passed": passed, "message": "Успех! Скрипт запускается, содержимое не изменено." if passed else "Пока не готово. Скрипт должен сохранить исходное содержимое и запускаться пользователем student."}


@app.post("/api/sessions/{sid}/review")
async def solution_review(sid: str, authorization: str | None = Header(default=None)):
    # Recheck on every request; browser claims of success are never trusted.
    checked = await check(sid, authorization)
    if not checked["passed"]:
        raise HTTPException(409, "Сначала исправьте задачу и успешно пройдите проверку.")
    s = authorized(sid, authorization)
    async with s.lock:
        alive(s)
        if s.scenario == "execute":
            code, output = await docker("exec", "--user", "1000:1000", s.container,
                                        "stat", "-c", "%a", "/work/backup.sh", timeout=3)
            mode = output.strip()
            if code or not re.fullmatch(r"[0-7]{3,4}", mode):
                raise HTTPException(503, "Не удалось получить права файла для разбора.")
            facts = evidence(mode)
        else:
            spec = SPECS[s.scenario]
            facts = {"scenario": s.scenario, "passed": True, "goal": spec["goal"],
                     "forensics": spec.get("forensics", False),
                     "findings": [spec["success"], "Исходные материалы сохранены; результат подтверждён проверкой на сервере."],
                     "verifiedConfig": {spec["key"]: spec["value"]}}
        facts["terminalSession"] = s.transcript.snapshot()
        facts["historyAvailable"] = bool(facts["terminalSession"]["text"].strip())
        key = hashlib.sha256(json.dumps(facts, sort_keys=True).encode()).hexdigest()
        if key in s.reviews:
            return s.reviews[key]
        if s.review_attempts >= 3:
            raise HTTPException(429, "Лимит разборов этой сессии исчерпан (3).")
        s.review_attempts += 1
        result = await review(facts)
        if not result.get("retryable", False):
            s.reviews[key] = result
        return result


@app.websocket("/api/sessions/{sid}/terminal")
async def terminal(ws: WebSocket, sid: str):
    if ws.headers.get("origin") not in ORIGINS:
        await ws.close(code=1008)
        return
    await ws.accept()
    s = None
    proc = None
    master = None
    tasks = []
    claimed = False
    try:
        first = await asyncio.wait_for(ws.receive_json(), 5)
        if not isinstance(first, dict):
            raise ValueError("Expected an authentication object")
        s = authorized(sid, "Bearer " + str(first.get("token", "")))
        user = await asyncio.to_thread(accounts.current, ws.cookies.get(accounts.COOKIE))
        if s.user_id != user["id"]:
            raise HTTPException(403, "Нет доступа к этой среде.")
        alive(s)
        if s.terminal:
            await ws.send_json({"type": "error", "message": "Терминал уже открыт в другой вкладке."})
            return
        s.terminal = True
        s.transcript.append("\n[Подключение терминала]\n")
        claimed = True
        master, slave = pty.openpty()
        fcntl.ioctl(master, termios.TIOCSWINSZ, struct.pack("HHHH", 24, 80, 0, 0))
        try:
            proc = await asyncio.create_subprocess_exec(
                "docker", "exec", "-it", "--user", "1000:1000", "--workdir", "/work",
                "--env", "TERM=xterm-256color", s.container, "/bin/bash", "--noprofile", "--norc", "-i",
                stdin=slave, stdout=slave, stderr=slave, start_new_session=True,
            )
        finally:
            os.close(slave)
        os.set_blocking(master, False)
        loop = asyncio.get_running_loop()
        decoder = codecs.getincrementaldecoder("utf-8")("replace")

        async def read_output():
            while True:
                ready = loop.create_future()
                def mark_ready():
                    if not ready.done():
                        ready.set_result(None)
                loop.add_reader(master, mark_ready)
                try:
                    await ready
                finally:
                    loop.remove_reader(master)
                try:
                    data = os.read(master, 8192)
                except OSError:
                    return
                if not data:
                    return
                text = decoder.decode(data)
                s.transcript.append(text)
                await ws.send_json({"type": "output", "data": text})
                await asyncio.sleep(0.01)  # Bound output flood and preserve UI responsiveness.

        async def watch_account():
            while True:
                await asyncio.sleep(5)
                await asyncio.to_thread(accounts.current, ws.cookies.get(accounts.COOKIE))

        async def read_input():
            while True:
                msg = await ws.receive_json()
                alive(s)
                if not isinstance(msg, dict):
                    raise ValueError("Expected a terminal message")
                if msg.get("type") == "input":
                    data = str(msg.get("data", "")).encode()[:4096]
                    while data:
                        try:
                            written = os.write(master, data)
                            data = data[written:]
                        except BlockingIOError:
                            await asyncio.sleep(0.01)
                elif msg.get("type") == "resize":
                    cols = max(20, min(300, int(msg.get("cols", 80))))
                    rows = max(5, min(100, int(msg.get("rows", 24))))
                    fcntl.ioctl(master, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))
                    if proc.returncode is None:
                        os.kill(proc.pid, signal.SIGWINCH)

        await ws.send_json({"type": "ready"})
        tasks = [asyncio.create_task(watch_account()), asyncio.create_task(read_output()), asyncio.create_task(read_input()), asyncio.create_task(proc.wait())]
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED, timeout=max(0, s.expires-time.time()))
        for task in done:
            task.result()
    except HTTPException as exc:
        with contextlib.suppress(Exception):
            await ws.send_json({"type": "error", "message": exc.detail})
    except (WebSocketDisconnect, asyncio.TimeoutError, ValueError, OSError, RuntimeError):
        pass
    finally:
        for task in tasks:
            task.cancel()
        if tasks:
            await asyncio.gather(*tasks, return_exceptions=True)
        if master is not None:
            os.close(master)
        if proc and proc.returncode is None:
            with contextlib.suppress(ProcessLookupError):
                proc.terminate()
            with contextlib.suppress(asyncio.TimeoutError):
                await asyncio.wait_for(proc.wait(), 2)
            if proc.returncode is None:
                proc.kill()
                await proc.wait()
        if s and claimed:
            s.terminal = False
        with contextlib.suppress(Exception):
            await ws.close()
