import { app, Menu, shell } from "electron";
import { chooseProjectsFolder, projectsFolder } from "./settings.mjs";

export function setMenu({ win, update }) {
  /** ブラウザでは localhost の名前で開く。 */
  const openBrowser = () => {
    const url = new URL(win.webContents.getURL());
    url.hostname = "localhost";
    void shell.openExternal(url.href);
  };
  Menu.setApplicationMenu(
    Menu.buildFromTemplate([
      {
        label: app.name,
        submenu: [
          { role: "about", label: app.name + " について" },
          { label: "新しいアプリを確認…", click: () => update.ask() },
          { type: "separator" },
          ...(process.platform === "darwin"
            ? [
                { role: "hide", label: app.name + " を隠す" },
                { role: "hideOthers", label: "ほかを隠す" },
                { type: "separator" },
              ]
            : []),
          { role: "quit", label: app.name + " を終了" },
        ],
      },
      {
        label: "ファイル",
        submenu: [
          { label: "ブラウザで開く", click: openBrowser },
          { type: "separator" },
          {
            label: "プロジェクトの保存先を Finder で開く",
            click: () => void shell.openPath(projectsFolder()),
          },
          {
            label: "プロジェクトの保存先を変える…",
            click: async () => {
              if (!(await chooseProjectsFolder(win))) return;
              app.relaunch();
              app.quit();
            },
          },
          { type: "separator" },
          { role: "close", label: "ウィンドウを閉じる" },
        ],
      },
      {
        // 取り消しは、編集画面が受け取らなかったとき（文字の入力中など）だけここに届く。
        label: "編集",
        submenu: [
          { role: "undo", label: "取り消す" },
          { role: "redo", label: "やり直す" },
          { type: "separator" },
          { role: "cut", label: "カット" },
          { role: "copy", label: "コピー" },
          { role: "paste", label: "ペースト" },
          { role: "selectAll", label: "すべてを選択" },
        ],
      },
      {
        label: "表示",
        submenu: [
          { role: "reload", label: "再読み込み" },
          { role: "toggleDevTools", label: "開発者ツール" },
          { role: "togglefullscreen", label: "フルスクリーン" },
        ],
      },
      { role: "windowMenu", label: "ウィンドウ" },
    ]),
  );
}
