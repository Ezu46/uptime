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
  inspect: Record<string, string>;
  fix: string;
  success: string;
};
export const scenarios: Scenario[] = [
  {
    id: "execute",
    title: "Доступ запрещён",
    description:
      "Скрипт на месте, но запускать его никто не разрешил. Разберитесь с правами доступа.",
    category: "Файловая система",
    level: "Начальный",
    minutes: 10,
    icon: "file",
    objective:
      "Запустите /work/backup.sh. Скрипт должен вывести Backup complete. Содержимое файла менять не нужно.",
    hints: [
      "Посмотрите права файла командой ls -l /work/backup.sh.",
      "Буква x в правах означает возможность исполнения. Добавьте её для владельца.",
    ],
    solution: [
      "ls -l /work/backup.sh",
      "chmod u+x /work/backup.sh",
      "/work/backup.sh",
    ],
    explanation:
      "Файл существовал, но у владельца не было права исполнения. chmod u+x добавляет только нужное разрешение, не открывая запись другим пользователям.",
    inspect: {
      ls: "backup.sh  app.conf  logs/",
      "ls -l /work/backup.sh":
        "-rw-r--r-- 1 student student 42 Oct 15 09:00 /work/backup.sh",
      "cat /work/backup.sh": '#!/bin/sh\necho "Backup complete"',
      "/work/backup.sh": "bash: /work/backup.sh: Permission denied",
    },
    fix: "chmod u+x /work/backup.sh",
    success: "Backup complete",
  },
  {
    id: "nginx",
    title: "Тишина на порту 8080",
    description:
      "Веб-сервер не отвечает. Найдите ошибку в конфигурации и верните страницу к жизни.",
    category: "Веб-серверы",
    level: "Начальный",
    minutes: 15,
    icon: "server",
    objective:
      "Исправьте директиву в /work/nginx.conf и перезапустите учебный Nginx. Запрос к localhost:8080 должен вернуть HTTP 200.",
    hints: [
      "Проверьте конфигурацию: nginx -t.",
      "В директиве listen опечатка. В демо используйте команду из справки help.",
    ],
    solution: [
      "nginx -t",
      "cat /work/nginx.conf",
      "sed -i 's/litsen/listen/' /work/nginx.conf",
      "nginx -s reload",
    ],
    explanation:
      "Nginx не мог прочитать неизвестную директиву litsen. Сначала проверяем конфигурацию, исправляем опечатку и только затем применяем изменения.",
    inspect: {
      ls: "nginx.conf  logs/",
      "nginx -t":
        'nginx: [emerg] unknown directive "litsen" in /work/nginx.conf:3',
      "cat /work/nginx.conf": "server {\n  litsen 8080;\n  root /work/html;\n}",
      "curl localhost:8080":
        "curl: (7) Failed to connect to localhost port 8080",
    },
    fix: "sed -i 's/litsen/listen/' /work/nginx.conf",
    success: "HTTP/1.1 200 OK\nWelcome to Uptime",
  },
  {
    id: "upstream",
    title: "По ту сторону 502",
    description:
      "Nginx работает, приложение тоже. Но почему они не могут договориться?",
    category: "Сети",
    level: "Средний",
    minutes: 20,
    icon: "network",
    objective:
      "Сопоставьте порт приложения и upstream в /work/proxy.conf. Восстановите ответ приложения через прокси.",
    hints: [
      "Сравните вывод ss -ltn и содержимое /work/proxy.conf.",
      "Приложение слушает 3000, а прокси обращается к 3001.",
    ],
    solution: [
      "ss -ltn",
      "cat /work/proxy.conf",
      "sed -i 's/3001/3000/' /work/proxy.conf",
      "nginx -s reload",
    ],
    explanation:
      "Ошибка 502 возникала из-за неверного порта upstream. Доступность прокси ещё не означает доступность приложения за ним.",
    inspect: {
      "ss -ltn": "LISTEN 0 128 127.0.0.1:3000\nLISTEN 0 128 0.0.0.0:8080",
      "cat /work/proxy.conf":
        "location / { proxy_pass http://127.0.0.1:3001; }",
      "curl localhost:8080": "HTTP/1.1 502 Bad Gateway",
    },
    fix: "sed -i 's/3001/3000/' /work/proxy.conf",
    success: 'HTTP/1.1 200 OK\n{"service":"app","status":"ok"}',
  },
  {
    id: "config",
    title: "Не тот адрес",
    description:
      "Сервис ищет данные там, где их никогда не было. Помогите ему найти верный путь.",
    category: "Файловая система",
    level: "Начальный",
    minutes: 10,
    icon: "file",
    objective:
      "Исправьте путь DATA_FILE в /work/app.conf на /work/data.csv и запустите python app.py.",
    hints: [
      "Прочитайте конфигурацию и список файлов.",
      "Исправьте old.csv на data.csv в конфигурации.",
    ],
    solution: [
      "cat /work/app.conf",
      "ls",
      "sed -i 's/old.csv/data.csv/' /work/app.conf",
      "python app.py",
    ],
    explanation:
      "Ошибка была в конфигурации, а не в данных. Сверка фактических файлов с настройками часто быстрее, чем изменение кода.",
    inspect: {
      ls: "app.py  app.conf  data.csv",
      "cat /work/app.conf": "DATA_FILE=/work/old.csv",
      "python app.py": "FileNotFoundError: /work/old.csv",
    },
    fix: "sed -i 's/old.csv/data.csv/' /work/app.conf",
    success: "Loaded 120 records. OK",
  },
  {
    id: "process",
    title: "Место уже занято",
    description:
      "Новый процесс не может запуститься: нужный порт занят старым экземпляром.",
    category: "Процессы",
    level: "Средний",
    minutes: 15,
    icon: "activity",
    objective:
      "Найдите старый процесс на порту 8080, завершите его и запустите python server.py.",
    hints: [
      "Используйте ss -ltnp, чтобы найти процесс.",
      "Порт занимает старый процесс с PID 412. Завершите его командой kill 412.",
    ],
    solution: ["ss -ltnp", "ps aux", "kill 412", "python server.py"],
    explanation:
      "Старый процесс удерживал порт. Завершение конкретного PID устраняет конфликт без остановки остальных приложений.",
    inspect: {
      "ss -ltnp": 'LISTEN 127.0.0.1:8080 users:(("old-server",pid=412,fd=3))',
      "ps aux": "student 412 old-server\nstudent 500 bash",
      "python server.py": "OSError: [Errno 98] Address already in use",
    },
    fix: "kill 412",
    success: "Serving on 127.0.0.1:8080",
  },
  {
    id: "logs",
    title: "Следы в журнале",
    description:
      "Обработка данных завершается с ошибкой. Ответ уже есть в логах — осталось его заметить.",
    category: "Логи",
    level: "Средний",
    minutes: 20,
    icon: "activity",
    objective:
      "Найдите неверный разделитель в конфигурации импорта, замените comma на semicolon и повторите python import.py.",
    hints: [
      "Прочитайте tail /work/logs/import.log.",
      "CSV использует точку с запятой, а импорт настроен на запятую.",
    ],
    solution: [
      "tail /work/logs/import.log",
      "cat /work/import.conf",
      "sed -i 's/comma/semicolon/' /work/import.conf",
      "python import.py",
    ],
    explanation:
      "Лог указал на несоответствие формата входных данных. Изменение настройки разделителя позволило импортировать все строки.",
    inspect: {
      "tail /work/logs/import.log":
        "ERROR expected 3 columns, got 1\nINFO input sample: id;name;value",
      "cat /work/import.conf": "delimiter=comma",
      "python import.py": "Import failed: unexpected column count",
    },
    fix: "sed -i 's/comma/semicolon/' /work/import.conf",
    success: "Imported 120 rows. 0 errors.",
  },
];
