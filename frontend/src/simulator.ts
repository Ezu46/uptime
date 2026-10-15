import type { Scenario } from "./scenarios";
export type LabState = { fixed: boolean; applied: boolean };
export function runCommand(
  s: Scenario,
  state: LabState,
  raw: string,
): { output: string; state: LabState } {
  const cmd = raw.trim().replace(/\s+/g, " ");
  const next = { ...state };
  if (cmd === "help")
    return {
      state: next,
      output:
        "Демо-терминал: команды работают только внутри этой симуляции.\n\nДоступные команды:\n" +
        [
          ...Object.keys(s.inspect),
          s.fix,
          ...s.solution,
          "pwd",
          "whoami",
          "clear",
          "help",
        ]
          .filter((x, i, a) => a.indexOf(x) === i)
          .join("\n"),
    };
  if (cmd === "pwd") return { state: next, output: "/work" };
  if (cmd === "whoami") return { state: next, output: "student" };
  if (
    cmd === s.fix ||
    (s.id === "execute" &&
      ["chmod +x /work/backup.sh", "chmod 755 /work/backup.sh"].includes(cmd))
  ) {
    next.fixed = true;
    return { state: next, output: "" };
  }
  const apply = s.solution.at(-1);
  if (cmd === apply && next.fixed) {
    next.applied = true;
    return { state: next, output: s.success };
  }
  if (next.fixed && cmd === "nginx -t")
    return {
      state: next,
      output: "nginx: configuration file /work/nginx.conf test is successful",
    };
  if (next.applied && cmd === "curl localhost:8080")
    return { state: next, output: s.success };
  if (next.fixed && cmd === "ls -l /work/backup.sh")
    return {
      state: next,
      output: "-rwxr--r-- 1 student student 42 Oct 15 09:00 /work/backup.sh",
    };
  if (cmd.startsWith("cat ") && next.fixed && s.inspect[cmd]) {
    const match = s.fix.match(/s\/([^/]+)\/([^/]+)\//);
    if (match)
      return {
        state: next,
        output: s.inspect[cmd].replace(match[1], match[2]),
      };
  }
  if (next.fixed && s.id === "process" && ["ss -ltnp", "ps aux"].includes(cmd))
    return {
      state: next,
      output: next.applied ? s.success : "student 500 bash",
    };
  if (s.inspect[cmd] !== undefined)
    return { state: next, output: s.inspect[cmd] };
  if (cmd === "nginx -s reload")
    return {
      state: next,
      output: "nginx: reload failed — проверьте конфигурацию",
    };
  return {
    state: next,
    output: `Команда не поддерживается в демо: ${cmd}\nВведите help для списка доступных команд.`,
  };
}
