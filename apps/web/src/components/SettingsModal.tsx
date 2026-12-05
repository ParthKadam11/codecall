import type { SettingsUpdate, SettingsView } from "@codecall/shared";
import { LoaderCircle, X } from "lucide-react";
import {
  useEffect,
  useId,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { fetchSettings, saveSettings } from "../lib/api";
import { cn } from "../lib/cn";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

type Props = {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
};

type SecretDraft = Record<string, string>;
type ValueDraft = Record<string, string>;

const SECRET_FIELDS: Array<{
  key: keyof SettingsView["secrets"];
  label: string;
  placeholder: string;
}> = [
  { key: "groqApiKey", label: "Groq API key", placeholder: "gsk_…" },
  { key: "openaiApiKey", label: "OpenAI API key", placeholder: "sk-…" },
  { key: "llmApiKey", label: "LLM API key (compat)", placeholder: "Optional override" },
  { key: "deepgramApiKey", label: "Deepgram API key", placeholder: "Hosted STT" },
  { key: "cartesiaApiKey", label: "Cartesia API key", placeholder: "Hosted TTS" },
  { key: "sarvamApiKey", label: "Sarvam API key", placeholder: "India BYOK" },
  { key: "githubToken", label: "GitHub token", placeholder: "Optional, higher rate limits" },
  { key: "anthropicApiKey", label: "Anthropic API key", placeholder: "Reserved" },
];

function Field({
  id,
  label,
  hint,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1">
      <span className="text-[12px] font-semibold text-ink">{label}</span>
      {children}
      {hint ? (
        <span className="text-[11px] font-medium text-mute">{hint}</span>
      ) : null}
    </label>
  );
}

function SelectInput({
  id,
  value,
  onChange,
  options,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  options: Array<{ value: string; label: string }>;
}) {
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "h-10 w-full cursor-pointer rounded-2xl border border-rule bg-elevated px-3 text-[14px] font-medium text-ink outline-none",
        "focus:border-ink focus:shadow-[0_0_0_3px_var(--accent-soft)]",
      )}
    >
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}

