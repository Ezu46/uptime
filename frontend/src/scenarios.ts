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
    "description": "Скрипт на месте, но запускать его никто не разрешил. Разберитесь с правами доступа.",
    "category": "Файловая система",
    "level": "Начальный",
    "minutes": 10,
    "icon": "file",
    "objective": "Запустите /work/backup.sh. Скрипт должен вывести Backup complete. Содержимое файла менять не нужно.",
    "hints": [
      "Посмотрите права файла командой ls -l /work/backup.sh.",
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
    "description": "Веб-сервер не отвечает. Найдите ошибку в конфигурации и верните страницу к жизни.",
    "category": "Веб-серверы",
    "level": "Начальный",
    "minutes": 15,
    "icon": "server",
    "objective": "Исправьте конфигурацию /work/nginx.conf и запустите Nginx с этой конфигурацией. localhost:8080 должен вернуть исходную страницу Welcome to Uptime. HTML менять нельзя.",
    "hints": [
      "Запустите nginx -t -p /work/ -c /work/nginx.conf и прочитайте ошибку.",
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
    "description": "Nginx работает, приложение тоже. Но почему они не могут договориться?",
    "category": "Сети",
    "level": "Средний",
    "minutes": 20,
    "icon": "network",
    "objective": "Сопоставьте порт приложения и upstream в /work/proxy.conf. Восстановите ответ приложения через прокси.",
    "hints": [
      "Сравните вывод ss -ltn и содержимое /work/proxy.conf.",
      "Приложение слушает 3000, а прокси обращается к 3001."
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
    "title": "Не тот адрес",
    "description": "Сервис ищет данные там, где их никогда не было. Помогите ему найти верный путь.",
    "category": "Файловая система",
    "level": "Начальный",
    "minutes": 10,
    "icon": "file",
    "objective": "Исправьте путь DATA_FILE в /work/app.conf на /work/data.csv и запустите python app.py.",
    "hints": [
      "Прочитайте конфигурацию и список файлов.",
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
    "title": "Место уже занято",
    "description": "Новый процесс не может запуститься: нужный порт занят старым экземпляром.",
    "category": "Процессы",
    "level": "Средний",
    "minutes": 15,
    "icon": "activity",
    "objective": "Найдите старый процесс на 8080, завершите его и запустите исходный /work/server.py без --old в фоне. localhost:8080 должен вернуть JSON с service=app. Код server.py менять нельзя.",
    "hints": [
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
    "description": "Обработка данных завершается с ошибкой. Ответ уже есть в логах — осталось его заметить.",
    "category": "Логи",
    "level": "Средний",
    "minutes": 20,
    "icon": "activity",
    "objective": "Найдите неверный разделитель в конфигурации импорта, замените comma на semicolon и повторите python import.py.",
    "hints": [
      "Прочитайте tail /work/logs/import.log.",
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
    "description": "Сервис доступен по IP, но приложение не находит его по имени. Проверьте настройки DNS.",
    "category": "Сети",
    "level": "Начальный",
    "minutes": 10,
    "icon": "network",
    "objective": "Сверьте /work/resolv.conf с /work/network.txt, исправьте адрес nameserver и выполните python /work/resolve.py. Учебный DNS работает на порту 1053; системный /etc/resolv.conf менять не нужно.",
    "hints": [
      "Прочитайте network.txt и resolv.conf. DNS отвечает на loopback-адресе внутри контейнера.",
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
    "title": "Потерянная переменная",
    "description": "Приложение не подключается к Redis после обновления. Найдите ошибку в переменных окружения.",
    "category": "Процессы",
    "level": "Начальный",
    "minutes": 10,
    "icon": "activity",
    "objective": "Исправьте DB_HOST в /work/app.env по журналу и ss -ltn. Запустите python /work/app.py: приложение должно получить PONG от настоящего Redis. Исходный код менять нельзя.",
    "hints": [
      "Сравните ss -ltn, /work/logs/app.log и /work/app.env.",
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
    "description": "Приложение работает, но мониторинг считает его недоступным. Разберитесь с проверкой здоровья.",
    "category": "Веб-серверы",
    "level": "Средний",
    "minutes": 15,
    "icon": "server",
    "objective": "Исправьте HEALTH_PATH в /work/health.conf: замените status на health. Запустите python check_health.py.",
    "hints": [
      "Сравните ответы /status и /health.",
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
    "description": "Запросы падают, а в журнале ничего полезного. Верните приложению нужный уровень логирования.",
    "category": "Логи",
    "level": "Начальный",
    "minutes": 10,
    "icon": "activity",
    "objective": "В /work/logging.conf замените CRITICAL на INFO и запустите python worker.py, чтобы увидеть причину ошибки.",
    "hints": [
      "Посмотрите конфигурацию логирования.",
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
    "description": "Сопоставьте неудачные попытки SSH, успешный вход и действия пользователя.",
    "category": "Анализ журналов",
    "level": "Средний",
    "minutes": 20,
    "icon": "activity",
    "objective": "По evidence/auth.txt и evidence/audit.txt определите IP, учётную запись, время успешного входа UTC и затронутый файл. Заполните /work/report.json: для каждого вывода укажите value, source (путь внутри evidence) и line (номер строки). Исходные материалы менять нельзя.",
    "hints": [
      "Сначала прочитайте README.txt и перечислите материалы: find /work/evidence -type f.",
      "Сопоставляйте события по времени и идентификаторам. nl -ba показывает номера строк. Для целостности используйте sha256sum."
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
    "description": "В журнале есть сканирование и успешные ответы. Установите, какой запрос действительно передал архив.",
    "category": "Расследование веб-инцидентов",
    "level": "Средний",
    "minutes": 20,
    "icon": "activity",
    "objective": "Сопоставьте evidence/access.txt и evidence/app.txt по request_id. В /work/report.json укажите IP, путь скачанного архива, request_id и число переданных байтов (числом). Каждый вывод подкрепите source и line. Ошибки 403/404 не считаются успешной передачей. Не изменяйте evidence.",
    "hints": [
      "Сначала прочитайте README.txt и перечислите материалы: find /work/evidence -type f.",
      "Сопоставляйте события по времени и идентификаторам. nl -ba показывает номера строк. Для целостности используйте sha256sum."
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
    "description": "Проверьте копию файловой системы по эталонным хешам и свяжите изменение с событием аудита.",
    "category": "Целостность данных",
    "level": "Средний",
    "minutes": 20,
    "icon": "file",
    "objective": "Сравните evidence/snapshot с evidence/baseline.sha256. В /work/report.json укажите изменённый файл (путь относительно evidence), его фактический SHA-256, учётную запись и время изменения UTC. Для хеша и пути ссылайтесь на строку baseline.sha256, для аккаунта и времени — audit.txt. Не восстанавливайте файлы: задача — сохранить и исследовать копию.",
    "hints": [
      "Сначала прочитайте README.txt и перечислите материалы: find /work/evidence -type f.",
      "Сопоставляйте события по времени и идентификаторам. nl -ba показывает номера строк. Для целостности используйте sha256sum."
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
