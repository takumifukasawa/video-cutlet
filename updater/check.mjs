import { createWriteStream } from "node:fs";
import { mkdir, rename, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { openManifest, sha256 } from "./signature.mjs";

/** 1.2.3 の形だけを受け付ける。それ以外は null。 */
export const parseVersion = (text) =>
  /^\d+\.\d+\.\d+$/.test(text) ? text.split(".").map(Number) : null;
export function isNewer(a, b) {
  const x = parseVersion(a),
    y = parseVersion(b);
  if (!x || !y) return false;
  const i = x.findIndex((n, k) => n !== y[k]);
  return i >= 0 && x[i] > y[i];
}
/** いまより新しいもののうち、いちばん新しい公開済みの Release。 */
export function pickRelease(releases, app, current) {
  const prefix = app + "-v";
  return releases
    .filter((r) => !r.draft && !r.prerelease && r.tag_name.startsWith(prefix))
    .map((r) => ({ ...r, version: r.tag_name.slice(prefix.length) }))
    .filter((r) => isNewer(r.version, current))
    .reduce((a, b) => (a && !isNewer(b.version, a.version) ? a : b), null);
}
async function get(fetch, url, accept) {
  const response = await fetch(url, {
    headers: { "User-Agent": "app-updater", Accept: accept },
  });
  if (!response.ok) throw Error("GitHub の応答が " + response.status + " です");
  return response;
}
async function download(response, file, size) {
  let received = 0;
  const limit = new Transform({
    transform(chunk, _, next) {
      received += chunk.length;
      next(received > size ? Error("大きさが署名と違います") : null, chunk);
    },
  });
  await pipeline(
    Readable.fromWeb(response.body),
    limit,
    createWriteStream(file),
  );
}
/** 新しいアプリを落として、署名と中身を確かめる。無ければ null。 */
export async function findUpdate({
  config,
  current,
  target,
  folder,
  fetch = globalThis.fetch,
}) {
  const releases = await get(
    fetch,
    `https://api.github.com/repos/${config.repo}/releases?per_page=100`,
    "application/vnd.github+json",
  ).then((r) => r.json());
  const release = pickRelease(releases, config.app, current);
  const name = config.updateFiles[target];
  if (!release || !name) return null;
  const asset = (wanted) => {
    const found = release.assets.find((a) => a.name === wanted);
    if (!found) throw Error("Release に " + wanted + " がありません");
    return found.browser_download_url;
  };
  const signed = await get(
    fetch,
    asset("signed.json"),
    "application/octet-stream",
  ).then((r) => r.text());
  const manifest = openManifest(signed, config.publicKey);
  // 署名は正しくても、別のアプリや前のバージョンの署名を付け替えたものは断る。
  if (manifest.app !== config.app || manifest.version !== release.version)
    throw Error("署名の対象が Release と違います");
  const expected = manifest.files[name];
  if (!expected) throw Error("署名に " + name + " がありません");

  const file = join(folder, release.version + "-" + name),
    found = { version: release.version, url: release.html_url, file };
  const valid = async (path) =>
    (await stat(path).catch(() => null))?.size === expected.size &&
    (await sha256(path)) === expected.sha256;
  if (await valid(file)) return found;
  await rm(folder, { recursive: true, force: true });
  await mkdir(folder, { recursive: true });
  const part = file + ".part";
  await download(
    await get(fetch, asset(name), "application/octet-stream"),
    part,
    expected.size,
  );
  if (!(await valid(part))) throw Error("ダウンロードした中身が署名と違います");
  await rename(part, file);
  return found;
}
