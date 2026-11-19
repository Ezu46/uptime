"""Run from repository root: python -m backend.check_gigachat [--sample]."""
import argparse
import asyncio
import os
from pathlib import Path

import httpx
from dotenv import load_dotenv

from backend.gigachat import api_url, access_token, diagnostic_error, tls_context
from backend.review import complete, evidence


async def check(sample: bool) -> int:
    if os.getenv("UPTIME_AI_PROVIDER") != "gigachat":
        print("Укажите UPTIME_AI_PROVIDER=gigachat в backend/.env.")
        return 1
    if not os.getenv("GIGACHAT_AUTH_KEY", "").strip():
        print("Добавьте ключ авторизации в GIGACHAT_AUTH_KEY в backend/.env (без Basic).")
        return 1
    async with httpx.AsyncClient(timeout=12, verify=tls_context()) as client:
        token = await access_token(client)
        response = await client.get(f"{api_url()}/models", headers={"Authorization": f"Bearer {token}"})
        response.raise_for_status()
        models = {entry["id"] for entry in response.json()["data"]}
    model = os.getenv("UPTIME_AI_MODEL", "GigaChat-3-Ultra")
    if model not in models:
        print("Подключение работает, но выбранная модель недоступна. Проверьте UPTIME_AI_MODEL в кабинете.")
        return 1
    print("Авторизация, TLS и доступ к выбранной модели проверены.")
    if sample:
        # Only synthetic lab evidence, never terminal contents or real user data.
        for mode in ("744", "777"):
            text, _ = await complete(evidence(mode))
            print(f"\nУчебный пример: права {mode}\n{text}")
    else:
        print("Генерация не запускалась. Для двух учебных примеров добавьте --sample.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Проверка подключения Аптайма к GigaChat")
    parser.add_argument('--sample', action='store_true', help='Сгенерировать два разбора (расходует токены API)')
    args = parser.parse_args()
    load_dotenv(Path(__file__).with_name('.env'), override=False)
    try:
        return asyncio.run(asyncio.wait_for(check(args.sample), timeout=60))
    except (httpx.HTTPError, ValueError, KeyError, IndexError, TypeError, OSError, asyncio.TimeoutError) as exc:
        print(diagnostic_error(exc))
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
