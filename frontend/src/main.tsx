import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Activity,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Code2,
  FileText,
  HelpCircle,
  Layers,
  LayoutGrid,
  Lightbulb,
  Menu,
  Network,
  Search,
  Shield,
  Server,
  Terminal,
  Trophy,
  X,
} from "lucide-react";
import { scenarios, scenariosForTrack, type Scenario } from "./scenarios";
import "./styles.css";
import { Recovery } from "./Recovery";
import { ThemeToggle } from "./ThemeToggle";
import { Account, accountRequest, type AccountData } from "./Account";
const RealLab = React.lazy(() =>
  import("./RealLab").then((module) => ({ default: module.RealLab })),
);
type Progress = Record<string, { date: string }>;
const icons = {
  server: Server,
  file: FileText,
  network: Network,
  activity: Activity,
};
function App() {
  const [page, setPage] = useState(location.hash.slice(1) || "catalog");
  const [account, setAccount] = useState<AccountData | null>(null);
  const [accountLoading, setAccountLoading] = useState(true);
  const progress: Progress = account?.progress || {};
  const [accountError, setAccountError] = useState("");
  async function refreshAccount() {
    try { setAccount(await accountRequest()); setAccountError(""); }
    catch (e) { if ((e as {status?:number}).status === 401) setAccount(null); else setAccountError("Не удалось загрузить профиль. Проверьте соединение и обновите страницу."); }
    finally { setAccountLoading(false); }
  }
  useEffect(() => { void refreshAccount(); const focus = () => void refreshAccount(); window.addEventListener("focus", focus); return () => window.removeEventListener("focus", focus); }, []);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("Все темы");
  const [level, setLevel] = useState("Любая сложность");
  const [status, setStatus] = useState("Все задания");
  const [sort, setSort] = useState("recommended");
  const [menu, setMenu] = useState(false);
  const [help, setHelp] = useState(false);
  useEffect(() => {
    const change = () => {
      setPage(location.hash.slice(1) || "catalog");
      setMenu(false);
      setCategory("Все темы");
      setSearch("");
      setLevel("Любая сложность");
      setStatus("Все задания");
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  const active = scenarios.find((s) => page === `lab/${s.id}`);
  const count = Object.keys(progress).length;
  const go = (p: string) => {
    location.hash = p;
  };
  const security = page === "security";
  const catalogScenarios = scenariosForTrack(security ? "security" : "catalog");
  const catalogCount = catalogScenarios.filter(s => progress[s.id]).length;
  const visible = catalogScenarios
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
            { id: "catalog", name: "Linux и DevOps", icon: LayoutGrid },
            { id: "security", name: "Расследование инцидентов", icon: Shield },
            { id: "path", name: "Маршрут обучения", icon: Layers },
            { id: "progress", name: "Мой прогресс", icon: Activity },
            { id: "profile", name: "Мой профиль", icon: Trophy },
          ].map((n) => (
            <a
              key={n.id}
              href={`#${n.id}`}
              className={
                page === n.id || (active && n.id === (active.track === "security" ? "security" : "catalog"))
                  ? "selected"
                  : ""
              }
            >
              <n.icon size={19} />
              {n.name}
              {n.id === "catalog" && <span className="nav-count">{String(scenariosForTrack("catalog").length).padStart(2, "0")}</span>}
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
          <a href="#profile" className="profile">
            <span className="avatar">{account?.user.name.slice(0,2).toUpperCase() || "?"}</span>
            <div>
              <strong>{account?.user.name || "Гость"}</strong>
              <small>{account ? "Прогресс сохранён" : "Войти в профиль"}</small>
            </div>
            <span className="online-dot" />
          </a>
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
                    : page === "profile" ? "Мой профиль" : security ? "Расследование инцидентов" : "Linux и DevOps"}
            </span>
          </div>
          <span className="prototype-badge">
            <span />
            Учебный прототип
          </span>
          <ThemeToggle />
          <button
            className="icon-button"
            aria-label="Справка"
            onClick={() => setHelp(true)}
          >
            <HelpCircle size={19} />
          </button>
        </header>
        <main>
          {accountError && <div role="alert" className="notice">{accountError}</div>}
          {["forgot-password", "reset-password", "verify-email"].includes(page.split("?")[0]) ? (
            <Recovery key={page} page={page} />
          ) : page === "profile" || (active && !account) ? (
            accountLoading ? <p className="notice">Загружаем профиль…</p> : <Account key={account?.user.id || "guest"} data={account} onChange={setAccount} />
          ) : active ? (
            <Lab key={`${account?.user.id}/${active.id}`} scenario={active} completed={!!progress[active.id]} onComplete={() => void refreshAccount()} />
          ) : page === "catalog" || security ? (
            <>
              <section className="hero">
                <div className="hero-copy">
                  <div className="eyebrow">
                    <span />
                    {security ? "ИНФОРМАЦИОННАЯ БЕЗОПАСНОСТЬ · ЭКСПЕРТИЗА" : "LINUX · DEVOPS · TROUBLESHOOTING"}
                  </div>
                  <h1>
                    {security ? <>Найдите следы.<br /><span>Обоснуйте выводы.</span></> : <>Меньше теории.<br />Больше <span>«заработало».</span></>}
                  </h1>
                  <p>
                    {security ? "Исследуйте журналы и копии файлов, восстановите события и подготовьте отчёт со ссылками на доказательства. Все материалы учебные." : "Сервер уже сломан. Найдите причину, исправьте её и прокачайте навыки, которые нужны в работе."}
                  </p>
                  <button className="primary" onClick={() => go(security ? "lab/ir-ssh" : "lab/execute")}>
                    <Terminal size={18} />
                    Попробовать первое задание
                    <ArrowRight size={17} />
                  </button>
                  <small className="hero-note">
                    В браузере. В своём темпе. С правом на ошибку.
                  </small>
                </div>
                {security ? (
                  <div className="incident-method">
                    <Shield size={36} />
                    <h2>От следа к выводу</h2>
                    <ol>
                      <li>Сохранить исходные материалы</li>
                      <li>Сопоставить события и время</li>
                      <li>Указать источник каждого факта</li>
                      <li>Отделить факты от предположений</li>
                    </ol>
                    <p>Linux-терминал, проверка отчёта и разбор с ИИ.</p>
                  </div>
                ) : <div className="hero-art" aria-hidden="true">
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
                </div>}
              </section>
              <div className="stats">
                <Stat icon={Terminal} value={String(catalogScenarios.length)} label="учебных сценариев" />
                <Stat icon={Clock3} value="10–20 мин" label="на одно задание" />
                <Stat icon={Code2} value="100%" label="практики" />
                <Stat
                  icon={Trophy}
                  value={`${catalogCount} / ${catalogScenarios.length}`}
                  label="решено вами"
                />
              </div>
              <section className="catalog-section">
                <div className="section-heading">
                  <div>
                    <h2>
                      {security ? "Учебные расследования" : "Выберите свою следующую задачу"} <span>{String(catalogScenarios.length).padStart(2, "0")}</span>
                    </h2>
                    <p>
                      {security ? "Отчёт проверяется по фактам, источникам и сохранности материалов." : "Небольшие неисправности. Настоящая логика диагностики."}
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
                    {["Все темы", ...new Set(catalogScenarios.map(s => s.category))].map((c) => (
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
                Диагностика Linux и исследование цифровых следов.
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
                {account ? "Прогресс сохранён в вашем аккаунте. Каждая найденная причина — новый навык." : "Войдите в профиль, чтобы увидеть сохранённые результаты."}
              </p>
              <div className="progress-panel">
                <div className="progress-number">
                  {count}
                  <span> / {scenarios.length}</span>
                </div>
                <div>
                  <h2>
                    {count === scenarios.length
                      ? "Маршрут пройден!"
                      : "Всё начинается с одной задачи"}
                  </h2>
                  <p>
                    {count === scenarios.length
                      ? "Можно повторить задания и закрепить логику решения."
                      : "Открывайте задания, проверяйте гипотезы, двигайтесь дальше."}
                  </p>
                  <div className="progress-track">
                    <span style={{ width: `${(count / scenarios.length) * 100}%` }} />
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
                <button className="primary" onClick={() => go(security ? "lab/ir-ssh" : "lab/execute")}>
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
      <div className="card-category">
        {s.category}
        <span className="real-badge">Linux в Docker</span>
      </div>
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
function Lab(props: {
  scenario: Scenario;
  completed: boolean;
  onComplete: () => void;
}) {
  return (
    <React.Suspense fallback={<p>Загружаем терминал…</p>}>
      <RealLab scenario={props.scenario} onComplete={props.onComplete} />
    </React.Suspense>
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
        Выберите сценарий, запустите Linux-среду и исследуйте проблему в терминале.
      </p>
      <ol>
        <li>
          Начните с команды из условия. Подсказки доступны на отдельной вкладке.
        </li>
        <li>Проверьте гипотезу и исправьте неисправность.</li>
        <li>Выполните контрольную команду и проверьте решение.</li>
      </ol>
      <div className="tip">
        Все задания выполняются в настоящих Linux-контейнерах. На один аккаунт доступна одна среда. В ИБ-разделе исследуются синтетические материалы инцидентов.
        {" "}Прогресс хранится в вашем аккаунте на сервере.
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
