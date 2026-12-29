import { join } from "node:path";
import { findUpdate } from "./check.mjs";
import { bundleOf, replaceable, replaceAfterExit, unpack } from "./replace.mjs";

const HOUR = 60 * 60 * 1000;
/**
 * 開いたときと 1 時間ごとに Release を調べ、終了したときに入れ替える。
 * status: off（開発中）/ idle / checking / archive（Windows 用 ZIP）/ ready（入れ替えられる）/ manual（手で入れ直す）/ error
 */
export function setupAppUpdate({
  electron,
  config,
  onState = () => {},
  target = process.platform + "-" + process.arch,
  lookup = findUpdate,
}) {
  const { app, dialog, shell } = electron;
  let state = { status: "off" },
    next = "",
    reopen = false,
    running = null;
  const bundle = bundleOf(process.execPath);
  const set = (value) => {
    state = value;
    onState(state);
  };
  async function look() {
    set({ status: "checking" });
    try {
      const folder = join(app.getPath("userData"), "updates");
      const found = await lookup({
        config,
        current: app.getVersion(),
        target,
        folder,
      });
      if (!found) return set({ status: "idle" });
      const { version, url, file } = found;
      if (target.startsWith("win32-"))
        return set({ status: "archive", version, file });
      if (!(await replaceable(bundle)))
        return set({ status: "manual", version, url });
      next = await unpack({
        file,
        folder,
        productName: config.productName,
        version,
        bundle,
      });
      set({ status: "ready", version });
    } catch (error) {
      console.error("update", error);
      set({ status: "error", message: error.message });
    }
  }
  /** 入れ替える準備ができた後は、調べ直さない。 */
  const check = () => {
    if (next) return Promise.resolve();
    return (running ??= look().finally(() => (running = null)));
  };
  function restart() {
    if (!next) return;
    reopen = true;
    app.quit();
  }
  async function ask() {
    if (state.status !== "off") await check();
    const { status, version, file, url } = state;
    const text = {
      off: "開発中のアプリは更新を調べません。",
      idle: "最新です（" + app.getVersion() + "）。",
      error: "更新を調べられませんでした。" + (state.message ?? ""),
      ready: version + " の準備ができました。再起動すると入れ替わります。",
      archive:
        version +
        " の ZIP を検証しました。新しいフォルダにすべて展開し、今のアプリを終了してから開いてください。",
      manual:
        version +
        " があります。アプリを「アプリケーション」フォルダに置いていないため、自動では入れ替えられません。",
    }[status];
    const action = {
      archive: "ZIP の場所を開く",
      ready: "再起動して更新",
      manual: "ダウンロードを開く",
    }[status];
    const { response } = await dialog.showMessageBox({
      message: text,
      buttons: action ? [action, "後で"] : ["OK"],
      cancelId: 1,
    });
    if (!action || response) return;
    if (status === "ready") restart();
    else if (status === "archive") shell.showItemInFolder(file);
    else void shell.openExternal(url);
  }
  if (app.isPackaged && config.publicKey) {
    set({ status: "idle" });
    void check();
    const timer = setInterval(check, HOUR).unref();
    app.on("will-quit", () => {
      clearInterval(timer);
      if (next) replaceAfterExit({ pid: process.pid, next, bundle, reopen });
    });
  }
  return {
    state: () => state,
    ask,
    restart,
    /** 終了をやめたとき。次に普通に終了したら、開き直さない。 */
    keep: () => (reopen = false),
  };
}