export function SettingsModal({ open, onClose, onSaved }: Props) {
  const titleId = useId();
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [view, setView] = useState<SettingsView | null>(null);
  const [secrets, setSecrets] = useState<SecretDraft>({});
  const [values, setValues] = useState<ValueDraft>({});

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setOk(null);
    setSecrets({});
    fetchSettings()
      .then((v) => {
        if (cancelled) return;
        setView(v);
        setValues({
          llmProvider: v.values.llmProvider,
          llmModel: v.values.llmModel,
          llmBaseUrl: v.values.llmBaseUrl,
          sttProvider: v.values.sttProvider,
          ttsProvider: v.values.ttsProvider,
          cartesiaVoiceId: v.values.cartesiaVoiceId,
          cartesiaModel: v.values.cartesiaModel,
          openaiBaseUrl: v.values.openaiBaseUrl,
          openaiTtsModel: v.values.openaiTtsModel,
          openaiTtsVoice: v.values.openaiTtsVoice,
          sarvamBaseUrl: v.values.sarvamBaseUrl,
          sarvamLlmModel: v.values.sarvamLlmModel,
          sarvamSttModel: v.values.sarvamSttModel,
          sarvamTtsModel: v.values.sarvamTtsModel,
          sarvamTtsSpeaker: v.values.sarvamTtsSpeaker,
          sarvamLanguageCode: v.values.sarvamLanguageCode,
          whisperUrl: v.values.whisperUrl,
          piperUrl: v.values.piperUrl,
          voiceDailyBudgetUsd: String(v.values.voiceDailyBudgetUsd),
          llmDailyBudgetUsd: String(v.values.llmDailyBudgetUsd),
          maxConcurrentVoiceSessions: String(
            v.values.maxConcurrentVoiceSessions,
          ),
          maxCallDurationSec: String(v.values.maxCallDurationSec),
        });
      })
      .catch((e) => {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : "Failed to load settings");
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setOk(null);
    try {
      const patch: SettingsUpdate = {};
      for (const { key } of SECRET_FIELDS) {
        const draft = secrets[key];
        if (draft === undefined) continue;
        patch[key] = draft;
      }
      const strKeys = [
        "llmProvider",
        "llmModel",
        "llmBaseUrl",
        "sttProvider",
        "ttsProvider",
        "cartesiaVoiceId",
        "cartesiaModel",
        "openaiBaseUrl",
        "openaiTtsModel",
        "openaiTtsVoice",
        "sarvamBaseUrl",
        "sarvamLlmModel",
        "sarvamSttModel",
        "sarvamTtsModel",
        "sarvamTtsSpeaker",
        "sarvamLanguageCode",
        "whisperUrl",
        "piperUrl",
      ] as const;
      for (const key of strKeys) {
        if (values[key] !== undefined) {
          patch[key] = values[key];
        }
      }
      const numKeys = [
        "voiceDailyBudgetUsd",
        "llmDailyBudgetUsd",
        "maxConcurrentVoiceSessions",
        "maxCallDurationSec",
      ] as const;
      for (const key of numKeys) {
        const raw = values[key];
        if (raw === undefined || raw === "") continue;
        const n = Number(raw);
        if (!Number.isFinite(n)) {
          throw new Error(`Invalid number for ${key}`);
        }
        patch[key] = n;
      }

      const next = await saveSettings(patch);
      setView(next);
      setSecrets({});
      setOk("Saved on the server. New sessions will use these providers.");
      onSaved?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-3 sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[min(92vh,52rem)] w-full max-w-2xl flex-col overflow-hidden rounded-[24px] bg-fog shadow-[0_24px_80px_rgba(0,0,0,0.28)]"
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-rule/50 px-5 py-4">
          <h2
            id={titleId}
            className="font-display text-[18px] font-semibold tracking-[-0.03em] text-ink"
          >
            Settings
          </h2>
          <p className="hidden text-[12px] font-medium text-mute sm:block">
            Keys stay on the server (`data/settings.json`)
          </p>
          <button
            type="button"
            className="ml-auto inline-flex size-8 cursor-pointer items-center justify-center rounded-full text-mute hover:bg-fill hover:text-ink"
            aria-label="Close settings"
            onClick={onClose}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <form
          onSubmit={(e) => void onSubmit(e)}
          className="flex min-h-0 flex-1 flex-col"
        >
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-4">
            {loading ? (
              <p className="flex items-center gap-2 text-[13px] text-mute">
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
                Loading…
              </p>
            ) : (
              <>
                <section className="space-y-3">
                  <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                    API keys
                  </h3>
                  <p className="text-[12px] font-medium text-mute">
                    Leave blank to keep the current key. Enter a new value to
                    replace, or use Clear then Save to remove the overlay key.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {SECRET_FIELDS.map(({ key, label, placeholder }) => {
                      const meta = view?.secrets[key];
                      return (
                        <Field
                          key={key}
                          id={`sec-${key}`}
                          label={label}
                          hint={
                            secrets[key] === ""
                              ? "Will clear on save"
                              : meta?.set
                                ? `Currently set ${meta.hint ?? ""}`.trim()
                                : "Not set"
                          }
                        >
                          <div className="flex gap-1.5">
                            <Input
                              id={`sec-${key}`}
                              type="password"
                              autoComplete="off"
                              spellCheck={false}
                              placeholder={
                                meta?.set ? "•••• (unchanged)" : placeholder
                              }
                              value={secrets[key] ?? ""}
                              onChange={(e) =>
                                setSecrets((s) => ({
                                  ...s,
                                  [key]: e.target.value,
                                }))
                              }
                              className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                            />
                            {meta?.set ? (
                              <button
                                type="button"
                                className="h-10 shrink-0 cursor-pointer rounded-full bg-fill px-3 text-[11px] font-semibold text-mute hover:text-ink"
                                onClick={() =>
                                  setSecrets((s) => ({ ...s, [key]: "" }))
                                }
                              >
                                Clear
                              </button>
                            ) : null}
                          </div>
                        </Field>
                      );
                    })}
                  </div>
                </section>

                <section className="space-y-3">
                  <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                    Providers
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field id="llmProvider" label="LLM provider">
                      <SelectInput
                        id="llmProvider"
                        value={values.llmProvider ?? "groq"}
                        onChange={(v) =>
                          setValues((s) => ({ ...s, llmProvider: v }))
                        }
                        options={[
                          { value: "groq", label: "Groq" },
                          {
                            value: "openai_compatible",
                            label: "OpenAI-compatible",
                          },
                          { value: "openai", label: "OpenAI" },
                          { value: "sarvam", label: "Sarvam" },
                        ]}
                      />
                    </Field>
                    <Field id="llmModel" label="LLM model">
                      <Input
                        id="llmModel"
                        value={values.llmModel ?? ""}
                        onChange={(e) =>
                          setValues((s) => ({
                            ...s,
                            llmModel: e.target.value,
                          }))
                        }
                        className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                      />
                    </Field>
                    <Field
                      id="llmBaseUrl"
                      label="LLM base URL"
                      hint="Ollama / OpenRouter / LM Studio"
                    >
                      <Input
                        id="llmBaseUrl"
                        value={values.llmBaseUrl ?? ""}
                        onChange={(e) =>
                          setValues((s) => ({
                            ...s,
                            llmBaseUrl: e.target.value,
                          }))
                        }
                        placeholder="http://127.0.0.1:11434/v1"
                        className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                      />
                    </Field>
                    <Field id="sttProvider" label="STT provider">
                      <SelectInput
                        id="sttProvider"
                        value={values.sttProvider ?? "auto"}
                        onChange={(v) =>
                          setValues((s) => ({ ...s, sttProvider: v }))
                        }
                        options={[
                          { value: "auto", label: "Auto" },
                          { value: "deepgram", label: "Deepgram" },
                          { value: "openai", label: "OpenAI Whisper" },
                          { value: "sarvam", label: "Sarvam" },
                          { value: "whisper_http", label: "Whisper HTTP" },
                        ]}
                      />
                    </Field>
                    <Field id="ttsProvider" label="TTS provider">
                      <SelectInput
                        id="ttsProvider"
                        value={values.ttsProvider ?? "auto"}
                        onChange={(v) =>
                          setValues((s) => ({ ...s, ttsProvider: v }))
                        }
                        options={[
                          { value: "auto", label: "Auto" },
                          { value: "cartesia", label: "Cartesia" },
                          { value: "openai", label: "OpenAI TTS" },
                          { value: "sarvam", label: "Sarvam" },
                          { value: "piper_http", label: "Piper HTTP" },
                        ]}
                      />
                    </Field>
                  </div>
                </section>

                <section className="space-y-3">
                  <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                    Voice details
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(
                      [
                        ["cartesiaVoiceId", "Cartesia voice ID"],
                        ["cartesiaModel", "Cartesia model"],
                        ["openaiBaseUrl", "OpenAI base URL"],
                        ["openaiTtsModel", "OpenAI TTS model"],
                        ["openaiTtsVoice", "OpenAI TTS voice"],
                        ["sarvamBaseUrl", "Sarvam base URL"],
                        ["sarvamLlmModel", "Sarvam LLM model"],
                        ["sarvamSttModel", "Sarvam STT model"],
                        ["sarvamTtsModel", "Sarvam TTS model"],
                        ["sarvamTtsSpeaker", "Sarvam TTS speaker"],
                        ["sarvamLanguageCode", "Sarvam language"],
                        ["whisperUrl", "Whisper URL"],
                        ["piperUrl", "Piper URL"],
                      ] as const
                    ).map(([key, label]) => (
                      <Field key={key} id={key} label={label}>
                        <Input
                          id={key}
                          value={values[key] ?? ""}
                          onChange={(e) =>
                            setValues((s) => ({
                              ...s,
                              [key]: e.target.value,
                            }))
                          }
                          className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                        />
                      </Field>
                    ))}
                  </div>
                </section>

                <section className="space-y-3">
                  <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                    Budgets
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {(
                      [
                        ["voiceDailyBudgetUsd", "Voice daily budget (USD)"],
                        ["llmDailyBudgetUsd", "LLM daily budget (USD)"],
                        [
                          "maxConcurrentVoiceSessions",
                          "Max concurrent voice",
                        ],
                        ["maxCallDurationSec", "Max call duration (sec)"],
                      ] as const
                    ).map(([key, label]) => (
                      <Field key={key} id={key} label={label}>
                        <Input
                          id={key}
                          type="number"
                          step="any"
                          value={values[key] ?? ""}
                          onChange={(e) =>
                            setValues((s) => ({
                              ...s,
                              [key]: e.target.value,
                            }))
                          }
                          className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                        />
                      </Field>
                    ))}
                  </div>
                </section>
              </>
            )}

            {error ? (
              <p role="alert" className="text-[12px] font-medium text-danger">
                {error}
              </p>
            ) : null}
            {ok ? (
              <p className="text-[12px] font-medium text-live">{ok}</p>
            ) : null}
          </div>

          <div className="flex shrink-0 items-center justify-end gap-2 border-t border-rule/50 px-5 py-3">
            <Button type="button" variant="ghost" onClick={onClose}>
              Close
            </Button>
            <Button
              type="submit"
              variant="solid"
              disabled={loading || saving}
              className="min-w-[7rem]"
            >
              {saving ? (
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
              ) : (
                "Save"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
