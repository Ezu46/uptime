Потерянная переменная

Исправьте DB_HOST в /work/app.env по журналу и ss -ltn. Запустите python /work/app.py: приложение должно получить PONG от настоящего Redis. Исходный код менять нельзя.

Подсказки:
Сравните ss -ltn, /work/logs/app.log и /work/app.env.
Redis слушает 127.0.0.2:6379. Исправьте DB_HOST=127.0.0.1 на DB_HOST=127.0.0.2.
