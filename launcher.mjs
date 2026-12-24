import { execFileSync, spawn } from "node:child_process";
import { openSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { normalizeGame } from "./projects.mjs";
mkdirSync("projects", { recursive: true });
const history = "projects/recent.json";
let recent = [];
try {
  recent = JSON.parse(readFileSync(history, "utf8"));
} catch {}
function ask(script, ...args) {
  try {
    return execFileSync("osascript", ["-e", script, ...args], {
      encoding: "utf8",
    }).trim();
  } catch {
    process.exit(0);
  }
}
const choice = ask(
  'on run argv\nset resultList to choose from list argv with title "Video Cutlet" with prompt "開くものを選択" default items {item 1 of argv}\nif resultList is false then return ""\nreturn item 1 of resultList\nend run',
  "プロジェクト一覧",
  ...recent.filter((g) => g !== "demo"),
  "URL を入力",
  "フォルダを選択",
  "デモ",
);
if (!choice) process.exit(0);
const picked =
  choice === "デモ"
    ? "demo"
    : choice === "URL を入力"
      ? ask(
          'text returned of (display dialog "ゲームの URL" default answer "http://localhost:5173")',
        )
      : choice === "フォルダを選択"
        ? ask("POSIX path of (choose folder)")
        : choice;
if (!picked) process.exit(0);
if (choice === "URL を入力" && !/^https?:\/\//.test(picked))
  throw Error("http または https の URL を入力してください");
// null はゲームを指定しない起動（プロジェクト一覧）。
const game = choice === "プロジェクト一覧" ? null : normalizeGame(picked);
const log = openSync("projects/server.log", "a");
for (let port = 4173; port < 4273; port++) {
  if (game && /^https?:/.test(game) && Number(new URL(game).port) === port)
    continue;
  const url = "http://127.0.0.1:" + port + "/__studio/";
  const check = async () => {
    try {
      return await (
        await fetch(url + "config", { signal: AbortSignal.timeout(500) })
      ).json();
    } catch (e) {
      return e.cause?.code === "ECONNREFUSED" ? null : {};
    }
  };
  let config = await check();
  if (!config) {
    const child = spawn(
      process.execPath,
      ["server.mjs", "--port", String(port), ...(game ? ["--game", game] : [])],
      { detached: true, stdio: ["ignore", log, log] },
    );
    child.unref();
    for (let n = 0; n < 150 && !config; n++) {
      await delay(200);
      config = await check();
      if (child.exitCode !== null)
        throw Error("projects/server.log を確認してください");
    }
    if (!config) throw Error("起動がタイムアウトしました");
  }
  if (config.api === 1 && config.game === game) {
    if (game)
      writeFileSync(
        history,
        JSON.stringify(
          [game, ...recent.filter((g) => g !== game)].slice(0, 10),
        ),
      );
    execFileSync("open", ["-a", "Google Chrome", url]);
    process.exit(0);
  }
}
throw Error("空きポートがありません");
