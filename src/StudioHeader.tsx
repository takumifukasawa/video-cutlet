import { LayoutMenu } from "./Workspace";
import { PreferencesDialog } from "./PreferencesDialog";
import { base } from "./storage";
import { UpdateButton } from "./UpdateButton";
import { canUndo, config, db, persist, ui, undo } from "./model";
import { translate } from "./preferences";

export function StudioHeader() {
  function tab(edit: boolean) {
    db.edit = edit;
    ui.placing = false;
    ui.playing = false;
    void persist();
  }
  const busy = !!ui.busy;
  return (
    <header>
      {[translate("録画", "Record"), translate("編集", "Edit")].map(
        (l, i) =>
          (config.game || !!i) && (
            <button
              key={l}
              className={db.edit === !!i ? "on" : ""}
              disabled={busy}
              onClick={() => tab(!!i)}
            >
              {l}
              {i ? "　" + db.takes.length : ""}
            </button>
          ),
      )}
      <span className="grow" role="status">
        {ui.busy || ui.msg}
      </span>
      <button
        aria-label={translate("元に戻す", "Undo")}
        disabled={busy || !canUndo(false)}
        onClick={() => undo(false)}
      >
        ↶
      </button>
      <button
        aria-label={translate("やり直す", "Redo")}
        disabled={busy || !canUndo(true)}
        onClick={() => undo(true)}
      >
        ↷
      </button>
      <button
        className="project-link"
        aria-label={translate("プロジェクト一覧", "Projects")}
        disabled={busy}
        onClick={async () => {
          await persist();
          location.href = base + "projects.html";
        }}
      >
        <strong>{config.title}</strong>
      </button>
      <UpdateButton disabled={busy} />
      <LayoutMenu />
      <PreferencesDialog />
    </header>
  );
}
