// 組み立て済みのアプリに署名して GitHub の Release に公開する。
//   --new-key  署名の鍵を作る（最初の 1 回だけ）
//   --dry-run  公開の直前まで確かめる
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { homedir, tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { parseVersion } from "../updater/check.mjs";
import {
  createKeys,
  openManifest,
  publicKeyOf,
  sha256,
  signManifest,
} from "../updater/signature.mjs";

const configFile = "release.config.json",
  config = JSON.parse(readFileSync(configFile, "utf8")),
  keyFile =
    process.env.RELEASE_KEY ??
    join(homedir(), ".config", config.app, "release-key.pem");
const run = (command, ...args) =>
  execFileSync(command, args, { encoding: "utf8" }).trim();
function stop(message) {
  console.error(message);
  process.exit(1);
}

function newKey() {
  if (existsSync(keyFile))
    stop(
      `鍵はすでにあります: ${keyFile}\n作り直すと、配ったアプリは更新できなくなります。`,
    );
  const { publicKey, privateKey } = createKeys();
  mkdirSync(dirname(keyFile), { recursive: true, mode: 0o700 });
  writeFileSync(keyFile, privateKey, { mode: 0o600, flag: "wx" });
  writeFileSync(
    configFile,
    JSON.stringify({ ...config, publicKey }, null, 2) + "\n",
  );
  console.log(
    `秘密鍵: ${keyFile}\n控えを取ってください。リポジトリには入れないでください。`,
  );
}

async function publish(dry) {
  const { version } = JSON.parse(readFileSync("package.json", "utf8"));
  if (!parseVersion(version))
    stop("package.json の version を 1.2.3 の形にしてください。");
  if (!existsSync(keyFile)) stop("署名の鍵がありません: " + keyFile);
  const key = readFileSync(keyFile, "utf8");
  if (publicKeyOf(key) !== config.publicKey)
    stop(`${configFile} の publicKey が、手元の鍵と合いません。`);
  const tag = `${config.app}-v${version}`,
    repo = ["--repo", config.repo];
  const remote = run(
    "git",
    "ls-remote",
    `https://github.com/${config.repo}.git`,
    `refs/tags/${tag}`,
    `refs/tags/${tag}^{}`,
  );
  if (!remote)
    stop(`タグ ${tag} が GitHub にありません。先に push してください。`);
  // 注釈付きのタグは、最後の行に commit が出る。
  const commit = remote.split("\n").at(-1).split("\t")[0];
  const builds = JSON.parse(
    run(
      "gh",
      "run",
      "list",
      ...repo,
      "--workflow",
      config.workflow,
      "--branch",
      tag,
      "--json",
      "databaseId,headSha,status,conclusion,event",
    ),
  );
  const build = builds.find(
    (b) =>
      b.headSha === commit && b.event === "push" && b.conclusion === "success",
  );
  if (!build)
    stop(
      `${tag} の組み立てが成功していません。GitHub の Actions を確認してください。`,
    );
  const work = mkdtempSync(join(tmpdir(), "release-"));
  try {
    run(
      "gh",
      "run",
      "download",
      String(build.databaseId),
      ...repo,
      "--dir",
      work,
      "--name",
      "app",
    );
    const names = [
      ...Object.values(config.updateFiles),
      ...config.installOnlyFiles,
    ];
    const files = {};
    for (const name of names) {
      const file = join(work, name);
      if (!existsSync(file)) stop("組み立てた中に " + name + " がありません。");
      files[name] = { size: statSync(file).size, sha256: await sha256(file) };
    }
    const signed = signManifest({ app: config.app, version, files }, key);
    openManifest(signed, config.publicKey);
    writeFileSync(join(work, "signed.json"), signed);
    console.log(`${tag}（${commit.slice(0, 7)}）`);
    for (const name of names)
      console.log(`  ${name} ${(files[name].size / 1e6).toFixed(1)} MB`);
    if (dry) return console.log("確認だけで終えました。公開していません。");
    const url = run(
      "gh",
      "release",
      "create",
      tag,
      ...repo,
      "--verify-tag",
      "--title",
      `${config.productName} ${version}`,
      "--generate-notes",
      ...[...names, "signed.json"].map((name) => join(work, name)),
    );
    console.log("公開しました: " + url);
  } finally {
    rmSync(work, { recursive: true });
  }
}
if (process.argv.includes("--new-key")) newKey();
else await publish(process.argv.includes("--dry-run"));
