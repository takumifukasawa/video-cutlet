import path from "node:path";

// COM と LPT の番号には Windows が数字として扱う上付き文字も含める。
const device = /^(?:con|prn|aux|nul|(?:com|lpt)[1-9¹²³])$/i;
export function validProjectId(id, platform = process.platform) {
  return (
    /^[\p{L}\p{N}_-]+$/u.test(id) && (platform !== "win32" || !device.test(id))
  );
}

/** realpath で解決したゲームフォルダと HTML を比較する。 */
export function insideGame(root, file, paths = path) {
  const relative = paths.relative(root, file);
  return (
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(".." + paths.sep) &&
    !paths.isAbsolute(relative)
  );
}

export function folderTitle(game, paths = path) {
  return paths.resolve(game).split(paths.sep).slice(-2).join("/");
}
