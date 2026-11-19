"""GigaChat authentication and safe connection diagnostics."""
import os
import ssl
import time
import uuid

import httpx

BASE_URL = "https://api.giga.chat/v1"
def api_url() -> str:
    url = os.getenv("GIGACHAT_BASE_URL", BASE_URL).rstrip("/")
    if url not in {BASE_URL, "https://gigachat.devices.sberbank.ru/api/v1"}:
        raise ValueError("Unsupported GigaChat endpoint")
    return url


_token = ""
_expires = 0.0
_credentials = None


def tls_context() -> ssl.SSLContext:
    context = ssl.create_default_context()
    if ca := os.getenv("UPTIME_AI_CA_FILE"):
        context.load_verify_locations(cafile=ca)
    return context


async def access_token(client: httpx.AsyncClient) -> str:
    global _token, _expires, _credentials
    key = os.getenv("GIGACHAT_AUTH_KEY", "").strip()
    scope = os.getenv("GIGACHAT_SCOPE", "GIGACHAT_API_PERS")
    if not key or key.startswith("Basic "):
        raise ValueError("GIGACHAT_AUTH_KEY must contain the authorization key without Basic")
    credentials = (key, scope)
    if credentials == _credentials and _token and time.time() < _expires - 60:
        return _token
    response = await client.post(
        "https://ngw.devices.sberbank.ru:9443/api/v2/oauth",
        headers={"Authorization": f"Basic {key}", "RqUID": str(uuid.uuid4())},
        data={"scope": scope})
    response.raise_for_status()
    data = response.json()
    token = data["access_token"]
    if not isinstance(token, str) or not token:
        raise ValueError("Missing access token")
    expires = float(data.get("expires_at", 0))
    # The service can return Unix time in milliseconds.
    if expires > 100_000_000_000:
        expires /= 1000
    _token, _expires, _credentials = token, expires, credentials
    return token


def diagnostic_error(exc: Exception) -> str:
    # Never print raw exceptions: provider bodies may contain sensitive data.
    if isinstance(exc, httpx.HTTPStatusError):
        status = exc.response.status_code
        return {
            400: "Проверьте ключ, scope и название модели.",
            401: "Авторизация отклонена. Проверьте ключ GigaChat API.",
            403: "Нет доступа. Проверьте доступность API и модели в кабинете.",
            402: "Недостаточно токенов: проверьте баланс в кабинете.",
            429: "Лимит запросов исчерпан. Повторите позже.",
        }.get(status, f"GigaChat вернул HTTP {status}. Повторите позже.")
    if isinstance(exc, (httpx.TimeoutException, TimeoutError)):
        return "GigaChat не ответил вовремя. Повторите позже."
    if isinstance(exc, (httpx.ConnectError, ssl.SSLError)):
        return "Не удалось подключиться. Проверьте сеть и сертификаты НУЦ в UPTIME_AI_CA_FILE."
    return "Проверьте настройки .env, путь к сертификатам и формат ответа API."
