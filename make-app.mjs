import { execFileSync } from "node:child_process";
const quote = (s) => "'" + s.replaceAll("'", "'\\''") + "'";
const cmd =
  "cd " +
  quote(process.cwd()) +
  " && " +
  quote(process.execPath) +
  " launcher.mjs";
execFileSync("osacompile", [
  "-o",
  "Video Cutlet.app",
  "-e",
  "do shell script " + JSON.stringify(cmd),
]);
