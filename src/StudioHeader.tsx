import { LayoutMenu } from "./Workspace";
import { PreferencesDialog } from "./PreferencesDialog";
import { canUndo, db, persist, ui, undo } from "./model";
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
      <div className="brand">
        <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
          <path
            fill="currentColor"
            fillRule="evenodd"
            d="M0 0H12V12H0Z M2 10H10V2Z"
          />
        </svg>
        <strong>Video Cutlet</strong>
      </div>
      {[translate("録画", "Record"), translate("編集", "Edit")].map((l, i) => (
        <button
          key={l}
          className={db.edit === !!i ? "on" : ""}
          disabled={busy}
          onClick={() => tab(!!i)}
        >
          {l}
          {i ? "　" + db.takes.length : ""}
        </button>
      ))}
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
      <LayoutMenu />
      <PreferencesDialog />
    </header>
  );
}
