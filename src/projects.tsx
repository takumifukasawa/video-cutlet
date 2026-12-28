import "./theme.css";
import { useState, type FormEvent } from "react";
import { createRoot } from "react-dom/client";
import { SelectField } from "./Inputs";
import {
  applyPreferences,
  defaults,
  translate,
  type Preferences,
} from "./preferences";
import { link, ProjectCard, type Project } from "./ProjectCard";
import { base, read } from "./storage";
import { UpdateButton } from "./UpdateButton";
import "./style.css";
import "./projects.css";

type Source = "none" | "url" | "folder" | "demo";
function Create() {
  const [title, setTitle] = useState(""),
    [source, setSource] = useState<Source>("none"),
    [game, setGame] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const needsGame = source === "url" || source === "folder";
  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await fetch(base + "projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          game: needsGame ? game.trim() : source === "demo" ? "demo" : null,
        }),
      });
      const result = await response.json();
      if (response.ok) {
        location.href = link(result.id);
        return;
      }
      setError(result.error);
    } catch {
      setError("server");
    }
    setBusy(false);
  }
  const message =
    error === "game"
      ? source === "url"
        ? translate(
            "http:// または https:// で始まる URL を入力してください。",
            "Enter a URL starting with http:// or https://.",
          )
        : translate(
            "フォルダが見つかりません。/ から始まるパスを入力してください。",
            "Folder not found. Enter a full path starting with /.",
          )
      : error === "title"
        ? translate(
            "名前を 1〜80 文字で入力してください。",
            "Enter a name of 1 to 80 characters.",
          )
        : error
          ? translate(
              "作成できませんでした。サーバーの接続を確認してください。",
              "Could not create the project. Check the server connection.",
            )
          : "";
  return (
    <form className="new-project" onSubmit={submit}>
      <h2>{translate("新しいプロジェクト", "New project")}</h2>
      <label>
        {translate("名前", "Name")}
        <input
          maxLength={80}
          aria-invalid={error === "title"}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-describedby="create-error"
        />
      </label>
      <SelectField<Source>
        label={translate("録画するゲーム", "Game to record")}
        value={source}
        onChange={(value) => {
          setSource(value);
          setGame("");
          setError("");
        }}
        options={[
          {
            value: "none",
            label: translate("なし（編集のみ）", "None (edit only)"),
          },
          { value: "url", label: "URL" },
          { value: "folder", label: translate("フォルダ", "Folder") },
          { value: "demo", label: translate("デモ", "Demo") },
        ]}
      />
      {needsGame && (
        <label>
          {source === "url" ? "URL" : translate("パス", "Path")}
          <input
            value={game}
            placeholder={
              source === "url" ? "http://localhost:5173" : "/Users/…/dist"
            }
            aria-invalid={error === "game"}
            aria-describedby="create-error"
            onChange={(e) => setGame(e.target.value)}
          />
        </label>
      )}
      <p id="create-error" role="alert">
        {message}
      </p>
      <button className="primary" disabled={busy}>
        {translate("作成して開く", "Create and open")}
      </button>
    </form>
  );
}

function App({ initial }: { initial: Project[] }) {
  const [projects, setProjects] = useState(initial),
    [message, setMessage] = useState("");
  return (
    <div className="projects">
      <Create />
      <main>
        <h1>{translate("プロジェクト", "Projects")}</h1>
        <UpdateButton />
        <p role="status">{message}</p>
        {!projects.length && (
          <p>
            {translate(
              "作成したプロジェクトがここに表示されます。",
              "Your projects will appear here.",
            )}
          </p>
        )}
        <ul>
          {projects.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              onDone={async (done) => {
                setMessage(done);
                setProjects(await read<Project[]>(base + "projects"));
              }}
            />
          ))}
        </ul>
      </main>
    </div>
  );
}

const root = createRoot(document.getElementById("root")!);
try {
  const [saved, projects] = await Promise.all([
    read<Partial<Preferences>>(base + "preferences"),
    read<Project[]>(base + "projects"),
  ]);
  applyPreferences({ ...defaults, ...saved });
  document.title = translate("プロジェクト", "Projects") + " · Video Cutlet";
  root.render(<App initial={projects} />);
} catch (error) {
  root.render(
    <p className="fatal" role="alert">
      {String(error)}
    </p>,
  );
}
// 「戻る」で開いたときも一覧を最新にする。
window.addEventListener("pageshow", (e) => {
  if (e.persisted) location.reload();
});
