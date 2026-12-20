import { RangeField, ColorField, CheckField, SelectField } from "./Inputs";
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
      const scale = percent ? 100 : 1;
      return (
        <RangeField
          label={label}
          value={Number(o[k]) * scale}
          min={min * scale}
          max={max * scale}
          step={step * scale}
          unit={percent ? "%" : undefined}
          onChange={(v) => set(k, v / scale)}
        />
      );
    },
    check(k: keyof T, label: string) {
      return (
        <CheckField label={label} value={!!o[k]} onChange={(v) => set(k, v)} />
      );
    },
    color(k: keyof T, label: string) {
      return (
        <ColorField
          label={label}
          value={String(o[k])}
          onChange={(v) => set(k, v)}
        />
      );
    },
    select(
      k: keyof T,
      label: string,
      options: (string | number)[],
      names = options,
    ) {
      return (
        <SelectField
          label={label}
          value={String(o[k])}
          options={options.map((value, i) => ({ value, label: names[i] }))}
          onChange={(v) => set(k, v)}
        />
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
