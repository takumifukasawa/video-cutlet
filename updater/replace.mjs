import { execFile, spawn } from "node:child_process";
import { constants } from "node:fs";
import { access, rm } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
/** 実行ファイルの場所から .app の場所を求める。 */
export const bundleOf = (execPath) => dirname(dirname(dirname(execPath)));

/** 入れ替えられる場所にあるか。ダウンロードしたまま開くと、macOS が読み取り専用の場所で動かす。 */
export async function replaceable(bundle) {
  if (bundle.includes("/AppTranslocation/")) return false;
  try {
    await access(bundle, constants.W_OK);
    await access(dirname(bundle), constants.W_OK);
    return true;
  } catch {
    return false;
  }
}
const plist = async (bundle, key) =>
  (
    await run("/usr/bin/plutil", [
      "-extract",
      key,
      "raw",
      join(bundle, "Contents/Info.plist"),
    ])
  ).stdout.trim();

/** zip を展開し、同じアプリの新しいバージョンであることを確かめる。 */
export async function unpack({ file, folder, productName, version, bundle }) {
  const out = join(folder, "unpacked");
  await rm(out, { recursive: true, force: true });
  await run("/usr/bin/ditto", ["-x", "-k", file, out]);
  const next = join(out, productName + ".app");
  if ((await plist(next, "CFBundleShortVersionString")) !== version)
    throw Error("アプリのバージョンが Release と違います");
  if (
    (await plist(next, "CFBundleIdentifier")) !==
    (await plist(bundle, "CFBundleIdentifier"))
  )
    throw Error("別のアプリが入っています");
  await run("/usr/bin/codesign", ["--verify", "--deep", "--strict", next]);
  return next;
}
// アプリの終了を待ってから入れ替える。先に隣へ写すので、途中で失敗しても元のアプリが残る。
const script = `
pid=$1 next=$2 app=$3 reopen=$4
dir=$(dirname "$app") name=$(basename "$app" .app)
new="$dir/.$name.new" old="$dir/.$name.old"
n=0
while kill -0 "$pid" 2>/dev/null; do
  n=$((n + 1)); [ $n -gt 300 ] && exit 1
  sleep 0.2
done
rm -rf "$new" "$old"
if /usr/bin/ditto "$next" "$new" && mv "$app" "$old"; then
  if mv "$new" "$app"; then rm -rf "$old" "$next"; else mv "$old" "$app"; fi
fi
rm -rf "$new"
[ "$reopen" = 1 ] && /usr/bin/open "$app"
exit 0
`;
export function replaceAfterExit({ pid, next, bundle, reopen }) {
  const child = spawn(
    "/bin/sh",
    ["-c", script, "replace", String(pid), next, bundle, reopen ? "1" : "0"],
    { detached: true, stdio: "ignore" },
  );
  child.unref();
  return child;
}
