import type { ProviderOption } from "@codecall/shared";
import { Select } from "./ui/select";

type Selection = {
  stt: string;
  tts: string;
  llm: string;
  path?: string;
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
  const empty = options.length === 0;

  return (
    <label className="flex min-w-0 flex-1 flex-col gap-1">
      <span className="text-[11px] font-semibold tracking-[-0.01em] text-mute">
        {label}
      </span>
      <Select
        size="sm"
        value={selectValue}
        disabled={disabled || empty}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        className="bg-fog"
      >
        {empty ? (
          <option value="">None available</option>
        ) : (
          options.map((o) => (
            <option key={o.id} value={o.id} disabled={!o.available}>
              {o.label}
              {!o.available ? " (off)" : ""}
            </option>
          ))
        )}
      </Select>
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
    <div className="flex flex-col gap-2.5 rounded-[18px] border border-rule/50 bg-elevated/70 px-3 py-3 sm:flex-row sm:items-end sm:gap-3">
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
    </div>
  );
}
