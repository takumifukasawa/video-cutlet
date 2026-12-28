import { app, dialog } from "electron";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const file = () => join(app.getPath("userData"), "settings.json");
function read() {
  try {
    return JSON.parse(readFileSync(file(), "utf8"));
  } catch {
    return {};
  }
}
/** プロジェクトの保存先。開発中はリポジトリの projects/ を使う。 */
export const projectsFolder = () =>
  process.env.CUTLET_PROJECTS ??
  read().projects ??
  join(app.isPackaged ? app.getPath("userData") : app.getAppPath(), "projects");

/** 選び直したら true。いまのプロジェクトは移動しない。 */
export async function chooseProjectsFolder(win) {
  const { filePaths } = await dialog.showOpenDialog(win, {
    message: "プロジェクトを保存するフォルダを選んでください",
    defaultPath: projectsFolder(),
    properties: ["openDirectory", "createDirectory"],
  });
  if (!filePaths[0] || filePaths[0] === projectsFolder()) return false;
  writeFileSync(file(), JSON.stringify({ ...read(), projects: filePaths[0] }));
  return true;
}
