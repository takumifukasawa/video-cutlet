import { stat } from "node:fs/promises";

/** 保存のたびに変わる印。アプリと npm run studio のように、別のサーバーから保存しても変わる。 */
export async function revision(file) {
  const info = await stat(file, { bigint: true }).catch((error) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  return info ? info.ino + "-" + info.mtimeNs : "none";
}
const queues = new Map();
/** 印を比べてから書き終えるまでに、同じファイルへの別の保存が入らないようにする。 */
export function inTurn(file, action) {
  const next = (queues.get(file) ?? Promise.resolve()).then(action);
  const settled = next.catch(() => {});
  queues.set(file, settled);
  void settled.then(() => {
    if (queues.get(file) === settled) queues.delete(file);
  });
  return next;
}
