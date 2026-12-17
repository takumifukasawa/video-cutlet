import { translate } from "./preferences";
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

const hexPattern = /^#?[a-f\d]{6}$/i;

export function ColorField({
  label,
  value,
  onChange,
  disabled,
}: FieldProps<string>) {
  const id = useId();
  const [draft, setDraft] = useState<string>();
  const invalid = draft !== undefined && !hexPattern.test(draft);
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
        onToggle={() => setDraft(undefined)}
      >
        <label>
          <i style={{ backgroundColor: value }} />
          HEX
          <input
            value={draft ?? value.toUpperCase()}
            spellCheck={false}
            aria-invalid={invalid}
            aria-describedby={invalid ? id + "-error" : undefined}
            onChange={(e) => {
              const text = e.target.value;
              setDraft(text);
              if (hexPattern.test(text))
                onChange("#" + text.replace("#", "").toLowerCase());
            }}
            onBlur={() => setDraft(undefined)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
        </label>
        {invalid && (
          <small className="field-error" id={id + "-error"} role="alert">
            {translate(
              "6 桁の16進数を入力してください（例 #FFCC66）。",
              "Enter six hex digits, e.g. #FFCC66.",
            )}
          </small>
        )}
        {channels.map((channel, i) => (
          <label key={i}>
            {"RGB"[i]}
            <Slider
              max={255}
              value={channel}
              onChange={(e) => {
                const rgb = [...channels];
                rgb[i] = Number(e.target.value);
                onChange(
                  "#" +
                    rgb.map((n) => n.toString(16).padStart(2, "0")).join(""),
                );
              }}
            />
            <output>{channel}</output>
          </label>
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
    <label>
      <input
        type="checkbox"
        disabled={disabled}
        checked={value}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

export function RangeField({
  label,
  value,
  onChange,
  display = value,
  ...bounds
}: FieldProps<number> & {
  min: number;
  max: number;
  step: number;
  display?: string | number;
}) {
  return (
    <label>
      {label}
      <Slider
        {...bounds}
        value={value}
        onChange={(e) => onChange(e.target.valueAsNumber)}
      />
      <output>{display}</output>
    </label>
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
