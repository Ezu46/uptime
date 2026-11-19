Тишина на порту 8080

Исправьте конфигурацию /work/nginx.conf и запустите Nginx с этой конфигурацией. localhost:8080 должен вернуть исходную страницу Welcome to Uptime. HTML менять нельзя.

Подсказки:
Запустите nginx -t -p /work/ -c /work/nginx.conf и прочитайте ошибку.
Исправьте litsen на listen. После успешной проверки запустите nginx -p /work/ -c /work/nginx.conf.
