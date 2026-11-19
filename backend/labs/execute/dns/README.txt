Имя не найдено

Сверьте /work/resolv.conf с /work/network.txt, исправьте адрес nameserver и выполните python /work/resolve.py. Учебный DNS работает на порту 1053; системный /etc/resolv.conf менять не нужно.

Подсказки:
Прочитайте network.txt и resolv.conf. DNS отвечает на loopback-адресе внутри контейнера.
Нужен nameserver 127.0.0.53 и port 1053. Проверьте напрямую: dig @127.0.0.53 -p 1053 api.internal.
