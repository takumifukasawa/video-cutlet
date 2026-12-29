import { folderTitle, validProjectId } from "./projectPaths.mjs";
import { join, resolve, isAbsolute } from "node:path";
import {
  mkdir,
  readFile,
  readdir,
  writeFile,
  rename,
  rm,
  stat,
} from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";

export const projectsRoot = resolve(process.env.CUTLET_PROJECTS ?? "projects");
const defaults = { game: null, selector: "canvas", stage: "stage" };
export const isUrl = (game) => /^https?:\/\//.test(game ?? "");
export const validId = (id) => validProjectId(id);
export const folder = (id) => join(projectsRoot, id);
export const normalizeGame = (game) =>
  !game || game === "demo" || isUrl(game) ? game || null : resolve(game);
export const gameId = (game) =>
  (isUrl(game) ? new URL(game).host : resolve(game)).replace(/[^\w-]/g, "_");
export const gameTitle = (game) =>
  game === "demo"
    ? "デモ"
    : isUrl(game)
      ? new URL(game).host
      : folderTitle(game);

export async function writeSafe(file, data) {
  const tmp = file + "." + crypto.randomUUID();
  await writeFile(tmp, data);
  await rename(tmp, file);
}
/** 受け取りながら書く。途中で切れたら何も残さない。 */
export async function writeStream(file, stream) {
  const tmp = file + "." + crypto.randomUUID();
  try {
    await pipeline(stream, createWriteStream(tmp));
    await rename(tmp, file);
  } catch (error) {
    await rm(tmp, { force: true });
    throw error;
  }
}
async function json(file) {
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}
/** 無ければ null。meta.json の無い以前の保存フォルダは名前だけで開く。 */
export async function readProject(id) {
  if (!validId(id)) return null;
  const meta = await json(join(folder(id), "meta.json"));
  if (meta) return { id, ...defaults, ...meta };
  if (!(await stat(join(folder(id), "project.json")).catch(() => null)))
    return null;
  return id === gameId("demo")
    ? { id, ...defaults, title: gameTitle("demo"), game: "demo" }
    : { id, ...defaults, title: id };
}
export async function saveProject({ id, title, game, selector, stage }) {
  for (const dir of ["takes", "assets"])
    await mkdir(join(folder(id), dir), { recursive: true });
  await writeSafe(
    join(folder(id), "meta.json"),
    JSON.stringify({ title, game, selector, stage }),
  );
}
/** 使えない名前なら空文字。 */
export function parseTitle(value) {
  const title = typeof value === "string" ? value.trim() : "";
  return title.length > 80 ? "" : title;
}
// 削除したプロジェクトを開いたままのタブが、同じ ID の新しいプロジェクトへ書き込まないようにする。
const retired = new Set();
export const retire = (id) => retired.add(id);
/** 名前から ID を決め、空のフォルダを作る。 */
export async function newFolder(title) {
  const stem =
    Array.from(title.normalize("NFC").replace(/[^\p{L}\p{N}_-]+/gu, "_"))
      .slice(0, 60)
      .join("") || "project";
  await mkdir(projectsRoot, { recursive: true });
  for (let n = 1; ; n++) {
    const id = n === 1 ? stem : stem + "-" + n;
    if (retired.has(id) || !validId(id)) continue;
    try {
      await mkdir(folder(id));
      return id;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  }
}
/** 入力の誤りは { error } を返す。 */
export async function createProject(body) {
  const title = parseTitle(body?.title);
  if (!title) return { error: "title" };
  let game = null;
  if (body.game != null) {
    if (typeof body.game !== "string") return { error: "game" };
    if (body.game === "demo") game = "demo";
    else if (isUrl(body.game)) {
      if (!URL.canParse(body.game)) return { error: "game" };
      game = body.game;
    } else {
      const info = isAbsolute(body.game)
        ? await stat(body.game).catch(() => null)
        : null;
      if (!info?.isDirectory()) return { error: "game" };
      game = normalizeGame(body.game);
    }
  }
  const id = await newFolder(title);
  await saveProject({ ...defaults, id, title, game });
  return { id };
}
export async function listProjects() {
  const list = [];
  for (const entry of await readdir(projectsRoot, { withFileTypes: true })) {
    // 以前のテストが projects/ の直下に残したフォルダは表示しない。
    if (!entry.isDirectory() || /^test-\d{13}$/.test(entry.name)) continue;
    const id = entry.name;
    try {
      const project = await readProject(id);
      if (!project) continue;
      const file = join(folder(id), "project.json");
      const saved =
        (await stat(file).catch(() => null)) ??
        (await stat(join(folder(id), "meta.json")));
      const data = await json(file);
      list.push({
        id,
        title: project.title,
        game: project.game,
        updated: saved.mtimeMs,
        takes: data?.takes?.length ?? 0,
        thumb: data?.takes?.find((t) => t.thumb)?.thumb ?? "",
      });
    } catch (error) {
      // 1 件が壊れていても他のプロジェクトは開けるようにする。
      console.error(id, error);
      list.push({
        id,
        title: id,
        game: null,
        updated: 0,
        takes: 0,
        thumb: "",
        broken: true,
      });
    }
  }
  return list.sort((a, b) => b.updated - a.updated);
}
