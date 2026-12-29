import { insideGame } from "./projectPaths.mjs";
import express from "express";
import { parseArgs } from "node:util";
import { resolve, join, extname } from "node:path";
import {
  constants,
  copyFile,
  mkdir,
  readFile,
  realpath,
  unlink,
} from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import {
  createProject,
  folder,
  gameId,
  gameTitle,
  isUrl,
  listProjects,
  normalizeGame,
  projectsRoot,
  readProject,
  saveProject,
  validId,
  writeSafe,
  writeStream,
} from "./projects.mjs";
import { projectActions } from "./projectActions.mjs";
import { peaks } from "./peaks.mjs";
import { inTurn, revision } from "./revisions.mjs";

const args = parseArgs({
  options: Object.fromEntries(
    ["game", "port", "project", "selector", "stage"].map((k) => [
      k,
      { type: "string" },
    ]),
  ),
}).values;
const base = "/__studio",
  port = Number(args.port ?? 4173);
await mkdir(projectsRoot, { recursive: true });

/** 起動時の引数で開くプロジェクト。--game も --project も無ければ一覧を開く。 */
async function initialProject() {
  if (!args.game && !args.project) return null;
  const id = args.project ?? gameId(args.game);
  if (!validId(id)) throw Error("Invalid project");
  const old = await readProject(id);
  const game = args.game ? normalizeGame(args.game) : (old?.game ?? null);
  if (args.game && !isUrl(game)) await realpath(game);
  const project = {
    id,
    title: old?.title ?? (args.project ? id : gameTitle(game)),
    game,
    selector: args.selector ?? old?.selector ?? "canvas",
    stage: args.stage ?? old?.stage ?? "stage",
  };
  if (samePort(game, port))
    throw Error("ゲームと別のポートを --port で指定してください");
  await saveProject(project);
  return project;
}
function samePort(game, port) {
  if (!isUrl(game)) return false;
  const url = new URL(game);
  return (
    ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) &&
    Number(url.port) === port
  );
}
const initial = await initialProject();
if (!process.env.CUTLET_PREBUILT)
  await (await import("vite")).build({ logLevel: "error" });

