import { BrowserWindow, dialog, session, shell } from "electron";
import { join } from "node:path";

const local = (url) =>
  URL.canParse(url) &&
  ["127.0.0.1", "localhost"].includes(new URL(url).hostname);

export function openWindow({ url, hidden, onKeep }) {
  // マイクなどの許可は、このアプリのサーバーが配る画面にだけ出す。
  session.defaultSession.setPermissionRequestHandler(
    (_, permission, done, details) => done(local(details.requestingUrl)),
  );
  const win = new BrowserWindow({
    width: 1440,
    height: 960,
    show: !hidden,
    backgroundColor: "#0e0f10",
    webPreferences: {
      preload: join(import.meta.dirname, "preload.cjs"),
      // 録画と書き出しは、ほかのアプリの後ろにあっても同じ速さで進める。
      backgroundThrottling: false,
    },
  });
  const outside = (target) => {
    if (/^https?:/.test(target)) void shell.openExternal(target);
  };
  win.webContents.setWindowOpenHandler(({ url: target }) => {
    outside(target);
    return { action: "deny" };
  });
  win.webContents.on("will-navigate", (event) => {
    if (local(event.url) && new URL(event.url).pathname.startsWith("/__studio"))
      return;
    event.preventDefault();
    outside(event.url);
  });
  // Electron は、保存前に閉じるときの確認をブラウザのように自動では出さない。
  win.webContents.on("will-prevent-unload", (event) => {
    const leave = dialog.showMessageBoxSync(win, {
      message: "処理中か、保存されていない変更があります。閉じますか？",
      buttons: ["戻る", "閉じる"],
      cancelId: 0,
    });
    if (leave) event.preventDefault();
    else onKeep();
  });
  void win.loadURL(url);
  return win;
}
