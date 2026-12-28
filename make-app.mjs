import { execFileSync } from "node:child_process";
import { copyFileSync, utimesSync } from "node:fs";
import { join } from "node:path";
const quote = (s) => "'" + s.replaceAll("'", "'\\''") + "'";
const app = process.argv[2] ?? "Video Cutlet.app";
const cmd =
  "cd " +
  quote(process.cwd()) +
  " && " +
  quote(process.execPath) +
  " launcher.mjs";
execFileSync("osacompile", [
  "-o",
  app,
  "-e",
  "do shell script " + JSON.stringify(cmd),
]);
copyFileSync("icon.icns", join(app, "Contents/Resources/applet.icns"));
// 中身を差し替えると osacompile の署名と合わなくなるので、付け直す。
execFileSync("codesign", ["--force", "--sign", "-", app], { stdio: "pipe" });
// Finder は更新日時が変わらないと前のアイコンを表示し続ける。
const now = new Date();
utimesSync(app, now, now);
