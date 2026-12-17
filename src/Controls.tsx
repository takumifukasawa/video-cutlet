import { translate } from "./preferences";
import { useState, type ReactNode } from "react";
import { change, notice, uid } from "./model";
import { save } from "./storage";
export function Panel({
  title,
  children,
  open = true,
}: {
  title: string;
  children: ReactNode;
  open?: boolean;
}) {
  return (
    <details open={open}>
      <summary>{title}</summary>
      <section>{children}</section>
    </details>
  );
}
export function Confirm({ onClick }: { onClick: () => void }) {
  const [check, set] = useState(false);
  return (
    <button
      className={check ? "danger" : ""}
      onBlur={() => set(false)}
      onClick={() => (check ? onClick() : set(true))}
    >
      {check ? translate("本当に削除", "Confirm") : translate("削除", "Delete")}
    </button>
  );
}
export function Upload({
  accept,
  label,
  done,
}: {
  accept: string;
  label: string;
  done: (id: string, name: string) => void;
}) {
  return (
    <label className="btn">
      {label}
      <input
        hidden
        type="file"
        accept={accept}
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          const id = uid();
          try {
            await save("assets/" + id, f);
            done(id, f.name);
          } catch (e) {
            notice(e);
          }
        }}
      />
    </label>
  );
}
export function field<T extends object>(o: T) {
  function set<K extends keyof T>(k: K, v: unknown) {
    change(() => (o[k] = v as T[K]), String(k));
  }
  return {
    range(
      k: keyof T,
      label: string,
      min = 0,
      max = 1,
      step = 0.01,
      percent = true,
    ) {
      const v = Number(o[k]);
      return (
        <label>
          {label}
          <input
            type="range"
            {...{ min, max, step }}
            value={v}
            onChange={(e) => set(k, +e.target.value)}
          />
          <output>{percent ? Math.round(v * 100) + "%" : v}</output>
        </label>
      );
    },
    check(k: keyof T, label: string) {
      return (
        <label>
          <input
            type="checkbox"
            checked={!!o[k]}
            onChange={(e) => set(k, e.target.checked)}
          />
          {label}
        </label>
      );
    },
    color(k: keyof T, label: string) {
      return (
        <label>
          {label}
          <input
            type="color"
            value={String(o[k])}
            onChange={(e) => set(k, e.target.value)}
          />
        </label>
      );
    },
    select(
      k: keyof T,
      label: string,
      options: (string | number)[],
      names = options,
    ) {
      return (
        <label>
          {label}
          <select
            value={String(o[k])}
            onChange={(e) => set(k, options[e.target.selectedIndex])}
          >
            {options.map((v, i) => (
              <option value={v} key={v}>
                {names[i]}
              </option>
            ))}
          </select>
        </label>
      );
    },
    text(k: keyof T, placeholder: string) {
      return (
        <input
          aria-label={placeholder}
          placeholder={placeholder}
          value={String(o[k])}
          onChange={(e) => set(k, e.target.value)}
        />
      );
    },
  };
}
