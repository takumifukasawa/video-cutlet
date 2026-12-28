import {
  createHash,
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
  verify,
} from "node:crypto";
import { createReadStream } from "node:fs";
import { pipeline } from "node:stream/promises";

/** publicKey はアプリに入れる文字列。privateKey は公開する人だけが持つ PEM。 */
export function createKeys() {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  return {
    publicKey: exportPublic(publicKey),
    privateKey: privateKey.export({ type: "pkcs8", format: "pem" }),
  };
}
const exportPublic = (key) =>
  key.export({ type: "spki", format: "der" }).toString("base64");
export const publicKeyOf = (privateKey) =>
  exportPublic(createPublicKey(createPrivateKey(privateKey)));

/** 署名した文字列そのものを入れる。読む側が JSON を組み立て直すと、署名が合わなくなるため。 */
export function signManifest(manifest, privateKey) {
  const text = JSON.stringify(manifest);
  return JSON.stringify({
    manifest: text,
    signature: sign(null, Buffer.from(text), privateKey).toString("base64"),
  });
}
export function openManifest(signed, publicKey) {
  const { manifest, signature } = JSON.parse(signed);
  const key = createPublicKey({
    key: Buffer.from(publicKey, "base64"),
    type: "spki",
    format: "der",
  });
  if (
    !verify(null, Buffer.from(manifest), key, Buffer.from(signature, "base64"))
  )
    throw Error("署名が一致しません");
  return JSON.parse(manifest);
}
export async function sha256(file) {
  const hash = createHash("sha256");
  await pipeline(createReadStream(file), hash);
  return hash.digest("hex");
}