const preferencesFile = join(projectsRoot, "preferences.json");
async function readPreferences() {
  try {
    return JSON.parse(await readFile(preferencesFile, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}
const versions = new Map();
/** 保存形式が上がるときは元のファイルを残し、古い画面からの上書きは断る。 */
async function acceptVersion(id, body) {
  const file = join(folder(id), "project.json"),
    next = JSON.parse(body.toString()).version ?? 0;
  if (!versions.has(id)) {
    const old = await readFile(file, "utf8").catch((error) => {
      if (error.code === "ENOENT") return null;
      throw error;
    });
    versions.set(id, old === null ? next : (JSON.parse(old).version ?? 0));
  }
  const current = versions.get(id);
  if (next < current) return false;
  if (next > current) {
    await copyFile(
      file,
      join(folder(id), "project.v" + current + ".json"),
      constants.COPYFILE_EXCL,
    ).catch((error) => {
      if (error.code !== "EEXIST") throw error;
    });
    versions.set(id, next);
  }
  return true;
}
const data = express.Router({ mergeParams: true });
data.use(async (req, res, next) => {
  if (
    !/^\/(project\.json|takes\/[a-f0-9-]+\.(?:mp4|audio|peaks)|assets\/[a-f0-9-]+)$/.test(
      req.path,
    ) ||
    !(await readProject(req.params.id))
  )
    return res.sendStatus(404);
  res.set("Cache-Control", "no-store");
  next();
});
data.put(
  "/project.json",
  express.raw({ type: () => true, limit: "512mb" }),
  async (req, res) => {
    const { id } = req.params;
    // 送信の途中でページが閉じると、本文が無いまま届く。
    if (!Buffer.isBuffer(req.body)) return res.sendStatus(400);
    const file = join(folder(id), "project.json");
    await inTurn(file, async () => {
      if (!(await acceptVersion(id, req.body))) return res.sendStatus(409);
      const seen = req.headers["x-revision"];
      if (seen && seen !== (await revision(file))) return res.sendStatus(412);
      await writeSafe(file, req.body);
      res.set("X-Revision", await revision(file)).sendStatus(204);
    });
  },
);
// 静的配信は大きさを調べてから開くため、その間に保存されると途中で切れる。一度に読んで返す。
data.get("/project.json", async (req, res) => {
  const file = join(folder(req.params.id), "project.json");
  // 読む前に調べる。間に保存されたら、次の保存が断られるだけで上書きはしない。
  res.set("X-Revision", await revision(file));
  const body = await readFile(file).catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!body) return res.sendStatus(404);
  res.type("json").send(body);
});
data.use(peaks);
// 素材は数 GB になるため、メモリに溜めずに書く。
data.put(/.*/, async (req, res) => {
  try {
    await writeStream(join(folder(req.params.id), req.path), req);
  } catch (error) {
    if (req.destroyed && !req.complete) return;
    if (error.code !== "ENOSPC") throw error;
    return res.sendStatus(507);
  }
  res.sendStatus(204);
});
data.delete(/^\/takes\//, async (req, res) => {
  await unlink(join(folder(req.params.id), req.path));
  res.sendStatus(204);
});
data.use((req, res, next) =>
  express.static(folder(req.params.id), { etag: false, lastModified: false })(
    req,
    res,
    next,
  ),
);
data.use((_, res) => res.sendStatus(404));

const script = "<script>" + (await readFile("inject.js", "utf8")) + "</script>";
function html(res, s) {
  res
    .type("html")
    .send(
      /<head\b[^>]*>/i.test(s)
        ? s.replace(/<head\b[^>]*>/i, (m) => m + script)
        : script + s,
    );
}
/** 録画には同一オリジンが要るため、ゲームごとに別のポートで開く。 */
function studio(game, origin, defaultId) {
  const target = isUrl(game) ? new URL(game) : null;
  const app = express();
  // 待ち受けるのは 127.0.0.1 だけ。ほかの名前を断るのは、外のサイトが自分の名前をこの PC に向けて読むのを防ぐため。
  const hosts = [new URL(origin).host, "localhost:" + new URL(origin).port];
  app.use((req, res, next) => {
    if (
      !hosts.includes(req.headers.host) ||
      req.headers["sec-fetch-site"] === "cross-site" ||
      (req.method !== "GET" &&
        req.headers.origin !== "http://" + req.headers.host)
    )
      return res.sendStatus(403);
    next();
  });
  app.put(
    base + "/preferences",
    express.json({ limit: "1kb" }),
    async (req, res) => {
      const { theme, language } = req.body ?? {};
      if (
        !["steel", "copper"].includes(theme) ||
        !["ja", "en"].includes(language)
      )
        return res.sendStatus(400);
      await writeSafe(preferencesFile, JSON.stringify({ theme, language }));
      res.sendStatus(204);
    },
  );

  app.get(base + "/preferences", async (_, res) =>
    res.set("Cache-Control", "no-store").json(await readPreferences()),
  );
  app.get(base + "/config", async (req, res) => {
    const id = req.query.project ?? defaultId;
    const project = id ? await readProject(String(id)) : null;
    if (id && !project) return res.sendStatus(404);
    res.set("Cache-Control", "no-store").json({
      // ランチャーが、更新前から動いているサーバーを再利用しないための印。
      api: 1,
      preferences: await readPreferences(),
      game,
      ...(project && {
        name: project.id,
        title: project.title,
        game: project.game,
        selector: project.selector,
        stage: project.stage,
        path: target ? target.pathname + target.search : "/",
      }),
    });
  });
  app.get(base + "/projects", async (_, res) =>
    res.set("Cache-Control", "no-store").json(await listProjects()),
  );
  app.post(
    base + "/projects",
    express.json({ limit: "8kb" }),
    async (req, res) => {
      const result = await createProject(req.body);
      res.status(result.error ? 400 : 201).json(result);
    },
  );
  app.use(base + "/projects/:id/data", data);
  app.use(base + "/projects", projectActions);
  app.get(base + "/", async (req, res, next) => {
    const id = req.query.project ?? defaultId;
    const project = id ? await readProject(String(id)) : null;
    if (!project) return res.redirect(base + "/projects.html");
    if (project.game && project.game !== game)
      return res.redirect(
        (await openGame(project.game, project.id)) +
          base +
          "/?project=" +
          encodeURIComponent(project.id),
      );
    next();
  });
  app.use(base, express.static("dist"), (_, res) => res.sendStatus(404));
  if (target)
    app.use((req, res) => {
      const headers = { ...req.headers, host: target.host };
      for (const h of [
        "accept-encoding",
        "if-none-match",
        "if-modified-since",
        "cookie",
        "authorization",
      ])
        delete headers[h];
      const p = (target.protocol === "https:" ? https : http).request(
        target.origin,
        { path: req.url, method: req.method, headers },
        (r) => {
          res.status(r.statusCode);
          for (const [k, v] of Object.entries(r.headers))
            if (
              ![
                "set-cookie",
                "content-security-policy",
                "x-frame-options",
                "strict-transport-security",
                "content-length",
                "transfer-encoding",
                "connection",
              ].includes(k)
            )
              res.set(k, v);
          if (!r.headers["content-type"]?.includes("text/html"))
            return r.pipe(res);
          let s = "";
          r.setEncoding("utf8")
            .on("data", (d) => (s += d))
            .on("end", () => html(res, s));
        },
      );
      p.on("error", () => res.sendStatus(502));
      req.pipe(p);
    });
  else if (game) {
    app.get(/.*/, async (req, res, next) => {
      // フォルダが後から移動しても、編集は続けられるようにする。
      const root = await realpath(game).catch(() => null);
      if (!root) return res.sendStatus(404);
      const path = decodeURIComponent(req.path);
      const file = resolve(
        root,
        "." + path + (path.endsWith("/") ? "index.html" : ""),
      );
      if (extname(file) !== ".html") return next();
      const actual = await realpath(file).catch(() => null);
      if (!actual || !insideGame(root, actual)) return res.sendStatus(404);
      html(res, await readFile(actual, "utf8"));
    });
    app.use(express.static(game));
  }
  return app;
}
const origins = new Map();
function listen(game, port, id) {
  const origin = "http://127.0.0.1:" + port;
  return new Promise((done, fail) =>
    http
      .createServer(studio(game, origin, id))
      .once("error", fail)
      .listen(port, "127.0.0.1", () => done(origin)),
  );
}
async function findPort(game, id) {
  for (let n = port + 1; n < port + 100; n++) {
    if (samePort(game, n)) continue;
    try {
      return await listen(game, n, id);
    } catch (error) {
      if (error.code !== "EADDRINUSE") throw error;
    }
  }
  throw Error("空きポートがありません");
}
function openGame(game, id) {
  if (!origins.has(game))
    origins.set(
      game,
      findPort(game, id).catch((error) => {
        origins.delete(game);
        throw error;
      }),
    );
  return origins.get(game);
}
const origin = await listen(initial?.game ?? null, port, initial?.id);
origins.set(initial?.game ?? null, origin);
console.log(origin + base + "/");
