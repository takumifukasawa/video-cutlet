import { useRef, useState } from "react";
import { render, ui } from "./model";
import {
  applyPreferences,
  preferences,
  translate,
  type Preferences,
} from "./preferences";
import { savePreferences } from "./storage";
import "./preferences.css";

export function PreferencesDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const original = useRef(preferences);
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  function preview(patch: Partial<Preferences>) {
    applyPreferences({ ...preferences, ...patch });
    render();
  }
  function open() {
    original.current = preferences;
    setFailed(false);
    ui.playing = false;
    render();
    dialog.current!.showModal();
  }
  function cancel() {
    if (saving) return;
    preview(original.current);
    dialog.current!.close();
  }
  async function save() {
    setSaving(true);
    try {
      await savePreferences(preferences);
      dialog.current!.close();
    } catch {
      setFailed(true);
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <button
        className="preferences-trigger"
        disabled={!!ui.busy}
        onClick={open}
        aria-haspopup="dialog"
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          aria-hidden="true"
        >
          <path d="M3 5h8m4 0h6M3 12h3m4 0h11M3 19h11m4 0h3" />
          <circle cx="13" cy="5" r="2" />
          <circle cx="8" cy="12" r="2" />
          <circle cx="16" cy="19" r="2" />
        </svg>
        {translate("設定", "Settings")}
      </button>
      <dialog
        className="preferences"
        ref={dialog}
        aria-labelledby="prefs-heading"
        closedby="any"
        onCancel={(e) => {
          e.preventDefault();
          cancel();
        }}
      >
        <h2 id="prefs-heading">{translate("設定", "Settings")}</h2>
        <fieldset disabled={saving}>
          <legend>{translate("カラーテーマ", "Color theme")}</legend>
          <div className="themes">
            {(["steel", "copper"] as const).map((theme) => (
              <label key={theme} data-theme={theme}>
                <input
                  type="radio"
                  name="theme"
                  checked={preferences.theme === theme}
                  onChange={() => preview({ theme })}
                />
                {theme === "steel" ? "Steel" : "Copper"}
                <div aria-hidden="true" className="swatches">
                  {["base", "panel", "raised", "clip", "wave", "accent"].map(
                    (token) => (
                      <i
                        key={token}
                        style={{ background: "var(--" + token + ")" }}
                      />
                    ),
                  )}
                </div>
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset disabled={saving}>
          <legend>{translate("表示言語", "Language")}</legend>
          <div className="languages">
            {(["ja", "en"] as const).map((language) => (
              <label key={language}>
                <input
                  type="radio"
                  name="language"
                  checked={preferences.language === language}
                  onChange={() => preview({ language })}
                />
                {language === "ja" ? "日本語" : "English"}
              </label>
            ))}
          </div>
        </fieldset>
        <p>
          {translate(
            "テーマと表示言語はすべてのプロジェクトで共通です。",
            "Theme and language apply to all projects.",
          )}
        </p>
        {failed && (
          <p role="alert">
            {translate(
              "設定を保存できませんでした。サーバーの接続を確認してください。",
              "Could not save settings. Check the server connection.",
            )}
          </p>
        )}
        <div className="prefs-actions">
          <button disabled={saving} onClick={cancel}>
            {translate("キャンセル", "Cancel")}
          </button>
          <button disabled={saving} className="primary" onClick={save}>
            {translate("保存", "Save")}
          </button>
        </div>
      </dialog>
    </>
  );
}
