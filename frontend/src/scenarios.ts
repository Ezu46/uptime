export type Scenario = {
  id: string;
  track?: "security";
  title: string;
  description: string;
  category: string;
  level: "Начальный" | "Средний";
  minutes: number;
  icon: "server" | "file" | "network" | "activity";
  objective: string;
  hints: string[];
  solution: string[];
  explanation: string;
};
export const scenarios: Scenario[] = [
  {
    "id": "execute",
    "title": "Доступ запрещён",
    "description": "При запуске скрипта резервного копирования появляется сообщение «Permission denied». Копия не создаётся.",
    "category": "Файловая система",
    "level": "Начальный",
    "minutes": 10,
    "icon": "file",
    "objective": "Восстановите прямой запуск /work/backup.sh: он должен завершаться сообщением Backup complete. Сохраните исходное содержимое скрипта.",
    "hints": [
      "Начните с проверки самого файла: существует ли он, кто его владелец и какие действия ему разрешены.",
      "Посмотрите свойства файла командой ls -l /work/backup.sh.",
      "Буква x в правах означает возможность исполнения. Добавьте её для владельца."
    ],
    "solution": [
      "ls -l /work/backup.sh",
      "chmod u+x /work/backup.sh",
      "/work/backup.sh"
    ],
    "explanation": "Файл существовал, но у владельца не было права исполнения. chmod u+x добавляет только нужное разрешение, не открывая запись другим пользователям."
  },
  {
    "id": "nginx",
    "title": "Тишина на порту 8080",
    "description": "Учебный сайт недоступен: запрос к localhost:8080 не получает ответа от веб-сервера.",
    "category": "Веб-серверы",
    "level": "Начальный",
    "minutes": 15,
    "icon": "server",
    "objective": "Восстановите работу Nginx: http://localhost:8080 должен возвращать исходную страницу Welcome to Uptime. Рабочий каталог сервера — /work, конфигурация — /work/nginx.conf. Содержимое HTML менять нельзя.",
    "hints": [
      "Начните с выяснения, запущен ли веб-сервер и что мешает его запуску. Сведения о последней попытке есть в /work/logs/start.log.",
      "Проверьте конфигурацию командой nginx -t -p /work/ -c /work/nginx.conf и прочитайте сообщение.",
      "Исправьте litsen на listen. После успешной проверки запустите nginx -p /work/ -c /work/nginx.conf."
    ],
    "solution": [
      "nginx -t -p /work/ -c /work/nginx.conf",
      "cat /work/nginx.conf",
      "sed -i 's/litsen/listen/' /work/nginx.conf",
      "nginx -t -p /work/ -c /work/nginx.conf",
      "nginx -p /work/ -c /work/nginx.conf",
      "curl localhost:8080"
    ],
    "explanation": "Nginx не мог прочитать неизвестную директиву litsen. Сначала проверяем конфигурацию, исправляем опечатку и только затем применяем изменения."
  },
  {
    "id": "upstream",
    "title": "По ту сторону 502",
    "description": "Вместо ответа приложения сайт возвращает 502 Bad Gateway. Нужно восстановить доступ через веб-прокси.",
    "category": "Сети",
    "level": "Средний",
    "minutes": 20,
    "icon": "network",
    "objective": "Добейтесь ответа JSON с service=app и status=ok через http://localhost:8080. Рабочие файлы находятся в /work. Исходные server.py и nginx.conf менять нельзя.",
    "hints": [
      "Начните с раздельной проверки прокси и приложения за ним: на каком участке запрос перестаёт проходить?",
      "Сравните слушающие порты из ss -ltn с адресом назначения в /work/proxy.conf.",
      "Приложение слушает 3000, а прокси обращается к 3001. После исправления проверьте и перезагрузите конфигурацию Nginx."
    ],
    "solution": [
      "ss -ltn",
      "cat /work/proxy.conf",
      "sed -i 's/3001/3000/' /work/proxy.conf",
      "nginx -t -p /work/ -c /work/nginx.conf",
      "nginx -s reload -p /work/ -c /work/nginx.conf",
      "curl localhost:8080"
    ],
    "explanation": "Ошибка 502 возникала из-за неверного порта upstream. Доступность прокси ещё не означает доступность приложения за ним."
  },
  {
    "id": "config",
    "title": "Данные недоступны",
    "description": "Приложение завершается с ошибкой при загрузке набора данных. Подготовленный файл с записями находится в рабочем каталоге.",
    "category": "Файловая система",
    "level": "Начальный",
    "minutes": 10,
    "icon": "file",
    "objective": "Восстановите работу /work/app.py: приложение должно загрузить 120 записей и вывести Loaded 120 records. OK. Файлы задачи находятся в /work; исходный код и данные менять нельзя.",
    "hints": [
      "Начните с запуска python /work/app.py и чтения полного сообщения об ошибке.",
      "Сравните путь к данным в /work/app.conf с файлами, которые действительно есть в /work.",
      "Исправьте old.csv на data.csv в конфигурации."
    ],
    "solution": [
      "cat /work/app.conf",
      "ls",
      "sed -i 's/old.csv/data.csv/' /work/app.conf",
      "python app.py"
    ],
    "explanation": "Ошибка была в конфигурации, а не в данных. Сверка фактических файлов с настройками часто быстрее, чем изменение кода."
  },
  {
    "id": "process",
    "title": "Сервис не обновился",
    "description": "После обновления на localhost:8080 по-прежнему отвечает старая версия сервиса. Новую версию не удаётся запустить.",
    "category": "Процессы",
    "level": "Средний",
    "minutes": 15,
    "icon": "activity",
    "objective": "Восстановите актуальный экземпляр /work/server.py: http://localhost:8080 должен возвращать JSON с service=app и status=ok. Старый экземпляр больше не должен работать. Исходный код менять нельзя.",
    "hints": [
      "Начните с выяснения, какой процесс сейчас обслуживает запросы и с какими параметрами он запущен.",
      "Найдите слушателя порта командой ss -ltnp; сравните его с ps aux и /work/old.pid.",
      "PID меняется в каждой сессии. Завершите только старый процесс, затем запустите python /work/server.py в фоне."
    ],
    "solution": [
      "ss -ltnp",
      "ps aux",
      "cat /work/old.pid",
      "kill \"$(cat /work/old.pid)\"",
      "python /work/server.py > /work/logs/server.log 2>&1 &",
      "curl localhost:8080"
    ],
    "explanation": "Старый процесс удерживал порт. Завершение конкретного PID устраняет конфликт без остановки остальных приложений."
  },
  {
    "id": "logs",
    "title": "Следы в журнале",
    "description": "Очередная загрузка CSV завершается ошибкой. Ни одна запись из подготовленного набора не импортирована.",
    "category": "Логи",
    "level": "Средний",
    "minutes": 20,
    "icon": "activity",
    "objective": "Восстановите импорт через /work/import.py: все 120 строк должны обрабатываться без ошибок. Файлы задачи находятся в /work. Сохраните исходный код и входные данные.",
    "hints": [
      "Начните с сообщения о неудачном импорте: журнал находится в /work/logs/import.log.",
      "Прочитайте журнал командой tail /work/logs/import.log, затем сравните формат /work/input.csv с настройками /work/import.conf.",
      "CSV использует точку с запятой, а импорт настроен на запятую."
    ],
    "solution": [
      "tail /work/logs/import.log",
      "cat /work/import.conf",
      "sed -i 's/comma/semicolon/' /work/import.conf",
      "python import.py"
    ],
    "explanation": "Лог указал на несоответствие формата входных данных. Изменение настройки разделителя позволило импортировать все строки."
  },
  {
    "id": "dns",
    "title": "Имя не найдено",
    "description": "Приложение не может определить адрес api.internal. Внутренний сервис недоступен по имени.",
    "category": "Сети",
    "level": "Начальный",
    "minutes": 10,
    "icon": "network",
    "objective": "Восстановите разрешение api.internal через /work/resolve.py. Описание учебной сети находится в /work/network.txt, файлы задачи — в /work. Не меняйте исходный код, описание сети и системный /etc/resolv.conf.",
    "hints": [
      "Начните с запуска python /work/resolve.py и изучения описания сети в /work/network.txt.",
      "Сравните адрес и порт DNS из network.txt с настройками /work/resolv.conf. Это отдельные настройки учебного приложения.",
      "Нужен nameserver 127.0.0.53 и port 1053. Проверьте напрямую: dig @127.0.0.53 -p 1053 api.internal."
    ],
    "solution": [
      "cat /work/network.txt",
      "cat /work/resolv.conf",
      "sed -i 's/127.0.0.35/127.0.0.53/' /work/resolv.conf",
      "dig @127.0.0.53 -p 1053 api.internal",
      "python /work/resolve.py"
    ],
    "explanation": "Неверный адрес DNS мешал разрешению имени. В учебной задаче мы сверили настройки с описанием сети и проверили ответ нужного сервера."
  },
  {
    "id": "environment",
    "title": "Связь потеряна",
    "description": "После обновления приложение перестало подключаться к Redis и не выходит в рабочее состояние.",
    "category": "Процессы",
    "level": "Начальный",
    "minutes": 10,
    "icon": "activity",
    "objective": "Восстановите работу /work/app.py: приложение должно подключаться к Redis и получать PONG. Файлы задачи находятся в /work. Исходный код приложения менять нельзя.",
    "hints": [
      "Начните с воспроизведения ошибки командой python /work/app.py и чтения /work/logs/app.log.",
      "Сравните параметры соединения из /work/app.env с адресами слушающих служб: ss -ltn.",
      "Redis слушает 127.0.0.2:6379. Исправьте DB_HOST=127.0.0.1 на DB_HOST=127.0.0.2."
    ],
    "solution": [
      "tail /work/logs/app.log",
      "ss -ltn",
      "cat /work/app.env",
      "sed -i 's/127.0.0.1/127.0.0.2/' /work/app.env",
      "python /work/app.py"
    ],
    "explanation": "Приложение загружает параметры соединения из app.env в окружение. Redis привязан к другому loopback-адресу: исправление DB_HOST восстановило настоящее TCP-соединение и ответ PONG."
  },
  {
    "id": "healthcheck",
    "title": "Ложная тревога",
    "description": "Сервис отвечает на запросы, но проверка состояния продолжает сообщать о сбое.",
    "category": "Веб-серверы",
    "level": "Средний",
    "minutes": 15,
    "icon": "server",
    "objective": "Добейтесь успешного результата /work/check_health.py для работающего HTTP-сервиса на localhost:8080. Файлы задачи находятся в /work. Код сервера и скрипта проверки менять нельзя.",
    "hints": [
      "Начните с запуска python /work/check_health.py: какой именно ответ мониторинг принимает за сбой?",
      "Сравните маршрут в /work/health.conf с маршрутами, которые обслуживает /work/server.py.",
      "Мониторинг обращается к несуществующему маршруту. Исправьте путь проверки."
    ],
    "solution": [
      "curl localhost:8080/status",
      "curl localhost:8080/health",
      "cat /work/health.conf",
      "sed -i 's/status/health/' /work/health.conf",
      "python check_health.py"
    ],
    "explanation": "Проверка использовала неверный URL и получала 404. Корректный маршрут здоровья позволяет отличить неисправность приложения от ошибки мониторинга."
  },
  {
    "id": "loglevel",
    "title": "Слишком тихий журнал",
    "description": "Фоновый обработчик завершается с ошибкой, но журнал не объясняет, что произошло.",
    "category": "Логи",
    "level": "Начальный",
    "minutes": 10,
    "icon": "activity",
    "objective": "Восстановите диагностический журнал /work/worker.py: в /work/logs/worker.log должны появиться сообщение о запуске и причина сбоя. Исходный код менять нельзя. Исправлять сам сбой не требуется; код завершения 1 в этой задаче ожидаем.",
    "hints": [
      "Начните с запуска python /work/worker.py и изучения /work/logs/worker.log.",
      "Проверьте, какие сообщения записывает worker.py и какие из них допускает настройка в /work/logging.conf.",
      "Уровень CRITICAL скрывает сообщения ERROR и INFO. Для диагностики нужен INFO."
    ],
    "solution": [
      "cat /work/logging.conf",
      "tail /work/logs/worker.log",
      "sed -i 's/CRITICAL/INFO/' /work/logging.conf",
      "python worker.py"
    ],
    "explanation": "Слишком строгий уровень логирования скрывал ошибки. INFO позволяет увидеть диагностические сообщения. Задача восстанавливает наблюдаемость, а найденный сбой очереди потребует отдельного исправления."
  },
  {
    "id": "ir-ssh",
    "track": "security",
    "title": "Чужой вход",
    "description": "На сервере замечена подозрительная SSH-активность. Нужно установить, был ли получен доступ и какие данные затронуты.",
    "category": "Анализ журналов",
    "level": "Средний",
    "minutes": 20,
    "icon": "activity",
    "objective": "Исследуйте материалы в /work/evidence. В /work/report.json укажите IP источника, учётную запись, время успешного входа UTC и затронутый файл. Для каждого вывода заполните value, source (путь относительно evidence) и line (номер строки). Исходные материалы менять нельзя.",
    "hints": [
      "Начните с обзора материалов и структуры отчёта: find /work/evidence -type f и cat /work/report.json.",
      "Отделите попытки входа от успешной аутентификации. Просмотреть записи с номерами строк поможет nl -ba.",
      "Сопоставьте auth.txt и audit.txt по времени и идентификатору сессии, чтобы связать вход с дальнейшими действиями."
    ],
    "solution": [
      "cat /work/README.txt",
      "nl -ba /work/evidence/auth.txt",
      "nl -ba /work/evidence/audit.txt",
      "cat > /work/report.json <<'JSON'\n{\n  \"source_ip\": {\n    \"value\": \"203.0.113.45\",\n    \"source\": \"auth.txt\",\n    \"line\": 5\n  },\n  \"account\": {\n    \"value\": \"backup\",\n    \"source\": \"auth.txt\",\n    \"line\": 5\n  },\n  \"login_utc\": {\n    \"value\": \"2026-11-18T10:02:14Z\",\n    \"source\": \"auth.txt\",\n    \"line\": 5\n  },\n  \"accessed_file\": {\n    \"value\": \"/srv/reports/clients.csv\",\n    \"source\": \"audit.txt\",\n    \"line\": 2\n  }\n}\nJSON"
    ],
    "explanation": "Неудачные попытки сами по себе не подтверждают вход. Успешная аутентификация и события с одним session=42 связывают учётную запись с чтением файла. По этим данным нельзя установить личность человека или доказать выгрузку файла наружу."
  },
  {
    "id": "ir-web",
    "track": "security",
    "title": "Архив ушёл наружу?",
    "description": "Есть подозрение на выгрузку служебного архива через веб-приложение. Нужно проверить, что произошло на самом деле.",
    "category": "Расследование веб-инцидентов",
    "level": "Средний",
    "minutes": 20,
    "icon": "activity",
    "objective": "Исследуйте материалы в /work/evidence и заполните /work/report.json: IP источника, путь переданного архива, request_id и число переданных байтов (числом). Для каждого вывода укажите value, source (путь относительно evidence) и line (номер строки). Исходные материалы менять нельзя.",
    "hints": [
      "Начните с обзора материалов и структуры отчёта: find /work/evidence -type f и cat /work/report.json.",
      "Не каждый запрос означает передачу файла. Сравните результаты HTTP-запросов с событиями самого приложения; nl -ba покажет номера строк.",
      "Свяжите access.txt и app.txt по request_id. Ищите завершённую передачу и фактическое число отправленных байтов; ответы 403/404 её не подтверждают."
    ],
    "solution": [
      "cat /work/README.txt",
      "nl -ba /work/evidence/access.txt",
      "nl -ba /work/evidence/app.txt",
      "cat > /work/report.json <<'JSON'\n{\n  \"source_ip\": {\n    \"value\": \"198.51.100.22\",\n    \"source\": \"access.txt\",\n    \"line\": 4\n  },\n  \"downloaded_file\": {\n    \"value\": \"/exports/clients-2026-11.csv.gz\",\n    \"source\": \"app.txt\",\n    \"line\": 2\n  },\n  \"request_id\": {\n    \"value\": \"req-104\",\n    \"source\": \"app.txt\",\n    \"line\": 2\n  },\n  \"bytes_sent\": {\n    \"value\": 18432,\n    \"source\": \"app.txt\",\n    \"line\": 2\n  }\n}\nJSON"
    ],
    "explanation": "Ответ 200 полезно сопоставить с прикладным событием завершённой передачи. Совпадающий request_id и bytes_sent подтверждают передачу конкретного архива анонимному клиенту. Они не доказывают личность получателя или дальнейшее распространение данных."
  },
  {
    "id": "ir-integrity",
    "track": "security",
    "title": "Что изменилось на сервере",
    "description": "После подозрительной активности подготовлена копия файлов сервера. Нужно установить, что изменилось и когда это произошло.",
    "category": "Целостность данных",
    "level": "Средний",
    "minutes": 20,
    "icon": "file",
    "objective": "Исследуйте материалы в /work/evidence. В /work/report.json укажите изменённый файл (путь относительно evidence), его фактический SHA-256, учётную запись и время изменения UTC. Каждый вывод должен содержать value, source и line. Формат ссылок: для пути и хеша — строка baseline.sha256, для аккаунта и времени — строка audit.txt. Исходные материалы сохраняйте без изменений, восстановление файлов не требуется.",
    "hints": [
      "Начните с обзора материалов и структуры отчёта: find /work/evidence -type f и cat /work/report.json.",
      "В evidence есть копия файлов и эталонная ведомость SHA-256. Проверить соответствие поможет sha256sum -c из каталога evidence.",
      "Для отличающегося файла вычислите фактический SHA-256 и найдите относящееся к нему событие в audit.txt. Номера строк для отчёта показывает nl -ba."
    ],
    "solution": [
      "cat /work/README.txt",
      "nl -ba /work/evidence/audit.txt",
      "nl -ba /work/evidence/baseline.sha256",
      "cd /work/evidence && sha256sum -c baseline.sha256; cd /work",
      "sha256sum /work/evidence/snapshot/etc/app.conf",
      "cat > /work/report.json <<'JSON'\n{\n  \"changed_file\": {\n    \"value\": \"snapshot/etc/app.conf\",\n    \"source\": \"baseline.sha256\",\n    \"line\": 1\n  },\n  \"actual_sha256\": {\n    \"value\": \"af154ced90c763c059008d128d1c7bbe6bf31cb390a917054e23e91bd7cde1a6\",\n    \"source\": \"baseline.sha256\",\n    \"line\": 1\n  },\n  \"account\": {\n    \"value\": \"deploy\",\n    \"source\": \"audit.txt\",\n    \"line\": 1\n  },\n  \"changed_utc\": {\n    \"value\": \"2026-11-18T12:05:00Z\",\n    \"source\": \"audit.txt\",\n    \"line\": 1\n  }\n}\nJSON"
    ],
    "explanation": "Несовпадение SHA-256 доказывает отличие от предоставленного эталона. Событие write связывает изменение с учётной записью deploy, но не доказывает личность оператора или злой умысел. Оригиналы сохраняют, рекомендации по восстановлению оформляют отдельно."
  }
];

export const scenariosForTrack = (track: "catalog" | "security") => scenarios.filter(s => track === "security" ? s.track === "security" : s.track !== "security");
