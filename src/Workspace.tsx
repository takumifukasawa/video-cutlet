import { SelectField } from "./Inputs";
import {
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
  type PointerEvent,
} from "react";
import {
  arrange,
  dock,
  resize,
  standard,
  type Tree,
  type Divider,
  type PanelId,
  type Edge,
  type Rect,
} from "./layout";
import { db, mode, ui, uid, updateLayout } from "./model";
import { translate as t } from "./preferences";
import "./workspace.css";

export function LayoutMenu() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState("");
  const layout = db.layouts[mode()];
  const selected = layout.saved.find((p) => p.id === layout.selected);
  const initial = selected?.tree ?? standard(db.edit);
  const modified = JSON.stringify(layout.tree) !== JSON.stringify(initial);
  const duplicate = layout.saved.some((p) => p.name === name.trim());
  function load(id: string) {
    updateLayout({
      ...layout,
      selected: id,
      tree: layout.saved.find((p) => p.id === id)?.tree ?? standard(db.edit),
    });
  }
  return (
    <>
      <button
        className="layout-trigger"
        disabled={!!ui.busy}
        onClick={() => {
          setName("");
          dialog.current!.showModal();
        }}
      >
        <svg
          width="16"
          height="16"
          viewBox="0 0 20 20"
          stroke="currentColor"
          fill="none"
          strokeWidth="1.5"
          aria-hidden="true"
        >
          <rect x="2" y="3" width="16" height="14" rx="1" />
          <path d="M13 3v14M2 12h11" />
        </svg>
        {t("レイアウト", "Layout")}
      </button>
      <dialog
        className="preferences layout-menu"
        ref={dialog}
        aria-labelledby="layout-title"
      >
        <h2 id="layout-title">
          {db.edit
            ? t("編集のレイアウト", "Edit layout")
            : t("録画のレイアウト", "Record layout")}
        </h2>
        <p>
          {t(
            "見出しを別のパネルの中央にドラッグすると入れ替え、端にドラッグすると分割できます。境界をドラッグするとサイズが変わります。",
            "Drag a header to the center of another panel to swap, or to an edge to split. Drag a divider to resize.",
          )}
        </p>
        <div className="layout-row">
          <SelectField
            inlineLabel={false}
            className="grow"
            label={t("保存済みの配置", "Saved layouts")}
            value={layout.selected}
            onChange={load}
            options={[
              { value: "", label: t("標準", "Default") },
              ...layout.saved.map((p) => ({ value: p.id, label: p.name })),
            ]}
          />
          <button disabled={!modified} onClick={() => load(layout.selected)}>
            {t("配置を戻す", "Reset")}
          </button>
          {selected && (
            <button
              onClick={() =>
                updateLayout({
                  ...layout,
                  saved: layout.saved.filter((p) => p !== selected),
                  selected: "",
                })
              }
            >
              {t("削除", "Delete")}
            </button>
          )}
        </div>
        <form
          className="layout-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || duplicate) return;
            const id = uid();
            updateLayout({
              ...layout,
              selected: id,
              saved: [
                ...layout.saved,
                { name: name.trim(), id, tree: layout.tree },
              ],
            });
            setName("");
          }}
        >
          <input
            className="grow"
            aria-label={t("配置名", "Layout name")}
            placeholder={t("新しい配置名", "New layout name")}
            value={name}
            aria-invalid={duplicate}
            aria-describedby="layout-feedback"
            maxLength={48}
            onChange={(e) => setName(e.target.value)}
          />
          <button disabled={!name.trim() || duplicate}>
            {t("名前を付けて保存", "Save as")}
          </button>
        </form>
        <p
          id="layout-feedback"
          aria-live="polite"
          className={duplicate ? "field-error" : undefined}
        >
          {duplicate
            ? t("この名前は使用済みです。", "This name is already in use.")
            : t(
                "最後の配置はこのゲームのタブごとに自動保存されます。",
                "The last layout is saved per tab for this game.",
              )}
        </p>
        <div className="prefs-actions">
          <button className="primary" onClick={() => dialog.current!.close()}>
            {t("閉じる", "Close")}
          </button>
        </div>
      </dialog>
    </>
  );
}

