# Публичная демоверсия Аптайма

Адрес: http://158.160.232.167/ . Состояние на 23.10.2026.

- SSH: `ssh -i ~/.ssh/ssshhh amael@158.160.232.167`
- Nginx: `/etc/nginx/sites-available/uptime`, ссылка в `sites-enabled`.
- Текущая сборка: `/var/www/uptime/current`.
- Релиз: `/var/www/uptime/releases/20261023-demo`.
- Сборка: `VITE_LOCAL_RUNNER=false npm run build --prefix frontend` из корня репозитория.
- Публикуется только `frontend/dist/`, без секретов, исходников и backend.
- Все задания — браузерные симуляции. API/Docker-runner на сервере не запускался.
- Прогресс хранится в браузере, без общих аккаунтов.
- Существующий сайт tamik-craft.duckdns.org и Minecraft не менялись.

Для обновления создать новый каталог релиза, загрузить `dist/`, переключить
символическую ссылку `current`. Конфигурация Nginx хранится рядом в
`uptime.nginx.conf`. Перед изменением конфигурации выполнить `sudo nginx -t`,
после успешной проверки — `sudo systemctl reload nginx`.

Для отката выбрать предыдущий каталог релиза в ссылке `current`.
Для полного отключения сайта удалить только `/etc/nginx/sites-enabled/uptime`
и после `nginx -t` перезагрузить конфигурацию. Minecraft и другой сайт
обслуживаются отдельно.
