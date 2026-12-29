import { utilityProcess } from "electron";

function start(root, port, env) {
  const child = utilityProcess.fork(
    root + "/server.mjs",
    ["--port", String(port)],
    { cwd: root, stdio: "pipe", env: { ...process.env, ...env } },
  );
  return new Promise((done, fail) => {
    let out = "",
      errors = "";
    child.stderr.on("data", (data) => (errors += data));
    child.stdout.on("data", (data) => {
      out += data;
      const url = /^http:\/\/\S+(?=\r?\n)/m.exec(out)?.[0];
      if (url) done({ url, child });
    });
    child.once("exit", (code) =>
      fail(Error(errors || "サーバーが終了しました（" + code + "）")),
    );
  });
}
/** 画面を配るサーバーを別のプロセスで動かす。ポートが使用中なら次を試す。 */
export async function startServer(root, first, env) {
  for (let port = first; ; port++)
    try {
      return await start(root, port, env);
    } catch (error) {
      if (!error.message.includes("EADDRINUSE") || port >= first + 99)
        throw error;
    }
}
