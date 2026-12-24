import { readFile, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import express from "express";
import { folder, writeSafe } from "./projects.mjs";

/** 素材から計算した波形。消えても、画面が計算し直して保存する。 */
export const peaks = express.Router({ mergeParams: true });
const path = /^\/takes\/([a-f0-9-]+)\.peaks$/;
const takes = (req) => join(folder(req.params.id), "takes");

peaks.get(path, async (req, res) => {
  const data = await readFile(join(takes(req), req.params[0] + ".peaks")).catch(
    (error) => {
      if (error.code === "ENOENT") return null;
      throw error;
    },
  );
  // 無いのは正常なので、ブラウザのコンソールにエラーを残さない。
  if (!data) return res.sendStatus(204);
  res.type("application/octet-stream").send(data);
});
peaks.put(
  path,
  express.raw({ type: () => true, limit: "16mb" }),
  async (req, res) => {
    const stem = join(takes(req), req.params[0]);
    // 計算中に素材が削除されたら、波形だけを残さない。
    const found = await Promise.any(
      [".mp4", ".audio"].map((type) => stat(stem + type)),
    ).catch(() => null);
    if (!found) return res.sendStatus(404);
    if (!Buffer.isBuffer(req.body)) return res.sendStatus(400);
    await writeSafe(stem + ".peaks", req.body);
    res.sendStatus(204);
  },
);
peaks.delete(/^\/takes\/([a-f0-9-]+)\./, async (req, _, next) => {
  await rm(join(takes(req), req.params[0] + ".peaks"), { force: true });
  next();
});
