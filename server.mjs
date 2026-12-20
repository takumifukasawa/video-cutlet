import express from "express";
import { parseArgs } from "node:util";
import { resolve, join, extname } from "node:path";
import { mkdir, readFile, writeFile, rename, unlink } from "node:fs/promises";
import http from "node:http";
import https from "node:https";

const {
  game = "demo",
  port = "4173",
  project,
  selector = "canvas",
  stage = "stage",
} = parseArgs({
  options: Object.fromEntries(
    ["game", "port", "project", "selector", "stage"].map((k) => [
      k,
      { type: "string" },
    ]),
  ),
}).values;
const target = /^https?:/.test(game) ? new URL(game) : null;
const name = project ?? (target?.host ?? resolve(game)).replace(/[^\w-]/g, "_");
if (!/^[\p{L}\p{N}_-]+$/u.test(name)) throw Error("Invalid project");
if (
  target &&
  ["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) &&
  Number(target.port) === Number(port)
)
  throw Error("ゲームと別のポートを --port で指定してください");
const root = resolve("projects", name),
  base = "/__studio",
  origin = "http://127.0.0.1:" + Number(port);
for (const dir of ["takes", "assets"])
  await mkdir(join(root, dir), { recursive: true });
if (!process.env.CUTLET_PREBUILT)
  await (await import("vite")).build({ logLevel: "error" });
const app = express();
app.use((req, res, next) => {
  if (
    req.headers.host !== new URL(origin).host ||
    req.headers["sec-fetch-site"] === "cross-site" ||
    (req.method !== "GET" && req.headers.origin !== origin)
  )
    return res.sendStatus(403);
  next();
});
const preferencesFile = resolve(
  "projects",
  process.env.CUTLET_TEST_PROFILE ? name : "",
  "preferences.json",
);
async function readPreferences() {
  try {
    return JSON.parse(await readFile(preferencesFile, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return {};
    throw error;
  }
}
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
    const tmp = preferencesFile + "." + crypto.randomUUID();
    await writeFile(tmp, JSON.stringify({ theme, language }));
    await rename(tmp, preferencesFile);
    res.sendStatus(204);
  },
);
app.get(base + "/config", async (_, res) =>
  res.set("Cache-Control", "no-store").json({
    preferences: await readPreferences(),
    game,
    name,
    selector,
    stage,
    path: target ? target.pathname + target.search : "/",
  }),
);
const data = express.Router();
data.use((req, res, next) => {
  if (
    !/^\/(project\.json|takes\/[a-f0-9-]+\.(?:mp4|audio)|assets\/[a-f0-9-]+)$/.test(
      req.path,
    )
  )
    return res.sendStatus(404);
  res.set("Cache-Control", "no-store");
  next();
});
data.put(
  /.*/,
  express.raw({ type: () => true, limit: "512mb" }),
  async (req, res) => {
    const file = join(root, req.path),
      tmp = file + "." + crypto.randomUUID();
    if (req.path === "/project.json") JSON.parse(req.body.toString());
    await writeFile(tmp, req.body);
    await rename(tmp, file);
    res.sendStatus(204);
  },
);
data.delete(/^\/takes\//, async (req, res) => {
  await unlink(join(root, req.path));
  res.sendStatus(204);
});
data.use(express.static(root, { etag: false, lastModified: false }), (_, res) =>
  res.sendStatus(404),
);
app.use(base + "/data", data);
app.use(base, express.static("dist"), (_, res) => res.sendStatus(404));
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
else {
  const folder = await import("node:fs/promises").then((fs) =>
    fs.realpath(game),
  );
  app.get(/.*/, async (req, res, next) => {
    const path = decodeURIComponent(req.path);
    const file = resolve(
      folder,
      "." + path + (path.endsWith("/") ? "index.html" : ""),
    );
    if (extname(file) !== ".html") return next();
    const { realpath } = await import("node:fs/promises");
    const actual = await realpath(file).catch(() => null);
    if (!actual?.startsWith(folder + "/")) return res.sendStatus(404);
    html(res, await readFile(actual, "utf8"));
  });
  app.use(express.static(folder));
}
app.listen(Number(port), "127.0.0.1", () => console.log(origin + base + "/"));
