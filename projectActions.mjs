import { constants, cp, readFile, rm, stat } from "node:fs/promises";
import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import express from "express";
import {
  folder,
  newFolder,
  parseTitle,
  readProject,
  retire,
  saveProject,
  validId,
  writeSafe,
} from "./projects.mjs";

const run = promisify(execFile);
// macOS 14 以降に付属する、Finder のゴミ箱へ移すコマンド。テストでは差し替える。
const trash = process.env.CUTLET_TRASH ?? "/usr/bin/trash";

/** 名前だけを変える。ID と保存フォルダは変えない。 */
async function renameProject(project, title) {
  await saveProject({ ...project, title });
  return { id: project.id };
}
/** 素材ごと複製する。APFS では複製した時点の素材はディスクを追加で使わない。 */
async function copyProject(project, title) {
  const from = folder(project.id);
  // 素材より先に読む。複製中に追加された素材を参照しないようにする。
  const data = await readFile(join(from, "project.json")).catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  const id = await newFolder(title);
  try {
    for (const dir of ["takes", "assets"])
      await cp(join(from, dir), join(folder(id), dir), {
        recursive: true,
        mode: constants.COPYFILE_FICLONE,
      }).catch((error) => {
        if (error.code !== "ENOENT") throw error;
      });
    if (data) await writeSafe(join(folder(id), "project.json"), data);
    // 一覧には meta.json か project.json があるものだけが出る。
    await saveProject({ ...project, id, title });
  } catch (error) {
    await rm(folder(id), { recursive: true, force: true });
    throw error;
  }
  return { id };
}
/** 保存データが壊れていて readProject で読めないものも対象にする。 */
async function isProject(id) {
  if (!validId(id)) return false;
  for (const name of ["meta.json", "project.json"])
    if (await stat(join(folder(id), name)).catch(() => null)) return true;
  return false;
}

export const projectActions = express.Router();
const edit = (action) => [
  express.json({ limit: "8kb" }),
  async (req, res) => {
    const project = await readProject(req.params.id);
    if (!project) return res.sendStatus(404);
    const title = parseTitle(req.body?.title);
    if (!title) return res.status(400).json({ error: "title" });
    res.json(await action(project, title));
  },
];
projectActions.patch("/:id", ...edit(renameProject));
projectActions.post("/:id/copy", ...edit(copyProject));
projectActions.delete("/:id", async (req, res) => {
  const { id } = req.params;
  if (!(await isProject(id))) return res.sendStatus(404);
  // -s が無いと、移せなくても成功として終わる。
  await run(trash, ["-s", folder(id)]);
  retire(id);
  res.sendStatus(204);
});
