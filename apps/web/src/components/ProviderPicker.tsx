import type { ProviderOption } from "@codecall/shared";
import { cn } from "../lib/cn";

type Selection = {
  stt: string;
  tts: string;
  llm: string;
  path: string;
};

type Props = {
  available: ProviderOption[];
  selection: Selection;
  disabled?: boolean;
  sttLocked?: boolean;
  onChange: (patch: { stt?: string; tts?: string; llm?: string }) => void;
};

function SelectField({
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  label: string;
  value: string;
  options: ProviderOption[];
  disabled?: boolean;
  onChange: (id: string) => void;
}) {
  const normalized = value.toLowerCase().replace(/_/g, "-");
  const match = options.find(
    (o) => o.id.toLowerCase().replace(/_/g, "-") === normalized,
  );
  const selectValue = match?.id ?? options[0]?.id ?? value;

  return (
    <label className="flex min-w-0 flex-1 flex-col gap-0.5">
      <span className="text-[10px] font-semibold uppercase tracking-[0.04em] text-mute">
        {label}
      </span>
      <select
        value={selectValue}
        disabled={disabled || options.length === 0}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "h-8 w-full min-w-0 cursor-pointer truncate rounded-full border border-rule/60 bg-fog px-2.5 text-[12px] font-semibold text-ink outline-none",
          "hover:border-rule focus-visible:ring-2 focus-visible:ring-ink/20",
          "disabled:cursor-not-allowed disabled:opacity-50",
        )}
        aria-label={label}
      >
        {options.map((o) => (
          <option key={o.id} value={o.id} disabled={!o.available}>
            {o.label}
            {!o.available ? " (off)" : ""}
          </option>
        ))}
      </select>
    </label>
  );
}

export function ProviderPicker({
  available,
  selection,
  disabled,
  sttLocked,
  onChange,
}: Props) {
  // Prefer real backends; hide stubs unless nothing else is configured.
  const forKind = (kind: ProviderOption["kind"]) => {
    const all = available.filter((o) => o.kind === kind);
    const real = all.filter((o) => !o.id.startsWith("stub"));
    const usable = real.filter((o) => o.available);
    return usable.length ? usable : all.filter((o) => o.available);
  };
  const sttOpts = forKind("stt");
  const ttsOpts = forKind("tts");
  const llmOpts = forKind("llm");

  return (
    <div className="flex flex-col gap-2 rounded-[16px] border border-rule/40 bg-elevated/60 px-3 py-2.5 sm:flex-row sm:items-end">
      <SelectField
        label="Listen"
        value={selection.stt}
        options={sttOpts}
        disabled={disabled || sttLocked}
        onChange={(stt) => onChange({ stt })}
      />
      <SelectField
        label="Speak"
        value={selection.tts}
        options={ttsOpts}
        disabled={disabled}
        onChange={(tts) => onChange({ tts })}
      />
      <SelectField
        label="Model"
        value={selection.llm}
        options={llmOpts}
        disabled={disabled}
        onChange={(llm) => onChange({ llm })}
      />
      <span
        className="inline-flex h-8 shrink-0 items-center rounded-full bg-fill px-2.5 text-[11px] font-semibold capitalize text-mute"
        title="Active provider path"
      >
        {selection.path}
      </span>
    </div>
  );
}
