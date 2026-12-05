import type { SettingsUpdate, SettingsView } from "@codecall/shared";
import { LoaderCircle, X } from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { fetchSettings, saveSettings } from "../lib/api";
import { getAdminToken, setAdminToken } from "../lib/adminToken";
import {
  CARTESIA_MODELS,
  defaultLlmModel,
  ELEVENLABS_MODELS,
  LLM_PROVIDER_OPTIONS,
  llmModelsForProvider,
  OPENAI_TTS_MODELS,
  OPENAI_TTS_VOICES,
  SARVAM_LANGUAGES,
  SARVAM_STT_MODELS,
  SARVAM_TTS_MODELS,
  SARVAM_TTS_SPEAKERS,
  STT_PROVIDER_OPTIONS,
  TTS_PROVIDER_OPTIONS,
  withCurrentOption,
  type SelectOption,
} from "../lib/providerModels";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Select } from "./ui/select";

type Props = {
  open: boolean;
  onClose: () => void;
  onSaved?: () => void;
};

type SecretDraft = Record<string, string>;
type ValueDraft = Record<string, string>;

function Field({
  id,
  label,
  hint,
  required,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <label htmlFor={id} className="flex flex-col gap-1.5">
      <span className="text-[12px] font-semibold tracking-[-0.01em] text-ink">
        {label}
        {required ? (
          <span className="ml-0.5 text-danger" aria-hidden>
            *
          </span>
        ) : null}
      </span>
      {children}
      {hint ? (
        <span className="text-[11px] font-medium leading-snug text-mute">
          {hint}
        </span>
      ) : null}
    </label>
  );
}

function SelectInput({
  id,
  value,
  onChange,
  options,
  required,
  allowEmpty,
  emptyLabel = "Select…",
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  options: SelectOption[];
  required?: boolean;
  allowEmpty?: boolean;
  emptyLabel?: string;
}) {
  const items = allowEmpty
    ? [{ value: "", label: emptyLabel }, ...options]
    : options;
  // Radix disallows empty string values — map "" sentinel for allowEmpty.
  const EMPTY = "__empty__";
  const mapped = items.map((o) =>
    o.value === "" ? { ...o, value: EMPTY } : o,
  );
  const current = value === "" && allowEmpty ? EMPTY : value;

  return (
    <Select
      id={id}
      size="md"
      value={current}
      required={required}
      onValueChange={(v) => onChange(v === EMPTY ? "" : v)}
      placeholder={emptyLabel}
      options={mapped}
    />
  );
}

