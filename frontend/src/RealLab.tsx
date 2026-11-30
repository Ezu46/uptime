import { useCallback, useEffect, useRef, useState } from "react";
import { Terminal as XTerminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Eye,
  EyeOff,
  Lightbulb,
  Play,
  RotateCcw,
  Square,
  Terminal,
} from "lucide-react";
import type { Scenario } from "./scenarios";
import "@xterm/xterm/css/xterm.css";

type Review = {
  source: "rules" | "ai";
  retryable: boolean;
  text: string | null;
  notice: string;
  evidence: { finalMode?: string; findings: string[]; terminalSession?: { text: string; truncated: boolean } };
};
type Session = { id: string; token: string; expiresAt: number; scenario: string };
const STORAGE = "uptime-local-session-v1";
function savedSession(): Session | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(STORAGE) || "null");
    return v &&
      typeof v.id === "string" &&
      typeof v.token === "string" &&
      typeof v.expiresAt === "number"
      ? v
      : null;
  } catch {
    return null;
  }
}
class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}
async function request<T>(
  path: string,
  method = "GET",
  session?: Session,
  body?: object,
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: {
        "X-Uptime-Request": "1",
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(session ? { Authorization: `Bearer ${session.token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(35000),
    });
  } catch {
    throw new ApiError(
      "Учебный сервер недоступен. Попробуйте переподключиться позже.",
      0,
    );
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || !data)
    throw new ApiError(
      typeof data?.detail === "string"
        ? data.detail
        : "Бэкенд не отвечает. Проверьте запуск API на порту 8000.",
      response.status,
    );
  return data as T;
}

function LiveTerminal({
  session,
  onState,
}: {
  session: Session;
  onState: (message: string) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!container.current) return;
    const term = new XTerminal({
      cursorBlink: true,
      fontSize: 13,
      // Start with an available font so a late web-font load cannot silently
      // change cell widths while Bash is redrawing a command from history.
      fontFamily: "monospace",
      scrollback: 2000,
      theme: {
        background: "#1c2725",
        foreground: "#c2d7c9",
        cursor: "#78c89b",
        selectionBackground: "#426b55",
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(container.current);
    fit.fit();
    const ws = new WebSocket(
      `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/api/sessions/${session.id}/terminal`,
    );
    let disposed = false;
    let ready = false;
    let resizeFrame = 0;
    let sentSize = "";
    const resize = () => {
      cancelAnimationFrame(resizeFrame);
      resizeFrame = requestAnimationFrame(() => {
        if (disposed) return;
        fit.fit();
        const size = `${term.cols}:${term.rows}`;
        if (ready && ws.readyState === WebSocket.OPEN && size !== sentSize) {
          ws.send(JSON.stringify({ type: "resize", cols: term.cols, rows: term.rows }));
          sentSize = size;
        }
      });
    };
    const observer = new ResizeObserver(resize);
    observer.observe(container.current);
    window.addEventListener("resize", resize);
    void document.fonts.load('13px "JetBrains Mono"').then((fonts) => {
      if (disposed || fonts.length === 0) return;
      term.options.fontFamily = '"JetBrains Mono", monospace';
      resize();
    }).catch(() => {
      // Keep the measured system font when the web font is unavailable.
    });
    ws.onopen = () => {
      if (disposed) {
        ws.close();
        return;
      }
      ws.send(JSON.stringify({ token: session.token }));
    };
    ws.onmessage = (e) => {
      if (disposed) return;
      const msg = JSON.parse(e.data);
      if (msg.type === "output") term.write(msg.data);
      if (msg.type === "ready") {
        ready = true;
        onState("Терминал подключён");
        resize();
        term.focus();
      }
      if (msg.type === "error") {
        onState(msg.message);
        term.writeln(`\r\n${msg.message}`);
      }
    };
    ws.onerror = () => {
      if (!disposed) onState("Ошибка подключения. Проверьте бэкенд и Docker.");
    };
    ws.onclose = () => {
      if (!disposed) {
        ready = false;
        onState(
          "Соединение закрыто. Можно переподключиться или завершить среду.",
        );
      }
    };
    const input = term.onData((data) => {
      if (ready && ws.readyState === WebSocket.OPEN)
        ws.send(JSON.stringify({ type: "input", data }));
    });
    return () => {
      disposed = true;
      cancelAnimationFrame(resizeFrame);
      observer.disconnect();
      window.removeEventListener("resize", resize);
      input.dispose();
      if (ws.readyState === WebSocket.OPEN) ws.close();
      term.dispose();
    };
  }, [session, onState]);
  return (
    <div className="live-terminal">
      {/* FitAddon must measure the unpadded area available to terminal cells. */}
      <div
        className="live-terminal-viewport"
        ref={container}
        aria-label="Терминал Linux"
      />
    </div>
  );
}
function SolutionReveal({ scenario }: { scenario: Scenario }) {
  const [revealed, setRevealed] = useState(false);

  return (
    <>
      <h2>Разбор задания</h2>
      {revealed ? (
        <>
          <button className="secondary" onClick={() => setRevealed(false)}>
            <EyeOff size={16} /> Скрыть решение
          </button>
          <h3>Почему это работает</h3>
          <p>{scenario.explanation}</p>
          <div className="solution-code">
            {scenario.solution.map((command) => (
              <code key={command}>{command}</code>
            ))}
          </div>
        </>
      ) : (
        <div className="solution-gate">
          <EyeOff size={24} aria-hidden="true" />
          <h3>Здесь будет готовое решение</h3>
          <p>
            Разбор содержит объяснение причины и последовательность команд.
            Если хотите найти решение самостоятельно, вернитесь к заданию
            или откройте подсказку.
          </p>
          <button className="secondary" onClick={() => setRevealed(true)}>
            <Eye size={16} /> Показать решение
          </button>
        </div>
      )}
    </>
  );
}

export function RealLab({
  scenario: s,
  onComplete,
}: {
  scenario: Scenario;
  onComplete: () => void;
}) {
  const [session, setSession] = useState<Session | null>(savedSession);
  const [review, setReview] = useState<Review | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [health, setHealth] = useState("Проверяем локальный бэкенд…");
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [tab, setTab] = useState("task");
  const [hints, setHints] = useState(0);
  const [result, setResult] = useState<{
    passed: boolean;
    message: string;
  } | null>(null);
  const [connection, setConnection] = useState("Ожидание запуска");
  const [version, setVersion] = useState(0);
  const [now, setNow] = useState(Date.now() / 1000);
  const terminalState = useCallback(
    (message: string) => setConnection(message),
    [],
  );
  const clear = () => {
    try {
      sessionStorage.removeItem(STORAGE);
    } catch {
      /* Storage can be disabled. */
    }
    setSession(null);
    setResult(null);
    setReview(null);
  };
  const refresh = useCallback(async () => {
    try {
      const data = await request<{ ready: boolean; message: string }>(
        "/health",
      );
      setReady(data.ready);
      setHealth(data.message);
    } catch (e) {
      setReady(false);
      setHealth((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void refresh();
    const id = setInterval(() => setNow(Date.now() / 1000), 1000);
    return () => clearInterval(id);
  }, [refresh]);
  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    void request(`/sessions/${session.id}`, "GET", session).catch((e) => {
      if (cancelled) return;
      if ([403, 404].includes(e.status)) {
        clear();
      }
      setError(e.message);
    });
    return () => {
      cancelled = true;
    };
  }, [session]);
  async function start() {
    setBusy(true);
    setError("");
    try {
      const data = await request<Session>("/sessions", "POST", undefined, {
        scenario: s.id,
      });
      setSession(data);
      setResult(null);
      setReview(null);
      setConnection("Подключаем терминал…");
      setHints(0);
      try {
        sessionStorage.setItem(STORAGE, JSON.stringify(data));
      } catch {
        setError(
          "Браузер не сохранил сессию. После обновления страницы дождитесь автоматического удаления среды.",
        );
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function stop() {
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      await request(`/sessions/${session.id}`, "DELETE", session);
      clear();
      setConnection("Среда удалена.");
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) {
        clear();
      } else setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function check() {
    if (!session) return;
    setBusy(true);
    setError("");
    try {
      const data = await request<{ passed: boolean; message: string }>(
        `/sessions/${session.id}/check`,
        "POST",
        session,
      );
      setResult(data);
      setReview(null);
      if (data.passed) onComplete();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function analyze() {
    if (!session) return;
    setBusy(true);
    setReviewing(true);
    setError("");
    try {
      setReview(await request<Review>(`/sessions/${session.id}/review`, "POST", session));
    } catch (e) {
      setError((e as Error).message);
      if (e instanceof ApiError && e.status === 409) setResult(null);
    } finally {
      setBusy(false);
      setReviewing(false);
    }
  }
  const seconds = session
    ? Math.max(0, Math.floor(session.expiresAt - now))
    : 1800;
  const expired = !!session && seconds === 0;
  const wrongScenario = !!session && session.scenario !== s.id;
  return (
    <section className="lab-page">
      <a className="back-link" href="#catalog">
        <ArrowLeft size={16} />К каталогу
      </a>
      <div className="lab-heading">
        <div>
          <div className="eyebrow">НАСТОЯЩИЙ LINUX · ПРАКТИЧЕСКАЯ СРЕДА</div>
          <h1>{s.title}</h1>
        </div>
        <span className="time">
          <Clock3 size={17} />
          {session
            ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")} до удаления среды`
            : "30 минут на сессию"}
        </span>
      </div>
      <div className="lab-notice">
        <Terminal size={18} />
        <span>
          Команды выполняются в изолированном Linux-контейнере на учебном сервере.
          Файлы вашего компьютера в него не подключены.
        </span>
      </div>
      <div className="workspace">
        <div className="task-panel">
          <div className="task-tabs">
            {[
              ["task", "Задание"],
              ["hints", "Подсказки"],
              ["solution", "Разбор"],
            ].map(([id, title]) => (
              <button
                key={id}
                className={tab === id ? "active" : ""}
                onClick={() => setTab(id)}
              >
                {title}
              </button>
            ))}
          </div>
          <div className="task-content">
            {tab === "task" ? (
              <>
                <span className="tag">LINUX / {s.category.toUpperCase()}</span>
                <h2>Что произошло?</h2>
                <p>{s.description}</p>
                <h3>Ваша задача</h3>
                <p>{s.objective}</p>
                <h3>Как проверяем</h3>
                <p>
                  {s.track === "security"
                    ? "Проверяем факты в отчёте, ссылки на источники и сохранность исходных материалов."
                    : "Проверяем результат работы среды и соблюдение ограничений из условия. Текст команды сам по себе не засчитывает решение."}
                </p>
              </>
            ) : tab === "hints" ? (
              <>
                <h2>Небольшая помощь</h2>
                <p>Открывайте подсказки по одной: от направления поиска к конкретным действиям.</p>
                {s.hints.slice(0, hints).map((hint, i) => (
                  <div className="hint" key={hint}>
                    <strong>{i === 0 ? "С чего начать" : `Подсказка ${i + 1}`}</strong>
                    <p>{hint}</p>
                  </div>
                ))}
                {hints < s.hints.length ? (
                  <button
                    className="secondary"
                    onClick={() => setHints((h) => h + 1)}
                  >
                    <Lightbulb size={16} /> Открыть подсказку {hints + 1}
                  </button>
                ) : (
                  <p>Все подсказки открыты.</p>
                )}
              </>
            ) : (
              <SolutionReveal key={`${s.id}:${session?.id || "idle"}`} scenario={s} />
            )}
          </div>
          <div className="check-area">
            <button
              className="primary"
              disabled={busy || !session || expired || wrongScenario}
              onClick={check}
            >
              <CheckCircle2 size={18} />
              {busy ? "Подождите…" : "Проверить решение"}
            </button>
            {result && (
              <p
                className={`result ${result.passed ? "success" : ""}`}
                role="status"
              >
                {result.message}
              </p>
            )}
            {result?.passed && (
              <div className="solution-review">
                <h3>Разбор решения</h3>
                <p>Разберём ход решения и результат проверки. По нажатию кнопки
                  видимые команды и вывод текущей терминальной сессии отправятся
                  провайдеру ИИ. Не вводите в учебный терминал пароли и ключи.</p>
                <button className="secondary" onClick={analyze}
                  disabled={busy || expired || (!!review && !review.retryable)}>
                  {reviewing ? "Разбираем решение…" : review?.retryable ? "Повторить разбор с ИИ" : review ? "Разбор готов" : "Разобрать решение"}
                </button>
                {review && <div role="status">
                  <h4>{review.source === "ai" ? "Комментарий ИИ" : "Разбор по правилам"}</h4>
                  {review.evidence.finalMode && <p>Права файла на момент разбора: <code>{review.evidence.finalMode}</code>.</p>}
                  <ul>{review.evidence.findings.map(f => <li key={f}>{f}</li>)}</ul>
                  {review.text && <p className="ai-comment">{review.text}</p>}
                  {s.id === "execute" && <p>Минимальное исправление исходного файла: <code>chmod u+x /work/backup.sh</code>.
                    Если выставлены лишние права, их можно убрать: <code>chmod 744 /work/backup.sh</code>.</p>}
                  {review.evidence.terminalSession && <details>
                    <summary>Контекст терминала, отправленный на разбор</summary>
                    {review.evidence.terminalSession.truncated && <p>История превысила лимит: отправлен конец сессии, начало пропущено.</p>}
                    <pre className="review-transcript">{review.evidence.terminalSession.text || "История пока пуста."}</pre>
                  </details>}
                  <small>{review.notice} Разбор учитывает проверенные результаты и записанную историю терминала.</small>
                </div>}
              </div>
            )}
            {error && (
              <p className="result" role="alert">
                {error}
              </p>
            )}
            {wrongScenario && <p role="alert">Сейчас запущена другая задача.
              Завершите её кнопкой «Завершить и удалить», затем запустите эту.</p>}
            {expired && (
              <p className="result" role="status">
                Время истекло. Завершите сессию и запустите новую.
              </p>
            )}
          </div>
        </div>
        <div className="terminal-panel real-terminal-panel">
          <div className="terminal-header">
            <span>
              <Terminal size={16} />
              student@uptime <i>/work</i>
            </span>
            {session && (
              <button
                onClick={() => setVersion((v) => v + 1)}
                disabled={busy || expired}
              >
                <RotateCcw size={14} />
                Переподключить
              </button>
            )}
          </div>
          {session && !expired ? (
            <LiveTerminal
              key={`${session.id}-${version}`}
              session={session}
              onState={terminalState}
            />
          ) : (
            <div className="live-empty">
              <ServerIllustration />
              <h2>{expired ? "Сессия завершилась" : "Ваш учебный Linux"}</h2>
              <p>
                {expired
                  ? "Среда доступна 30 минут с момента запуска."
                  : "Запустите среду, чтобы работать с настоящими файлами, правами и командами."}
              </p>
              {!session && (
                <>
                  <p className="health-status" role="status">
                    {health}
                  </p>
                  <button
                    className="primary"
                    disabled={busy || !ready}
                    onClick={start}
                  >
                    <Play size={16} />
                    {busy ? "Создаём среду…" : "Запустить Linux"}
                  </button>
                  <button className="refresh-health" onClick={refresh}>
                    Проверить доступность
                  </button>
                </>
              )}
            </div>
          )}
          <div className="terminal-footer">
            <span>
              <span className="online-dot" />
              {session ? connection : "Одна учебная среда · без сети"}
            </span>
            {session && (
              <button disabled={busy} onClick={stop}>
                <Square size={12} />
                Завершить и удалить
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
function ServerIllustration() {
  return (
    <div className="linux-symbol">
      <Terminal size={42} />
    </div>
  );
}
