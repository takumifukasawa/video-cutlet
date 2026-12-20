import { translate } from "./preferences";
import { ColorField as VerniaColor, NumberField, Switch } from "vernia-ui";
import { dragHistory, endGroup } from "./history";
import { useId, useState, type ComponentProps } from "react";

export function Slider({
  min = 0,
  max = 100,
  value,
  ...props
}: ComponentProps<"input">) {
  const fraction = +max > +min ? (Number(value) - +min) / (+max - +min) : 0;
  return (
    <input
      {...props}
      type="range"
      min={min}
      max={max}
      value={value}
      style={{
        backgroundSize: Math.min(1, Math.max(0, fraction)) * 100 + "% 4px",
      }}
    />
  );
}

export function ColorField({
  label,
  value,
  onChange,
  disabled,
}: FieldProps<string>) {
  const id = useId();
  const [session, reset] = useState(0);
  const channels = [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
  return (
    <>
      <label>
        {label}
        <button
          type="button"
          className="color-chip"
          disabled={disabled}
          popoverTarget={id}
          aria-label={label}
          aria-haspopup="dialog"
        >
          <i style={{ backgroundColor: value }} />
          <span>{value.toUpperCase()}</span>
        </button>
      </label>
      <span
        id={id}
        popover="auto"
        className="color-picker"
        role="dialog"
        aria-label={label}
        onToggle={(e) => {
          if (!e.currentTarget.matches(":popover-open")) reset((n) => n + 1);
        }}
      >
        <span className="vn hex-row">
          HEX
          <VerniaColor
            key={session}
            label="HEX"
            value={value}
            onChange={(hex) => onChange(hex.toLowerCase())}
          />
          <small className="field-error" role="alert">
            {translate(
              "6 桁の16進数を入力してください（例 #FFCC66）。",
              "Enter six hex digits, e.g. #FFCC66.",
            )}
          </small>
        </span>
        {channels.map((channel, i) => (
          <RangeField
            key={i}
            label={"RGB"[i]}
            min={0}
            max={255}
            step={1}
            value={channel}
            onChange={(n) => {
              const rgb = [...channels];
              rgb[i] = n;
              onChange(
                "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join(""),
              );
            }}
          />
        ))}
      </span>
    </>
  );
}

type FieldProps<T> = {
  label: string;
  disabled?: boolean;
  value: T;
  onChange: (value: T) => void;
};

export function CheckField({
  label,
  value,
  onChange,
  disabled,
}: FieldProps<boolean>) {
  return (
    <label
      className="vn switch-row"
      onClick={(e) => {
        if (e.target !== e.currentTarget || disabled) return;
        e.preventDefault();
        endGroup();
        onChange(!value);
      }}
    >
      <Switch
        {...dragHistory}
        label={label || translate("表示", "Visible")}
        value={value}
        disabled={disabled}
        onChange={(v) => {
          endGroup();
          onChange(v);
        }}
      />
      {label}
    </label>
  );
}

export function RangeField({
  label,
  value,
  onChange,
  disabled,
  min,
  max,
  step,
  unit,
}: FieldProps<number> & {
  min: number;
  max?: number;
  step: number;
  unit?: string;
}) {
  const decimals = (n: number) => {
    const [base, exponent] = String(n).split("e");
    return Math.max(
      0,
      (base.split(".")[1]?.length ?? 0) - Number(exponent ?? 0),
    );
  };
  const precision = Math.max(decimals(step), decimals(min));
  function commit(n: number) {
    if (!Number.isFinite(n) || disabled) return;
    const rounded = Number(
      (min + Math.round((n - min) / step) * step).toFixed(precision),
    );
    const next = Math.min(max ?? Infinity, Math.max(min, rounded));
    if (next !== value) onChange(next);
  }
  // Vernia 0.3 uses 1% of the range for both steppers and arrow keys.
  // Studio controls (including RGB) must move by their declared increment.
  return (
    <span
      className="vn numeric-row"
      onKeyDownCapture={(e) => {
        if (
          e.target instanceof HTMLInputElement ||
          e.altKey ||
          e.metaKey ||
          e.ctrlKey
        )
          return;
        const dir =
          e.key === "ArrowUp" || e.key === "ArrowRight"
            ? 1
            : e.key === "ArrowDown" || e.key === "ArrowLeft"
              ? -1
              : 0;
        if (!dir) return;
        e.preventDefault();
        e.stopPropagation();
        commit(value + dir * step * (e.shiftKey ? 5 : 1));
      }}
      onClickCapture={(e) => {
        const side = (e.target as Element)
          .closest("button.vn-num-step")
          ?.getAttribute("data-side");
        if (!side) return;
        e.stopPropagation();
        commit(value + (side === "inc" ? step : -step));
      }}
    >
      <span>{label}</span>
      <NumberField
        {...dragHistory}
        label={label}
        value={value}
        disabled={disabled}
        spec={{ min, max, step, snap: step * 5, precision, unit }}
        onChange={commit}
      />
    </span>
  );
}

export function SelectField<T extends string | number>({
  label,
  value,
  onChange,
  options,
  inlineLabel = true,
  disabled,
  className,
}: FieldProps<T> & {
  options: { value: T; label: string | number }[];
  inlineLabel?: boolean;
  className?: string;
}) {
  const select = (
    <select
      disabled={disabled}
      className={className}
      aria-label={label}
      value={value}
      onChange={(e) => onChange(options[e.target.selectedIndex].value)}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
  return inlineLabel ? (
    <label>
      {label}
      {select}
    </label>
  ) : (
    select
  );
}
