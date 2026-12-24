import { useEffect, useRef, useState, type FormEvent } from "react";
import { Confirm } from "./Confirm";
import { preferences, translate } from "./preferences";
import { base } from "./storage";

export type Project = {
  id: string;
  title: string;
  game: string | null;
  updated: number;
  takes: number;
  thumb: string;
  broken?: boolean;
};
const TITLE = 80;
export const link = (id: string) => base + "?project=" + encodeURIComponent(id);
async function request(id: string, method: string, path = "", title?: string) {
  const response = await fetch(
    base + "projects/" + encodeURIComponent(id) + path,
    {
      method,
      headers: { "Content-Type": "application/json" },
      body: title === undefined ? undefined : JSON.stringify({ title }),
    },
  );
  if (!response.ok) throw Error(String(response.status));
}

function Rename({
  title,
  busy,
  onSave,
  onCancel,
}: {
  title: string;
  busy: boolean;
  onSave: (title: string) => void;
  onCancel: () => void;
}) {
  const [value, set] = useState(title),
    [error, setError] = useState(false),
    input = useRef<HTMLInputElement>(null);
  useEffect(() => input.current?.select(), []);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (value.trim()) onSave(value.trim());
    else setError(true);
  }
  return (
    <form
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !e.nativeEvent.isComposing) onCancel();
      }}
    >
      <input
        ref={input}
        autoFocus
        aria-label={translate("新しい名前", "New name")}
        aria-invalid={error}
        maxLength={TITLE}
        value={value}
        onChange={(e) => {
          set(e.target.value);
          setError(false);
        }}
      />
      {error && (
        <p role="alert">
          {translate(
            "名前を 1〜80 文字で入力してください。",
            "Enter a name of 1 to 80 characters.",
          )}
        </p>
      )}
      <div className="project-actions">
        <button className="primary" disabled={busy}>
          {translate("保存", "Save")}
        </button>
        <button type="button" disabled={busy} onClick={onCancel}>
          {translate("キャンセル", "Cancel")}
        </button>
      </div>
    </form>
  );
}

/** onDone は一覧を読み直し、message を表示する。 */
export function ProjectCard({
  project: p,
  onDone,
}: {
  project: Project;
  onDone: (message: string) => Promise<void>;
}) {
  const [renaming, setRenaming] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function act(run: () => Promise<void>, done: string, failed: string) {
    setBusy(true);
    setError("");
    try {
      await run();
      setRenaming(false);
      await onDone(done);
    } catch {
      setError(failed);
    }
    setBusy(false);
  }
  const quoted = translate("「" + p.title + "」", "“" + p.title + "”");
  function copy() {
    const suffix = translate(" のコピー", " copy");
    const title = p.title.slice(0, TITLE - suffix.length) + suffix;
    void act(
      () => request(p.id, "POST", "/copy", title),
      quoted + translate("を複製しました。", " was duplicated."),
      translate("複製できませんでした。", "Could not duplicate."),
    );
  }
  const body = (
    <>
      <div className="project-thumb">
        {p.thumb && <img src={p.thumb} alt="" />}
      </div>
      <strong>{p.title}</strong>
      <small>
        {p.broken
          ? translate("保存データを読み込めません", "Saved data cannot be read")
          : new Date(p.updated).toLocaleString(preferences.language, {
              dateStyle: "medium",
              timeStyle: "short",
            }) +
            translate(" ・ テイク ", " · Takes ") +
            p.takes}
      </small>
      <small>
        {p.game === "demo"
          ? translate("デモ", "Demo")
          : (p.game ?? translate("編集のみ", "Edit only"))}
      </small>
    </>
  );
  return (
    <li>
      {p.broken ? (
        <div className="project-body">{body}</div>
      ) : (
        <a className="project-body" href={link(p.id)}>
          {body}
        </a>
      )}
      {renaming ? (
        <Rename
          title={p.title}
          busy={busy}
          onCancel={() => setRenaming(false)}
          onSave={(title) =>
            void act(
              () => request(p.id, "PATCH", "", title),
              translate("名前を変更しました。", "Renamed."),
              translate("名前を変更できませんでした。", "Could not rename."),
            )
          }
        />
      ) : (
        <div className="project-actions">
          {!p.broken && (
            <>
              <button disabled={busy} onClick={() => setRenaming(true)}>
                {translate("名前を変更", "Rename")}
              </button>
              <button disabled={busy} onClick={copy}>
                {translate("複製", "Duplicate")}
              </button>
            </>
          )}
          <Confirm
            disabled={busy}
            onClick={() =>
              void act(
                () => request(p.id, "DELETE"),
                quoted +
                  translate(
                    "をゴミ箱に移しました。",
                    " was moved to the Trash.",
                  ),
                translate(
                  "ゴミ箱に移せませんでした。",
                  "Could not move to the Trash.",
                ),
              )
            }
          />
        </div>
      )}
      {error && <p role="alert">{error}</p>}
    </li>
  );
}
