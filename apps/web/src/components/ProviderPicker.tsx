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
  hint,
}: {
  label: string;
  value: string;
  options: ProviderOption[];
  disabled?: boolean;
  onChange: (id: string) => void;
  hint?: string;
}) {
  const normalized = value.toLowerCase().replace(/_/g, "-");
  const match = options.find(
    (o) => o.id.toLowerCase().replace(/_/g, "-") === normalized,
  );
  // Prefer the exact catalog id so Radix controlled value matches an Item.
  const selectValue = match?.id ?? (value || options[0]?.id || "");
  const empty = options.length === 0;

  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5">
      <span className="flex items-baseline justify-between gap-2">
        <span className="text-[12px] font-semibold tracking-[-0.01em] text-ink">
          {label}
        </span>
        {hint ? (
          <span className="truncate text-[10px] font-medium text-mute">
            {hint}
          </span>
        ) : null}
      </span>
      <Select
        size="sm"
        value={empty ? "" : selectValue}
        disabled={disabled || empty}
        onValueChange={onChange}
        aria-label={label}
        placeholder={empty ? "None available" : "Choose…"}
        options={
          empty
            ? [{ value: "__none", label: "None available", disabled: true }]
            : options.map((o) => ({
                value: o.id,
                label: o.available ? o.label : `${o.label} (off)`,
                disabled: !o.available,
              }))
        }
      />
    </div>
  );
}

export function ProviderPicker({
  available,
  selection,
  disabled,
  sttLocked,
  onChange,
}: Props) {
  const forKind = (kind: ProviderOption["kind"], selectedId?: string) => {
    const all = available.filter((o) => o.kind === kind);
    const real = all.filter((o) => !o.id.startsWith("stub"));
    const usable = real.filter((o) => o.available);
    // Show every real vendor (unavailable marked off) so a pin can stay visible.
    const list = usable.length ? real : all.filter((o) => o.available);
    const auto = list.filter((o) => o.id === "auto");
    const rest = list.filter((o) => o.id !== "auto");
    let ordered = [...auto, ...rest];
    const sel = (selectedId || "").toLowerCase().replace(/_/g, "-");
    if (
      sel &&
      sel !== "auto" &&
      !ordered.some(
        (o) => o.id.toLowerCase().replace(/_/g, "-") === sel,
      )
    ) {
      const orphan = all.find(
        (o) => o.id.toLowerCase().replace(/_/g, "-") === sel,
      );
      if (orphan) ordered = [...ordered, orphan];
    }
    return ordered;
  };
  const sttOpts = forKind("stt", selection.stt);
  const ttsOpts = forKind("tts", selection.tts);
  const llmOpts = forKind("llm", selection.llm);

  return (
    <div className="grid gap-3 sm:grid-cols-3 sm:gap-3">
      <SelectField
        label="Listen"
        hint="STT"
        value={selection.stt}
        options={sttOpts}
        disabled={disabled || sttLocked}
        onChange={(stt) => onChange({ stt })}
      />
      <SelectField
        label="Speak"
        hint="TTS"
        value={selection.tts}
        options={ttsOpts}
        disabled={disabled}
        onChange={(tts) => onChange({ tts })}
      />
      <SelectField
        label="Model"
        hint="LLM"
        value={selection.llm}
        options={llmOpts}
        disabled={disabled}
        onChange={(llm) => onChange({ llm })}
      />
    </div>
  );
}
