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
}: {
  label: string;
  value: string;
  onChange: (color: string) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<string>();
  const channels = [1, 3, 5].map((i) => parseInt(value.slice(i, i + 2), 16));
  return (
    <>
      <label>
        {label}
        <button
          type="button"
          className="color-chip"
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
            aria-invalid={draft !== undefined && !/^#?[a-f\d]{6}$/i.test(draft)}
            onChange={(e) => {
              const text = e.target.value;
              setDraft(text);
              if (/^#?[a-f\d]{6}$/i.test(text))
                onChange("#" + text.replace("#", "").toLowerCase());
            }}
            onBlur={() => setDraft(undefined)}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
            }}
          />
        </label>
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