type Drag = { from: PanelId } | { divider: Divider };
type Hint = { rect: Rect; edge: Edge };
function hit(rect: Rect, x: number, y: number): Edge | null {
  const dx = (x - rect.left) / rect.width,
    dy = (y - rect.top) / rect.height;
  const nearest = Math.min(dx, dy, 1 - dx, 1 - dy);
  if (nearest < 0) return null;
  if (nearest > 0.25) return "center";
  if (nearest === dx) return "left";
  if (nearest === dy) return "top";
  return nearest === 1 - dx ? "right" : "bottom";
}
export function Workspace({
  preview,
  library,
  inspector,
  tracks,
}: {
  preview: ReactNode;
  library?: ReactNode;
  inspector: ReactNode;
  tracks?: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [draft, setDraft] = useState<Tree | null>(null);
  const [hint, setHint] = useState<Hint | null>(null);
  const [dragging, setDragging] = useState(false);
  useLayoutEffect(() => {
    const el = root.current!;
    const measure = () =>
      setSize({ width: el.clientWidth, height: el.clientHeight });
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);
  const layout = db.layouts[mode()];
  const { panels, bounds, dividers } = arrange(
    draft ?? layout.tree,
    size.width,
    size.height,
  );
  const titles = {
    library: t("テイク", "Takes") + " · " + db.takes.length,
    preview: t("プレビュー", "Preview"),
    inspector: t("インスペクター", "Inspector"),
    tracks: t("タイムライン", "Timeline"),
  };
  const hints = {
    center: t("入れ替え", "Swap"),
    left: t("左に配置", "Dock left"),
    right: t("右に配置", "Dock right"),
    top: t("上に配置", "Dock above"),
    bottom: t("下に配置", "Dock below"),
  };
  function begin(e: PointerEvent<HTMLDivElement>, drag: Drag) {
    if (ui.busy || e.button !== 0 || !e.isPrimary) return;
    const el = e.currentTarget;
    el.focus({ preventScroll: true });
    e.preventDefault();
    el.setPointerCapture(e.pointerId);
    setDragging(true);
    let next: Tree | null = null;
    function move(m: globalThis.PointerEvent) {
      const dx = m.clientX - e.clientX,
        dy = m.clientY - e.clientY;
      if ("divider" in drag) {
        const d = drag.divider;
        const delta = d.axis === "x" ? dx : dy;
        next = delta ? resize(layout.tree, d, delta) : null;
        setDraft(next);
        return;
      }
      const box = root.current!.firstElementChild!.getBoundingClientRect();
      next = null;
      for (const id of Object.keys(panels) as PanelId[]) {
        if (id === drag.from) continue;
        const edge = hit(
          panels[id]!,
          m.clientX - box.left,
          m.clientY - box.top,
        );
        if (!edge) continue;
        next = dock(layout.tree, drag.from, id, edge);
        const target = arrange(next, size.width, size.height).panels[
          drag.from
        ]!;
        setHint({ edge, rect: target });
        return;
      }
      setHint(null);
    }
    function finish(commit: boolean) {
      el.onpointermove = el.onpointerup = el.onlostpointercapture = null;
      window.removeEventListener("keydown", escape, true);
      if (el.hasPointerCapture(e.pointerId))
        el.releasePointerCapture(e.pointerId);
      setDraft(null);
      setHint(null);
      setDragging(false);
      if (commit && next && !ui.busy) updateLayout({ ...layout, tree: next });
    }
    function escape(k: KeyboardEvent) {
      if (k.key === "Escape") finish(false);
      k.stopPropagation();
      k.preventDefault();
    }
    window.addEventListener("keydown", escape, true);
    el.onpointermove = move;
    el.onpointerup = () => finish(true);
    el.onlostpointercapture = () => finish(false);
  }
  const children = { preview, library, inspector, tracks };
  return (
    <main className={"workspace" + (dragging ? " dragging" : "")} ref={root}>
      <div className="workspace-surface" style={bounds}>
        {(Object.keys(children) as PanelId[]).map(
          (id) =>
            panels[id] && (
              <div
                key={id}
                className={"pane pane-" + id}
                data-panel={id}
                style={panels[id]}
                inert={ui.busy !== "" && id !== "preview"}
              >
                <div
                  className="pane-title"
                  tabIndex={-1}
                  onPointerDown={(e) => begin(e, { from: id })}
                  aria-description={t("ドラッグで移動", "Drag to move")}
                >
                  {titles[id]}
                </div>
                {children[id]}
              </div>
            ),
        )}
        {dividers.map((d) => (
          <div
            key={"divider" + d.path}
            className={"divider " + d.axis}
            role="separator"
            aria-orientation={d.axis === "x" ? "vertical" : "horizontal"}
            style={d.rect}
            tabIndex={-1}
            onPointerDown={(e) => begin(e, { divider: d })}
          />
        ))}
        {hint && (
          <div className="dock-hint" style={hint.rect}>
            <b>{hints[hint.edge]}</b>
          </div>
        )}
      </div>
    </main>
  );
}