function secretNeeded(
  view: SettingsView | null,
  secrets: SecretDraft,
  key: keyof SettingsView["secrets"],
): boolean {
  const draft = secrets[key];
  if (draft !== undefined && draft.trim() !== "") return false;
  if (draft === "") return true;
  return !view?.secrets[key]?.set;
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
  const [customLlmModel, setCustomLlmModel] = useState(false);
  const [adminTokenDraft, setAdminTokenDraft] = useState("");

  const llmProvider = values.llmProvider ?? "groq";
  const sttProvider = values.sttProvider ?? "auto";
  const ttsProvider = values.ttsProvider ?? "auto";

  const llmModelOptions = useMemo(
    () => withCurrentOption(llmModelsForProvider(llmProvider), values.llmModel),
    [llmProvider, values.llmModel],
  );

  const needsGroqKey = llmProvider === "groq";
  const needsOpenAiKey =
    llmProvider === "openai" ||
    sttProvider === "openai" ||
    ttsProvider === "openai";
  const needsOpenRouterKey = llmProvider === "openrouter";
  const needsLlmCompatKey =
    llmProvider === "openai_compatible" || llmProvider === "openrouter";
  const needsLlmBaseUrl = llmProvider === "openai_compatible";
  const needsAnthropicKey = llmProvider === "anthropic";
  const needsGeminiKey = llmProvider === "gemini";
  const needsSarvamKey =
    llmProvider === "sarvam" ||
    sttProvider === "sarvam" ||
    ttsProvider === "sarvam";
  const needsDeepgramKey = sttProvider === "deepgram";
  const needsAssemblyAiKey = sttProvider === "assemblyai";
  const needsCartesiaKey = ttsProvider === "cartesia";
  const needsElevenLabsKey = ttsProvider === "elevenlabs";
  const needsWhisperUrl = sttProvider === "whisper_http";
  const needsPiperUrl = ttsProvider === "piper_http";
  const showBrowserLiteHint =
    sttProvider === "browser_lite" || ttsProvider === "browser_lite";
  const showCartesiaDetails =
    ttsProvider === "cartesia" || ttsProvider === "auto";
  const showOpenAiVoiceDetails =
    sttProvider === "openai" ||
    ttsProvider === "openai" ||
    llmProvider === "openai";
  const showElevenLabsDetails = needsElevenLabsKey || ttsProvider === "auto";
  const showSarvamDetails = needsSarvamKey;
  const showLocalUrls =
    needsWhisperUrl ||
    needsPiperUrl ||
    llmProvider === "ollama" ||
    sttProvider === "auto" ||
    ttsProvider === "auto";

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setOk(null);
    setSecrets({});
    setCustomLlmModel(false);
    setAdminTokenDraft(getAdminToken());
    fetchSettings()
      .then((v) => {
        if (cancelled) return;
        setView(v);
        const provider = v.values.llmProvider || "groq";
        const catalog = llmModelsForProvider(provider);
        const model = v.values.llmModel || defaultLlmModel(provider);
        setCustomLlmModel(
          Boolean(model) && !catalog.some((o) => o.value === model),
        );
        setValues({
          llmProvider: provider,
          llmModel: model,
          llmBaseUrl: v.values.llmBaseUrl,
          sttProvider: v.values.sttProvider || "auto",
          ttsProvider: v.values.ttsProvider || "auto",
          cartesiaVoiceId: v.values.cartesiaVoiceId,
          cartesiaModel: v.values.cartesiaModel || "sonic-latest",
          openaiBaseUrl: v.values.openaiBaseUrl,
          openaiTtsModel: v.values.openaiTtsModel || "tts-1",
          openaiTtsVoice: v.values.openaiTtsVoice || "alloy",
          sarvamBaseUrl: v.values.sarvamBaseUrl,
          sarvamLlmModel:
            v.values.sarvamLlmModel || "sarvam-105b-conversations",
          sarvamSttModel: v.values.sarvamSttModel || "saaras:v4",
          sarvamTtsModel: v.values.sarvamTtsModel || "bulbul:v4-flash",
          sarvamTtsSpeaker:
            v.values.sarvamTtsSpeaker || "simran_en_customer",
          sarvamLanguageCode: v.values.sarvamLanguageCode || "en-IN",
          elevenLabsVoiceId:
            v.values.elevenLabsVoiceId || "21m00Tcm4TlvDq8ikWAM",
          elevenLabsModelId:
            v.values.elevenLabsModelId || "eleven_turbo_v2_5",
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

  function setValue(key: string, v: string) {
    setValues((s) => ({ ...s, [key]: v }));
  }

  function onLlmProviderChange(next: string) {
    const nextDefault = defaultLlmModel(next);
    setCustomLlmModel(false);
    setValues((s) => ({
      ...s,
      llmProvider: next,
      llmModel: nextDefault,
      ...(next === "sarvam"
        ? { sarvamLlmModel: s.sarvamLlmModel || nextDefault }
        : {}),
    }));
  }

  function validateRequired(): string | null {
    if (!llmProvider) return "LLM provider is required.";
    if (!(values.llmModel ?? "").trim()) return "LLM model is required.";
    if (!sttProvider) return "STT provider is required.";
    if (!ttsProvider) return "TTS provider is required.";
    if (needsLlmBaseUrl && !(values.llmBaseUrl ?? "").trim()) {
      return "LLM base URL is required for OpenAI-compatible.";
    }
    if (needsGroqKey && secretNeeded(view, secrets, "groqApiKey")) {
      return "Groq API key is required.";
    }
    if (needsOpenAiKey && secretNeeded(view, secrets, "openaiApiKey")) {
      const hasLlmKey = !secretNeeded(view, secrets, "llmApiKey");
      if (!hasLlmKey) return "OpenAI API key is required.";
    }
    if (
      needsOpenRouterKey &&
      secretNeeded(view, secrets, "llmApiKey") &&
      secretNeeded(view, secrets, "openaiApiKey")
    ) {
      return "OpenRouter needs LLM API key or OpenAI API key.";
    }
    if (needsAnthropicKey && secretNeeded(view, secrets, "anthropicApiKey")) {
      return "Anthropic API key is required.";
    }
    if (
      needsGeminiKey &&
      secretNeeded(view, secrets, "geminiApiKey") &&
      secretNeeded(view, secrets, "llmApiKey")
    ) {
      return "Gemini API key is required.";
    }
    if (needsSarvamKey && secretNeeded(view, secrets, "sarvamApiKey")) {
      return "Sarvam API key is required.";
    }
    if (needsDeepgramKey && secretNeeded(view, secrets, "deepgramApiKey")) {
      return "Deepgram API key is required.";
    }
    if (needsAssemblyAiKey && secretNeeded(view, secrets, "assemblyAiApiKey")) {
      return "AssemblyAI API key is required.";
    }
    if (needsCartesiaKey && secretNeeded(view, secrets, "cartesiaApiKey")) {
      return "Cartesia API key is required.";
    }
    if (needsElevenLabsKey && secretNeeded(view, secrets, "elevenLabsApiKey")) {
      return "ElevenLabs API key is required.";
    }
    if (needsWhisperUrl && !(values.whisperUrl ?? "").trim()) {
      return "Whisper URL is required.";
    }
    if (needsPiperUrl && !(values.piperUrl ?? "").trim()) {
      return "Piper URL is required.";
    }
    if (needsCartesiaKey && !(values.cartesiaModel ?? "").trim()) {
      return "Cartesia model is required.";
    }
    return null;
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    setOk(null);
    try {
      if (view?.writeProtected) {
        if (!adminTokenDraft.trim()) {
          throw new Error("Admin token required to save settings.");
        }
        setAdminToken(adminTokenDraft.trim());
      }
      const invalid = validateRequired();
      if (invalid) throw new Error(invalid);

      const patch: SettingsUpdate = {};
      for (const key of Object.keys(secrets) as Array<
        keyof SettingsView["secrets"]
      >) {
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
        "elevenLabsVoiceId",
        "elevenLabsModelId",
        "whisperUrl",
        "piperUrl",
      ] as const;
      for (const key of strKeys) {
        if (values[key] !== undefined) {
          patch[key] = values[key];
        }
      }
      if (llmProvider === "sarvam" && values.llmModel) {
        patch.sarvamLlmModel = values.llmModel;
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

  function secretField(
    key: keyof SettingsView["secrets"],
    label: string,
    placeholder: string,
    required: boolean,
  ) {
    const meta = view?.secrets[key];
    const mustEnter = required && secretNeeded(view, secrets, key);
    return (
      <Field
        key={key}
        id={`sec-${key}`}
        label={label}
        required={mustEnter}
        hint={
          secrets[key] === ""
            ? "Will clear on save"
            : meta?.set
              ? `Currently set ${meta.hint ?? ""}`.trim()
              : required
                ? "Required for the selected providers"
                : "Optional"
        }
      >
        <div className="flex gap-1.5">
          <Input
            id={`sec-${key}`}
            type="password"
            autoComplete="off"
            spellCheck={false}
            required={mustEnter}
            placeholder={meta?.set ? "•••• (unchanged)" : placeholder}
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
                                className="h-10 shrink-0 cursor-pointer rounded-full bg-fill px-3 text-[11px] font-semibold tracking-[-0.01em] text-mute transition-colors hover:bg-accent-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
              onClick={() => setSecrets((s) => ({ ...s, [key]: "" }))}
            >
              Clear
            </button>
          ) : null}
        </div>
      </Field>
    );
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
        className="flex max-h-[min(92vh,52rem)] w-full max-w-2xl flex-col overflow-hidden rounded-[24px] border border-rule/40 bg-fog shadow-[0_24px_80px_rgba(0,0,0,0.28)]"
      >
        <div className="flex shrink-0 items-center gap-3 border-b border-rule/50 px-5 py-4">
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="font-display text-[18px] font-semibold tracking-[-0.03em] text-ink"
            >
              Settings
            </h2>
            <p className="mt-0.5 hidden text-[12px] font-medium text-mute sm:block">
              <span className="text-danger">*</span> required · keys stay on the
              server
            </p>
          </div>
          <button
            type="button"
            className="inline-flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-mute transition-colors hover:bg-fill hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
            aria-label="Close settings"
            onClick={onClose}
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>

        <form
          onSubmit={(e) => void onSubmit(e)}
          className="flex min-h-0 flex-1 flex-col"
          noValidate
        >
          <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain px-5 py-4">
            {loading ? (
              <p className="flex items-center gap-2 text-[13px] text-mute">
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
                Loading…
              </p>
            ) : (
              <>
                {view?.writeProtected ? (
                  <section className="space-y-3 rounded-[16px] border border-rule/50 bg-elevated/50 px-3 py-3">
                    <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                      Admin unlock
                    </h3>
                    <p className="text-[12px] font-medium text-mute">
                      This server requires{" "}
                      <code className="text-ink">ADMIN_TOKEN</code> to save
                      settings. Token stays in this browser tab only.
                    </p>
                    <Field
                      id="adminToken"
                      label="Admin token"
                      required
                      hint="Matches ADMIN_TOKEN on the server"
                    >
                      <Input
                        id="adminToken"
                        type="password"
                        autoComplete="off"
                        spellCheck={false}
                        required
                        value={adminTokenDraft}
                        onChange={(e) => setAdminTokenDraft(e.target.value)}
                        placeholder="Bearer token"
                        className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                      />
                    </Field>
                  </section>
                ) : null}

                <section className="space-y-3">
                  <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                    Providers
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field id="llmProvider" label="LLM provider" required>
                      <SelectInput
                        id="llmProvider"
                        value={llmProvider}
                        required
                        onChange={onLlmProviderChange}
                        options={LLM_PROVIDER_OPTIONS}
                      />
                    </Field>
                    <Field
                      id="llmModel"
                      label="LLM model"
                      required
                      hint={
                        customLlmModel
                          ? "Custom model id for this provider"
                          : `Models for ${llmProvider}`
                      }
                    >
                      {customLlmModel || llmProvider === "openai_compatible" ? (
                        <div className="space-y-1.5">
                          <SelectInput
                            id="llmModel-preset"
                            value={
                              llmModelOptions.some(
                                (o) => o.value === values.llmModel,
                              )
                                ? (values.llmModel ?? "")
                                : "__custom__"
                            }
                            onChange={(v) => {
                              if (v === "__custom__") {
                                setCustomLlmModel(true);
                                return;
                              }
                              setCustomLlmModel(false);
                              setValue("llmModel", v);
                            }}
                            options={[
                              ...llmModelOptions,
                              { value: "__custom__", label: "Custom…" },
                            ]}
                          />
                          {(customLlmModel ||
                            !llmModelOptions.some(
                              (o) => o.value === values.llmModel,
                            )) && (
                            <Input
                              id="llmModel"
                              required
                              value={values.llmModel ?? ""}
                              onChange={(e) =>
                                setValue("llmModel", e.target.value)
                              }
                              placeholder="model id"
                              className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                            />
                          )}
                        </div>
                      ) : (
                        <SelectInput
                          id="llmModel"
                          value={values.llmModel ?? ""}
                          required
                          onChange={(v) => {
                            if (v === "__custom__") {
                              setCustomLlmModel(true);
                              return;
                            }
                            setValue("llmModel", v);
                          }}
                          options={[
                            ...llmModelOptions,
                            { value: "__custom__", label: "Custom…" },
                          ]}
                        />
                      )}
                    </Field>
                    {needsLlmBaseUrl ? (
                      <Field
                        id="llmBaseUrl"
                        label="LLM base URL"
                        required
                        hint="LM Studio / Together / custom OpenAI-compatible"
                      >
                        <Input
                          id="llmBaseUrl"
                          required
                          value={values.llmBaseUrl ?? ""}
                          onChange={(e) =>
                            setValue("llmBaseUrl", e.target.value)
                          }
                          placeholder="http://127.0.0.1:1234/v1"
                          className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                        />
                      </Field>
                    ) : null}
                    {llmProvider === "ollama" ? (
                      <Field
                        id="llmBaseUrl"
                        label="Ollama base URL"
                        hint="Defaults to http://127.0.0.1:11434/v1 if blank"
                      >
                        <Input
                          id="llmBaseUrl"
                          value={values.llmBaseUrl ?? ""}
                          onChange={(e) =>
                            setValue("llmBaseUrl", e.target.value)
                          }
                          placeholder="http://127.0.0.1:11434/v1"
                          className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                        />
                      </Field>
                    ) : null}
                    {llmProvider === "openrouter" ? (
                      <p className="text-[12px] font-medium text-mute sm:col-span-2">
                        OpenRouter preset uses https://openrouter.ai/api/v1 —
                        set an LLM API key (or OpenAI key).
                      </p>
                    ) : null}
                    <Field id="sttProvider" label="STT provider" required>
                      <SelectInput
                        id="sttProvider"
                        value={sttProvider}
                        required
                        onChange={(v) => setValue("sttProvider", v)}
                        options={STT_PROVIDER_OPTIONS}
                      />
                    </Field>
                    <Field id="ttsProvider" label="TTS provider" required>
                      <SelectInput
                        id="ttsProvider"
                        value={ttsProvider}
                        required
                        onChange={(v) => setValue("ttsProvider", v)}
                        options={TTS_PROVIDER_OPTIONS}
                      />
                    </Field>
                  </div>
                </section>

                <section className="space-y-3">
                  <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                    API keys
                  </h3>
                  <p className="text-[12px] font-medium text-mute">
                    Leave blank to keep a current key. Starred keys are required
                    for the providers you selected (unless already set).
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {needsGroqKey
                      ? secretField(
                          "groqApiKey",
                          "Groq API key",
                          "gsk_…",
                          true,
                        )
                      : null}
                    {needsOpenAiKey || needsOpenRouterKey || needsLlmCompatKey
                      ? secretField(
                          "openaiApiKey",
                          "OpenAI API key",
                          "sk-…",
                          needsOpenAiKey,
                        )
                      : null}
                    {needsLlmCompatKey || needsOpenRouterKey || needsGeminiKey
                      ? secretField(
                          "llmApiKey",
                          "LLM API key",
                          needsOpenRouterKey
                            ? "OpenRouter key"
                            : "Optional override",
                          needsOpenRouterKey &&
                            secretNeeded(view, secrets, "openaiApiKey"),
                        )
                      : null}
                    {needsAnthropicKey
                      ? secretField(
                          "anthropicApiKey",
                          "Anthropic API key",
                          "sk-ant-…",
                          true,
                        )
                      : null}
                    {needsGeminiKey
                      ? secretField(
                          "geminiApiKey",
                          "Gemini API key",
                          "AIza…",
                          secretNeeded(view, secrets, "llmApiKey"),
                        )
                      : null}
                    {needsDeepgramKey
                      ? secretField(
                          "deepgramApiKey",
                          "Deepgram API key",
                          "Hosted STT",
                          true,
                        )
                      : null}
                    {needsAssemblyAiKey
                      ? secretField(
                          "assemblyAiApiKey",
                          "AssemblyAI API key",
                          "AssemblyAI",
                          true,
                        )
                      : null}
                    {needsCartesiaKey
                      ? secretField(
                          "cartesiaApiKey",
                          "Cartesia API key",
                          "Hosted TTS",
                          true,
                        )
                      : null}
                    {needsElevenLabsKey
                      ? secretField(
                          "elevenLabsApiKey",
                          "ElevenLabs API key",
                          "xi-…",
                          true,
                        )
                      : null}
                    {needsSarvamKey
                      ? secretField(
                          "sarvamApiKey",
                          "Sarvam API key",
                          "India BYOK",
                          true,
                        )
                      : null}
                    {secretField(
                      "githubToken",
                      "GitHub token",
                      "Optional, higher rate limits",
                      false,
                    )}
                    {!needsAnthropicKey
                      ? secretField(
                          "anthropicApiKey",
                          "Anthropic API key",
                          "Optional / unused unless provider=anthropic",
                          false,
                        )
                      : null}
                  </div>
                </section>

                {showBrowserLiteHint ? (
                  <section className="space-y-2 rounded-[16px] border border-rule/50 bg-elevated/50 px-3 py-3">
                    <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                      Browser lite
                    </h3>
                    <p className="text-[12px] font-medium text-mute">
                      Web Speech runs in the browser (Chrome desktop). Not held
                      to the hosted voice SLA. Session Start / Lite uses this
                      path when STT or TTS is Browser lite.
                    </p>
                  </section>
                ) : null}

                {showCartesiaDetails ? (
                  <section className="space-y-3">
                    <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                      Cartesia
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field
                        id="cartesiaModel"
                        label="Cartesia model"
                        required={needsCartesiaKey}
                      >
                        <SelectInput
                          id="cartesiaModel"
                          value={values.cartesiaModel ?? "sonic-latest"}
                          required={needsCartesiaKey}
                          onChange={(v) => setValue("cartesiaModel", v)}
                          options={withCurrentOption(
                            CARTESIA_MODELS,
                            values.cartesiaModel,
                          )}
                        />
                      </Field>
                      <Field
                        id="cartesiaVoiceId"
                        label="Cartesia voice ID"
                        hint="From Cartesia voices API"
                      >
                        <Input
                          id="cartesiaVoiceId"
                          value={values.cartesiaVoiceId ?? ""}
                          onChange={(e) =>
                            setValue("cartesiaVoiceId", e.target.value)
                          }
                          className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                        />
                      </Field>
                    </div>
                  </section>
                ) : null}

                {showElevenLabsDetails ? (
                  <section className="space-y-3">
                    <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                      ElevenLabs
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field
                        id="elevenLabsModelId"
                        label="ElevenLabs model"
                        required={needsElevenLabsKey}
                      >
                        <SelectInput
                          id="elevenLabsModelId"
                          value={
                            values.elevenLabsModelId ?? "eleven_turbo_v2_5"
                          }
                          required={needsElevenLabsKey}
                          onChange={(v) => setValue("elevenLabsModelId", v)}
                          options={withCurrentOption(
                            ELEVENLABS_MODELS,
                            values.elevenLabsModelId,
                          )}
                        />
                      </Field>
                      <Field
                        id="elevenLabsVoiceId"
                        label="ElevenLabs voice ID"
                        required={needsElevenLabsKey}
                        hint="Default Rachel voice id"
                      >
                        <Input
                          id="elevenLabsVoiceId"
                          required={needsElevenLabsKey}
                          value={values.elevenLabsVoiceId ?? ""}
                          onChange={(e) =>
                            setValue("elevenLabsVoiceId", e.target.value)
                          }
                          className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                        />
                      </Field>
                    </div>
                  </section>
                ) : null}

                {showOpenAiVoiceDetails ? (
                  <section className="space-y-3">
                    <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                      OpenAI voice
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field id="openaiTtsModel" label="OpenAI TTS model">
                        <SelectInput
                          id="openaiTtsModel"
                          value={values.openaiTtsModel ?? "tts-1"}
                          onChange={(v) => setValue("openaiTtsModel", v)}
                          options={withCurrentOption(
                            OPENAI_TTS_MODELS,
                            values.openaiTtsModel,
                          )}
                        />
                      </Field>
                      <Field id="openaiTtsVoice" label="OpenAI TTS voice">
                        <SelectInput
                          id="openaiTtsVoice"
                          value={values.openaiTtsVoice ?? "alloy"}
                          onChange={(v) => setValue("openaiTtsVoice", v)}
                          options={withCurrentOption(
                            OPENAI_TTS_VOICES,
                            values.openaiTtsVoice,
                          )}
                        />
                      </Field>
                      <Field
                        id="openaiBaseUrl"
                        label="OpenAI base URL"
                        hint="Leave blank for api.openai.com"
                      >
                        <Input
                          id="openaiBaseUrl"
                          value={values.openaiBaseUrl ?? ""}
                          onChange={(e) =>
                            setValue("openaiBaseUrl", e.target.value)
                          }
                          placeholder="https://api.openai.com/v1"
                          className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                        />
                      </Field>
                    </div>
                  </section>
                ) : null}

                {showSarvamDetails ? (
                  <section className="space-y-3">
                    <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                      Sarvam
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field id="sarvamSttModel" label="Sarvam STT model">
                        <SelectInput
                          id="sarvamSttModel"
                          value={values.sarvamSttModel ?? "saaras:v4"}
                          onChange={(v) => setValue("sarvamSttModel", v)}
                          options={withCurrentOption(
                            SARVAM_STT_MODELS,
                            values.sarvamSttModel,
                          )}
                        />
                      </Field>
                      <Field id="sarvamTtsModel" label="Sarvam TTS model">
                        <SelectInput
                          id="sarvamTtsModel"
                          value={values.sarvamTtsModel ?? "bulbul:v4-flash"}
                          onChange={(v) => setValue("sarvamTtsModel", v)}
                          options={withCurrentOption(
                            SARVAM_TTS_MODELS,
                            values.sarvamTtsModel,
                          )}
                        />
                      </Field>
                      <Field id="sarvamTtsSpeaker" label="Sarvam TTS speaker">
                        <SelectInput
                          id="sarvamTtsSpeaker"
                          value={
                            values.sarvamTtsSpeaker ?? "simran_en_customer"
                          }
                          onChange={(v) => setValue("sarvamTtsSpeaker", v)}
                          options={withCurrentOption(
                            SARVAM_TTS_SPEAKERS,
                            values.sarvamTtsSpeaker,
                          )}
                        />
                      </Field>
                      <Field id="sarvamLanguageCode" label="Sarvam language">
                        <SelectInput
                          id="sarvamLanguageCode"
                          value={values.sarvamLanguageCode ?? "en-IN"}
                          onChange={(v) => setValue("sarvamLanguageCode", v)}
                          options={withCurrentOption(
                            SARVAM_LANGUAGES,
                            values.sarvamLanguageCode,
                          )}
                        />
                      </Field>
                      <Field
                        id="sarvamBaseUrl"
                        label="Sarvam base URL"
                        hint="Optional override"
                      >
                        <Input
                          id="sarvamBaseUrl"
                          value={values.sarvamBaseUrl ?? ""}
                          onChange={(e) =>
                            setValue("sarvamBaseUrl", e.target.value)
                          }
                          className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                        />
                      </Field>
                    </div>
                  </section>
                ) : null}

                {showLocalUrls ? (
                  <section className="space-y-3">
                    <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                      Local sidecars
                    </h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field
                        id="whisperUrl"
                        label="Whisper URL"
                        required={needsWhisperUrl}
                      >
                        <Input
                          id="whisperUrl"
                          required={needsWhisperUrl}
                          value={values.whisperUrl ?? ""}
                          onChange={(e) =>
                            setValue("whisperUrl", e.target.value)
                          }
                          placeholder="http://127.0.0.1:8000"
                          className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                        />
                      </Field>
                      <Field
                        id="piperUrl"
                        label="Piper URL"
                        required={needsPiperUrl}
                      >
                        <Input
                          id="piperUrl"
                          required={needsPiperUrl}
                          value={values.piperUrl ?? ""}
                          onChange={(e) => setValue("piperUrl", e.target.value)}
                          placeholder="http://127.0.0.1:5000"
                          className="h-10 min-h-0 rounded-2xl px-3 text-[14px]"
                        />
                      </Field>
                    </div>
                  </section>
                ) : null}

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
                      <Field key={key} id={key} label={label} required>
                        <Input
                          id={key}
                          type="number"
                          step="any"
                          required
                          value={values[key] ?? ""}
                          onChange={(e) => setValue(key, e.target.value)}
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
