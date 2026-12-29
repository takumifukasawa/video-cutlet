import { app, dialog, ipcMain, shell } from "electron";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { setupAppUpdate } from "../updater/index.mjs";
import { setMenu } from "./menu.mjs";
import { startServer } from "./server.mjs";
import { projectsFolder } from "./settings.mjs";
import { openWindow } from "./window.mjs";

// テストと測定用。画面も Dock のアイコンも出さず、使用中のアプリから操作を奪わない。
const hidden = process.env.CUTLET_HIDDEN === "1";
if (hidden && process.platform === "darwin")
  app.setActivationPolicy("prohibited");
// 開発中のアプリとテストが、入れてあるアプリの設定や二重起動の判定と混ざらないようにする。
if (process.env.CUTLET_USER_DATA)
  app.setPath("userData", process.env.CUTLET_USER_DATA);
else if (!app.isPackaged)
  app.setPath("userData", app.getPath("userData") + " Dev");

const root = app.getAppPath();
let win, update;
async function start() {
  const { url, child } = await startServer(
    root,
    Number(process.env.CUTLET_PORT ?? 4173),
    {
      CUTLET_PROJECTS: projectsFolder(),
      ...(app.isPackaged && { CUTLET_PREBUILT: "1" }),
    },
  );
  let quitting = false;
  app.on("will-quit", () => (quitting = true));
  child.once("exit", () => {
    if (quitting) return;
    dialog.showErrorBox(
      "Video Cutlet",
      "内部のサーバーが止まりました。アプリを開き直してください。",
    );
    app.exit(1);
  });
  update = setupAppUpdate({
    electron: { app, dialog, shell },
    config: JSON.parse(readFileSync(join(root, "release.config.json"), "utf8")),
    onState: (state) => win?.webContents.send("update-state", state),
  });
  win = openWindow({ url, hidden, onKeep: () => update.keep() });
  setMenu({ win, update });
  ipcMain.on("update-ask-state", (event) =>
    event.reply("update-state", update.state()),
  );
  ipcMain.on("update-restart", () => update.restart());
}
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(() =>
    start().catch((error) => {
      dialog.showErrorBox("Video Cutlet を起動できませんでした", String(error));
      app.exit(1);
    }),
  );
}
