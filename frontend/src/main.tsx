import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Code2,
  FileText,
  FlaskConical,
  HelpCircle,
  Layers,
  LayoutGrid,
  Lightbulb,
  Menu,
  Network,
  RotateCcw,
  Search,
  Server,
  Terminal,
  Trophy,
  X,
} from "lucide-react";
import { scenarios, type Scenario } from "./scenarios";
import { runCommand, type LabState } from "./simulator";
import "./styles.css";
type Progress = Record<string, { date: string }>;
function readProgress(): Progress {
  try {
    const v = JSON.parse(localStorage.getItem("uptime-progress-v1") || "{}");
    return Object.fromEntries(
      Object.entries(v).filter(
        ([id, val]) =>
          scenarios.some((s) => s.id === id) &&
          val &&
          typeof val === "object" &&
          typeof (val as { date?: unknown }).date === "string",
      ),
    ) as Progress;
  } catch {
    return {};
  }
}
const icons = {
  server: Server,
  file: FileText,
  network: Network,
  activity: Activity,
};
function App() {
  const [page, setPage] = useState(location.hash.slice(1) || "catalog");
  const [progress, setProgress] = useState<Progress>(readProgress);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Все темы");
  const [level, setLevel] = useState("Любая сложность");
  const [status, setStatus] = useState("Все задания");
  const [sort, setSort] = useState("recommended");
  const [menu, setMenu] = useState(false);
  const [help, setHelp] = useState(false);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    const change = () => {
      setPage(location.hash.slice(1) || "catalog");
      setMenu(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("uptime-progress-v1", JSON.stringify(progress));
    } catch {
      setStorageError(true);
    }
  }, [progress]);
  const active = scenarios.find((s) => page === `lab/${s.id}`);
  const count = Object.keys(progress).length;
  const go = (p: string) => {
    location.hash = p;
  };
  const visible = scenarios
    .filter(
      (s) =>
        `${s.title} ${s.description} ${s.category}`
          .toLowerCase()
          .includes(search.toLowerCase()) &&
        (category === "Все темы" || s.category === category) &&
        (level === "Любая сложность" || s.level === level) &&
        (status === "Все задания" ||
          (status === "Решённые" ? !!progress[s.id] : !progress[s.id])),
    )
    .sort((a, b) =>
      sort === "short"
        ? a.minutes - b.minutes
        : sort === "long"
          ? b.minutes - a.minutes
          : 0,
    );
  return (
    <div className="app">
      <aside className={`sidebar ${menu ? "open" : ""}`}>
        <a className="brand" href="#catalog">
          <span className="brand-icon">
            <Activity size={23} />
          </span>
          аптайм<span className="beta">β</span>
        </a>
        <p className="side-label">ПРАКТИКА ДЕЛАЕТ ИНЖЕНЕРА</p>
        <nav aria-label="Основная навигация">
          {[
            { id: "catalog", name: "Каталог заданий", icon: LayoutGrid },
            { id: "path", name: "Маршрут обучения", icon: Layers },
            { id: "progress", name: "Мой прогресс", icon: Activity },
          ].map((n) => (
            <a
              key={n.id}
              href={`#${n.id}`}
              className={
                page === n.id || (active && n.id === "catalog")
                  ? "selected"
                  : ""
              }
            >
              <n.icon size={19} />
              {n.name}
              {n.id === "catalog" && <span className="nav-count">06</span>}
            </a>
          ))}
        </nav>
        <div className="side-course">
          <span className="tiny-icon">
            <Terminal size={18} />
          </span>
          <strong>Сначала — основы.</strong>
          <p>Шаг за шагом от первой команды до найденной причины.</p>
          <a href="#path">
            Открыть маршрут <ArrowRight size={16} />
          </a>
        </div>
        <div className="sidebar-bottom">
          <button onClick={() => setHelp(true)}>
            <HelpCircle size={18} />
            Как это работает
          </button>
          <div className="profile">
            <span className="avatar">СТ</span>
            <div>
              <strong>Студент</strong>
              <small>Локальный профиль</small>
            </div>
            <span className="online-dot" />
          </div>
        </div>
      </aside>
      {menu && (
        <button
          className="backdrop"
          aria-label="Закрыть меню"
          onClick={() => setMenu(false)}
        />
      )}
      <div className="main-shell">
        <header className="topbar">
          <button
            className="mobile-menu icon-button"
            aria-label="Открыть меню"
            onClick={() => setMenu(!menu)}
          >
            <Menu />
          </button>
          <div className="breadcrumb">
            Практикум <ChevronRight size={14} />
            <span>
              {active
                ? "Рабочее пространство"
                : page === "path"
                  ? "Маршрут обучения"
                  : page === "progress"
                    ? "Мой прогресс"
                    : "Каталог заданий"}
            </span>
          </div>
          <span className="demo-badge">
            <span />
            Демо-режим
          </span>
          <button
            className="icon-button"
            aria-label="Справка"
            onClick={() => setHelp(true)}
          >
            <HelpCircle size={19} />
          </button>
        </header>
        <main>
          {storageError && (
            <div className="notice">
              Браузер не разрешает сохранять данные. Прогресс доступен до
              закрытия страницы.
            </div>
          )}
          {active ? (
            <Lab
              key={active.id}
              scenario={active}
              completed={!!progress[active.id]}
              onComplete={() =>
                setProgress((p) => ({
                  ...p,
                  [active.id]: { date: new Date().toISOString() },
                }))
              }
            />
          ) : page === "catalog" ? (
            <>
              <section className="hero">
                <div className="hero-copy">
                  <div className="eyebrow">
                    <span />
                    LINUX · DEVOPS · TROUBLESHOOTING
                  </div>
                  <h1>
                    Меньше теории.
                    <br />
                    Больше <span>«заработало».</span>
                  </h1>
                  <p>
                    Сервер уже сломан. Найдите причину, исправьте её
                    <br className="desktop-break" /> и прокачайте навыки,
                    которые нужны в работе.
                  </p>
                  <button className="primary" onClick={() => go("lab/execute")}>
                    <Terminal size={18} />
                    Попробовать первое задание
                    <ArrowRight size={17} />
                  </button>
                  <small className="hero-note">
                    В браузере. В своём темпе. С правом на ошибку.
                  </small>
                </div>
                <div className="hero-art" aria-hidden="true">
                  <div className="art-grid" />
                  <div className="floating-label">
                    <span className="online-dot" />
                    Система ждёт вашего решения
                  </div>
                  <div className="mini-terminal">
                    <div className="terminal-dots">
                      <i />
                      <i />
                      <i />
                      <span>student@uptime: ~</span>
                    </div>
                    <div className="mini-code">
                      <p>
                        <b>❯</b> ./check.sh
                      </p>
                      <p className="muted-code">
                        Проверяем состояние сервиса...
                      </p>
                      <p>
                        <span className="green">✓</span> Конфигурация корректна
                      </p>
                      <p>
                        <span className="green">✓</span> Сервис отвечает
                      </p>
                      <p className="green">
                        All systems operational
                        <span className="cursor" />
                      </p>
                    </div>
                  </div>
                  <div className="art-caption">
                    <CheckCircle2 size={16} />
                    Понять причину. А не запомнить команду.
                  </div>
                </div>
              </section>
              <div className="stats">
                <Stat icon={Terminal} value="6" label="учебных сценариев" />
                <Stat icon={Clock3} value="10–20 мин" label="на одно задание" />
                <Stat icon={Code2} value="100%" label="практики в демо" />
                <Stat
                  icon={Trophy}
                  value={`${count} / 6`}
                  label="решено вами"
                />
              </div>
              <section className="catalog-section">
                <div className="section-heading">
                  <div>
                    <h2>
                      Выберите свою следующую задачу <span>06</span>
                    </h2>
                    <p>
                      Небольшие неисправности. Настоящая логика диагностики.
                    </p>
                  </div>
                  <a href="#path">
                    Не знаете, с чего начать? <ArrowRight size={15} />
                  </a>
                </div>
                <div className="filters">
                  <label className="search">
                    <Search size={18} />
                    <input
                      aria-label="Поиск заданий"
                      placeholder="Название, тема или навык"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    {search && (
                      <button
                        aria-label="Очистить поиск"
                        onClick={() => setSearch("")}
                      >
                        <X size={15} />
                      </button>
                    )}
                  </label>
                  <select
                    aria-label="Сложность"
                    value={level}
                    onChange={(e) => setLevel(e.target.value)}
                  >
                    <option>Любая сложность</option>
                    <option>Начальный</option>
                    <option>Средний</option>
                  </select>
                  <select
                    aria-label="Статус задания"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option>Все задания</option>
                    <option>Нерешённые</option>
                    <option>Решённые</option>
                  </select>
                </div>
                <div className="category-row">
                  <div className="tabs" role="group" aria-label="Темы">
                    {[
                      "Все темы",
                      "Файловая система",
                      "Веб-серверы",
                      "Сети",
                      "Процессы",
                      "Логи",
                    ].map((c) => (
                      <button
                        key={c}
                        className={category === c ? "active" : ""}
                        onClick={() => setCategory(c)}
                      >
                        {c}
                      </button>
                    ))}
                  </div>
                  <select
                    className="sort"
                    aria-label="Порядок заданий"
                    value={sort}
                    onChange={(e) => setSort(e.target.value)}
                  >
                    <option value="recommended">По порядку</option>
                    <option value="short">Сначала короткие</option>
                    <option value="long">Сначала длинные</option>
                  </select>
                </div>
                <div className="cards">
                  {visible.map((s) => (
                    <ScenarioCard
                      key={s.id}
                      s={s}
                      done={!!progress[s.id]}
                      onOpen={() => go(`lab/${s.id}`)}
                    />
                  ))}
                </div>
                {visible.length === 0 && (
                  <div className="empty">
                    <Search size={30} />
                    <h3>Таких заданий пока нет</h3>
                    <p>Попробуйте другую тему или измените запрос.</p>
                    <button
                      className="secondary"
                      onClick={() => {
                        setSearch("");
                        setCategory("Все темы");
                        setLevel("Любая сложность");
                        setStatus("Все задания");
                      }}
                    >
                      Сбросить фильтры
                    </button>
                  </div>
                )}
              </section>
              <div className="bottom-banner">
                <div className="banner-icon">
                  <Lightbulb />
                </div>
                <div>
                  <strong>Застрять — тоже часть обучения.</strong>
                  <p>
                    В каждом задании есть подсказки и разбор решения.
                    Пользуйтесь ими, когда нужно.
                  </p>
                </div>
                <button className="text-button" onClick={() => setHelp(true)}>
                  Как устроена практика <ArrowRight size={16} />
                </button>
              </div>
            </>
          ) : page === "path" ? (
            <section className="secondary-page">
              <div className="eyebrow">ВАШ ПЕРВЫЙ МАРШРУТ</div>
              <h1>
                От симптома
                <br />к причине.
              </h1>
              <p className="intro">
                Шесть шагов, чтобы освоить привычку проверять гипотезы.
                <br />
                Начните с файлов, затем переходите к сервисам и процессам.
              </p>
              <div className="path-list">
                {scenarios.map((s, i) => (
                  <button key={s.id} onClick={() => go(`lab/${s.id}`)}>
                    <span className={`step ${progress[s.id] ? "done" : ""}`}>
                      {progress[s.id] ? (
                        <Check size={20} />
                      ) : (
                        String(i + 1).padStart(2, "0")
                      )}
                    </span>
                    <div>
                      <small>
                        {s.category} · {s.minutes} мин
                      </small>
                      <h3>{s.title}</h3>
                      <p>{s.description}</p>
                    </div>
                    <ArrowRight size={20} />
                  </button>
                ))}
              </div>
            </section>
          ) : page === "progress" ? (
            <section className="secondary-page">
              <div className="eyebrow">ШАГ ЗА ШАГОМ</div>
              <h1>Ваш прогресс</h1>
              <p className="intro">
                Сохранён в этом браузере. Каждая найденная причина — новый
                навык.
              </p>
              <div className="progress-panel">
                <div className="progress-number">
                  {count}
                  <span> / {scenarios.length}</span>
                </div>
                <div>
                  <h2>
                    {count === 6
                      ? "Маршрут пройден!"
                      : "Всё начинается с одной задачи"}
                  </h2>
                  <p>
                    {count === 6
                      ? "Можно повторить задания и закрепить логику решения."
                      : "Открывайте задания, проверяйте гипотезы, двигайтесь дальше."}
                  </p>
                  <div className="progress-track">
                    <span style={{ width: `${(count / 6) * 100}%` }} />
                  </div>
                </div>
              </div>
              <div className="cards">
                {scenarios
                  .filter((s) => progress[s.id])
                  .map((s) => (
                    <ScenarioCard
                      key={s.id}
                      s={s}
                      done
                      onOpen={() => go(`lab/${s.id}`)}
                    />
                  ))}
              </div>
              {count === 0 && (
                <button className="primary" onClick={() => go("lab/execute")}>
                  Решить первую задачу <ArrowRight size={18} />
                </button>
              )}
            </section>
          ) : (
            <section className="empty">
              <h1>Страница не найдена</h1>
              <a className="primary" href="#catalog">
                Вернуться к заданиям
              </a>
            </section>
          )}
        </main>
        <footer>
          <a className="footer-brand" href="#catalog">
            <Activity size={18} />
            аптайм
          </a>
          <span>Навык приходит с практикой.</span>
          <span className="footer-right">Учебный прототип · 2026</span>
        </footer>
      </div>
      {help && <Help onClose={() => setHelp(false)} />}
    </div>
  );
}
function Stat({
  icon: Icon,
  value,
  label,
}: {
  icon: typeof Terminal;
  value: string;
  label: string;
}) {
  return (
    <div className="stat">
      <Icon size={20} />
      <div>
        <strong>{value}</strong>
        <span>{label}</span>
      </div>
    </div>
  );
}
function ScenarioCard({
  s,
  done,
  onOpen,
}: {
  s: Scenario;
  done: boolean;
  onOpen: () => void;
}) {
  const Icon = icons[s.icon];
  return (
    <article className="scenario-card">
      <div className="card-top">
        <span className={`scenario-icon ${s.icon}`}>
          <Icon size={23} />
        </span>
        <span className={`level ${s.level === "Средний" ? "medium" : ""}`}>
          <i />
          {s.level}
        </span>
      </div>
      <div className="card-category">{s.category}</div>
      <h3>
        <button onClick={onOpen}>{s.title}</button>
      </h3>
      <p>{s.description}</p>
      <div className="card-bottom">
        <span>
          <Clock3 size={14} />
          {s.minutes} мин
        </span>
        <button onClick={onOpen} className={done ? "completed" : ""}>
          {done ? (
            <>
              <CheckCircle2 size={15} />
              Повторить
            </>
          ) : (
            <>
              Решить задачу
              <ArrowRight size={15} />
            </>
          )}
        </button>
      </div>
    </article>
  );
}
function Lab({
  scenario: s,
  completed,
  onComplete,
}: {
  scenario: Scenario;
  completed: boolean;
  onComplete: () => void;
}) {
  const [lab, setLab] = useState<LabState>({ fixed: false, applied: false });
  const [lines, setLines] = useState<string[]>([
    "Аптайм · учебная симуляция Linux",
    "Это демо: команды не выполняются на реальном сервере.",
    "Введите help, чтобы увидеть доступные команды.",
    "",
  ]);
  const [command, setCommand] = useState("");
  const [tab, setTab] = useState("task");
  const [hints, setHints] = useState(0);
  const [result, setResult] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const historyIndex = useRef(-1);
  const output = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    output.current?.scrollTo(0, output.current.scrollHeight);
  }, [lines]);
  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!command.trim()) return;
    const cmd = command.trim();
    setHistory((h) => [...h, cmd]);
    historyIndex.current = -1;
    setCommand("");
    setResult("");
    if (cmd === "clear") {
      setLines([]);
      return;
    }
    const r = runCommand(s, lab, cmd);
    setLab(r.state);
    setLines((l) => [...l, `student@uptime:/work$ ${cmd}`, r.output]);
  }
  function reset() {
    setLab({ fixed: false, applied: false });
    setLines(["Среда симуляции сброшена. Введите help для списка команд."]);
    setResult("");
    setHints(0);
    setHistory([]);
    setCommand("");
    historyIndex.current = -1;
    input.current?.focus();
  }
  return (
    <section className="lab-page">
      <a className="back-link" href="#catalog">
        <ArrowLeft size={16} />К каталогу
      </a>
      <div className="lab-heading">
        <div>
          <div className="eyebrow">
            {s.category.toUpperCase()} · {s.level.toUpperCase()}
          </div>
          <h1>{s.title}</h1>
        </div>
        <span className="time">
          <Clock3 size={17} />
          {s.minutes} минут на практику
        </span>
      </div>
      <div className="lab-notice">
        <FlaskConical size={17} />
        <span>
          Демо-среда: ограниченный набор команд, без реального Linux-сервера.
          Прогресс сохраняется локально.
        </span>
      </div>
      <div className="workspace">
        <div className="task-panel">
          <div className="task-tabs">
            {[
              ["task", "Задание"],
              ["hints", "Подсказки"],
              ["solution", "Разбор"],
            ].map(([id, label]) => (
              <button
                key={id}
                className={tab === id ? "active" : ""}
                onClick={() => setTab(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="task-content">
            {tab === "task" ? (
              <>
                <span className="tag">СЦЕНАРИЙ / {s.id.toUpperCase()}</span>
                <h2>Что произошло?</h2>
                <p>{s.description}</p>
                <h3>Ваша задача</h3>
                <p>{s.objective}</p>
                <div className="tip">
                  <Lightbulb size={18} />
                  <p>
                    Начните с наблюдения. Введите <code>help</code> в терминале,
                    чтобы узнать команды симулятора.
                  </p>
                </div>
                <h3>Критерий успеха</h3>
                <p>
                  Исправление применено, контрольная команда выполнена. Затем
                  нажмите «Проверить решение».
                </p>
              </>
            ) : tab === "hints" ? (
              <>
                <h2>Небольшая помощь</h2>
                <p>
                  Открывайте по одной, чтобы оставить место собственным
                  гипотезам.
                </p>
                {s.hints.slice(0, hints).map((h, i) => (
                  <div className="hint" key={h}>
                    <strong>Подсказка {i + 1}</strong>
                    <p>{h}</p>
                  </div>
                ))}
                {hints < s.hints.length ? (
                  <button
                    className="secondary"
                    onClick={() => setHints((h) => h + 1)}
                  >
                    <Lightbulb size={16} />
                    Открыть подсказку {hints + 1}
                  </button>
                ) : (
                  <p className="subtle">
                    Все подсказки открыты. Полный ответ — во вкладке «Разбор».
                  </p>
                )}
              </>
            ) : (
              <>
                <h2>Почему это работает</h2>
                <p>{s.explanation}</p>
                <h3>Один из путей решения</h3>
                <div className="solution-code">
                  {s.solution.map((c) => (
                    <code key={c}>{c}</code>
                  ))}
                </div>
                <p className="subtle">
                  Попробуйте воспроизвести решение и объяснить назначение
                  каждого шага.
                </p>
              </>
            )}
          </div>
          <div className="check-area">
            <button
              className="primary"
              onClick={() => {
                if (lab.fixed && lab.applied) {
                  onComplete();
                  setResult("Успех! Причина найдена, решение проверено.");
                } else
                  setResult(
                    "Пока не готово. Исправьте причину и выполните контрольную команду из задания.",
                  );
              }}
            >
              <CheckCircle2 size={18} />
              Проверить решение
            </button>
            <p
              className={lab.applied ? "result success" : "result"}
              role="status"
            >
              {result}
            </p>
            {completed && !result && (
              <small className="green">
                Это задание уже есть в вашем прогрессе.
              </small>
            )}
          </div>
        </div>
        <div className="terminal-panel">
          <div className="terminal-header">
            <span>
              <Terminal size={16} />
              student@uptime <i> /work</i>
            </span>
            <button onClick={reset} aria-label="Перезапустить симуляцию">
              <RotateCcw size={15} />
              Заново
            </button>
          </div>
          <div
            className="terminal-output"
            ref={output}
            role="log"
            aria-label="Вывод учебного терминала"
          >
            {lines.map((l, i) => (
              <div
                key={i}
                className={l.startsWith("student@") ? "command-line" : ""}
              >
                {l || "\u00a0"}
              </div>
            ))}
          </div>
          <form onSubmit={submit} className="terminal-input">
            <label htmlFor="command">❯</label>
            <input
              id="command"
              ref={input}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              aria-label="Команда терминала"
              placeholder="Введите команду…"
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "ArrowUp") {
                  e.preventDefault();
                  historyIndex.current = Math.min(
                    historyIndex.current + 1,
                    history.length - 1,
                  );
                  setCommand(
                    history[history.length - 1 - historyIndex.current] || "",
                  );
                }
                if (e.key === "ArrowDown") {
                  e.preventDefault();
                  historyIndex.current = Math.max(historyIndex.current - 1, -1);
                  setCommand(
                    historyIndex.current === -1
                      ? ""
                      : history[history.length - 1 - historyIndex.current] ||
                          "",
                  );
                }
              }}
            />
            <button aria-label="Выполнить команду" type="submit">
              <ArrowRight size={18} />
            </button>
          </form>
          <div className="terminal-footer">
            <span>
              <span className="online-dot" />
              Симулятор готов
            </span>
            <span>↑ ↓ история · Enter выполнить</span>
          </div>
        </div>
      </div>
    </section>
  );
}
function Help({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="help-dialog"
    >
      <button
        className="modal-close icon-button"
        aria-label="Закрыть справку"
        onClick={onClose}
      >
        <X />
      </button>
      <span className="scenario-icon">
        <BookOpen />
      </span>
      <h2>Учитесь искать причину.</h2>
      <p>
        Выберите сценарий, прочитайте условия и исследуйте проблему в
        демо-терминале.
      </p>
      <ol>
        <li>
          Введите <code>help</code> — он покажет доступные команды.
        </li>
        <li>Проверьте гипотезу и исправьте неисправность.</li>
        <li>Выполните контрольную команду и проверьте решение.</li>
      </ol>
      <div className="tip">
        Это локальный прототип. Настоящие серверы не запускаются, регистрация не
        требуется. Результаты хранятся только в этом браузере.
      </div>
      <button className="primary" onClick={onClose}>
        Всё понятно <ArrowRight size={16} />
      </button>
    </dialog>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
