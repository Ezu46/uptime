export type Scenario = {
  id: string;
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
  }
];
