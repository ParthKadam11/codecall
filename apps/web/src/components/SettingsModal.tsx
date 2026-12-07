import type { SettingsUpdate, SettingsView } from "@codecall/shared";
import { ChevronDown, Eye, EyeOff, LoaderCircle, X } from "lucide-react";
import {
  useEffect,
  useId,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { cn } from "../lib/cn";
import { getCachedUser } from "../lib/auth";
import {
  clearSessionSecrets,
  getSessionCredentialDraft,
  getSessionSecrets,
  saveSessionCredentialDraft,
} from "../lib/sessionCredentials";
import { fetchWallet, saveWallet } from "../lib/walletApi";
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
  if (getSessionSecrets()[key]) return false;
  return !view?.secrets[key]?.set;
}

function draftAsView(): SettingsView {
  const draft = getSessionCredentialDraft();
  const mask = (key: string) => {
    const v = draft.secrets[key];
    if (!v) return { set: false as const };
    return {
      set: true as const,
      hint: v.length <= 4 ? "••••" : `…${v.slice(-4)}`,
    };
  };
  return {
    writeProtected: false,
    secrets: {
      githubToken: mask("githubToken"),
      groqApiKey: mask("groqApiKey"),
      openaiApiKey: mask("openaiApiKey"),
      anthropicApiKey: mask("anthropicApiKey"),
      geminiApiKey: mask("geminiApiKey"),
      llmApiKey: mask("llmApiKey"),
      deepgramApiKey: mask("deepgramApiKey"),
      cartesiaApiKey: mask("cartesiaApiKey"),
      sarvamApiKey: mask("sarvamApiKey"),
      assemblyAiApiKey: mask("assemblyAiApiKey"),
      elevenLabsApiKey: mask("elevenLabsApiKey"),
    },
    values: {
      llmProvider: draft.values.llmProvider || "auto",
      llmModel: draft.values.llmModel || "",
      llmBaseUrl: draft.values.llmBaseUrl || "",
      sttProvider: draft.values.sttProvider || "auto",
      ttsProvider: draft.values.ttsProvider || "auto",
      cartesiaVoiceId: draft.values.cartesiaVoiceId || "",
      cartesiaModel: draft.values.cartesiaModel || "sonic-latest",
      openaiBaseUrl: draft.values.openaiBaseUrl || "",
      openaiTtsModel: draft.values.openaiTtsModel || "tts-1",
      openaiTtsVoice: draft.values.openaiTtsVoice || "alloy",
      sarvamBaseUrl: draft.values.sarvamBaseUrl || "",
      sarvamLlmModel: draft.values.sarvamLlmModel || "",
      sarvamSttModel: draft.values.sarvamSttModel || "saaras:v4",
      sarvamTtsModel: draft.values.sarvamTtsModel || "bulbul:v4-flash",
      sarvamTtsSpeaker:
        draft.values.sarvamTtsSpeaker || "simran_en_customer",
      sarvamLanguageCode: draft.values.sarvamLanguageCode || "en-IN",
      elevenLabsVoiceId:
        draft.values.elevenLabsVoiceId || "21m00Tcm4TlvDq8ikWAM",
      elevenLabsModelId:
        draft.values.elevenLabsModelId || "eleven_turbo_v2_5",
      whisperUrl: draft.values.whisperUrl || "",
      piperUrl: draft.values.piperUrl || "",
      voiceDailyBudgetUsd: 0,
      llmDailyBudgetUsd: 0,
      maxConcurrentVoiceSessions: 0,
      maxCallDurationSec: 0,
    },
  };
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
  const [revealedSecrets, setRevealedSecrets] = useState<
    Partial<Record<string, boolean>>
  >({});
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [moreKeysOpen, setMoreKeysOpen] = useState(false);

  const llmProvider = values.llmProvider ?? "auto";
  const sttProvider = values.sttProvider ?? "auto";
  const ttsProvider = values.ttsProvider ?? "auto";
  const isAutoDemo =
    llmProvider === "auto" &&
    sttProvider === "auto" &&
    ttsProvider === "auto";

  const llmModelOptions = useMemo(
    () =>
      llmProvider === "auto"
        ? []
        : withCurrentOption(llmModelsForProvider(llmProvider), values.llmModel),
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

  // Demo/auto: primary hosted keys only. Advanced / explicit picks unlock the rest.
  const showGroqKey = needsGroqKey || llmProvider === "auto";
  const showOpenAiKey =
    needsOpenAiKey ||
    needsLlmCompatKey ||
    llmProvider === "auto" ||
    sttProvider === "auto" ||
    ttsProvider === "auto";
  const showDeepgramKey = needsDeepgramKey || sttProvider === "auto";
  const showAssemblyAiKey = needsAssemblyAiKey || (moreKeysOpen && sttProvider === "auto");
  const showCartesiaKey = needsCartesiaKey || ttsProvider === "auto";
  const showElevenLabsKey =
    needsElevenLabsKey || (moreKeysOpen && ttsProvider === "auto");
  const showSarvamKey =
    needsSarvamKey || (moreKeysOpen && isAutoDemo);
  const showAnthropicKey =
    needsAnthropicKey || (moreKeysOpen && llmProvider === "auto");
  const showGeminiKey =
    needsGeminiKey || (moreKeysOpen && llmProvider === "auto");
  const showBrowserLiteHint =
    sttProvider === "browser_lite" || ttsProvider === "browser_lite";
  const showCartesiaDetails = ttsProvider === "cartesia" || advancedOpen;
  const showOpenAiVoiceDetails =
    sttProvider === "openai" ||
    ttsProvider === "openai" ||
    llmProvider === "openai" ||
    advancedOpen;
  const showElevenLabsDetails = ttsProvider === "elevenlabs" || advancedOpen;
  const showSarvamDetails = needsSarvamKey || advancedOpen;
  const showLocalUrls =
    needsWhisperUrl ||
    needsPiperUrl ||
    llmProvider === "ollama" ||
    advancedOpen;

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    setOk(null);
    setSecrets({});
    setRevealedSecrets({});
    setCustomLlmModel(false);

    void (async () => {
      let v = draftAsView();
      const signedIn = Boolean(getCachedUser());
      if (signedIn) {
        try {
          const wallet = await fetchWallet();
          if (cancelled) return;
          // Merge wallet masks + values over local draft for the form.
          v = {
            ...v,
            secrets: { ...v.secrets, ...wallet.secrets },
            values: {
              ...v.values,
              ...Object.fromEntries(
                Object.entries(wallet.values).filter(
                  ([, val]) => typeof val === "string",
                ),
              ),
            },
          };
        } catch {
          /* fall back to local draft */
        }
      }
      if (cancelled) return;
      setView(v);
      const provider = v.values.llmProvider || "auto";
      const catalog =
        provider === "auto" ? [] : llmModelsForProvider(provider);
      const model =
        provider === "auto"
          ? v.values.llmModel || ""
          : v.values.llmModel || defaultLlmModel(provider);
      setCustomLlmModel(
        Boolean(model) && !catalog.some((o) => o.value === model),
      );
      setAdvancedOpen(provider !== "auto");
      setMoreKeysOpen(false);
      setValues({
        llmProvider: provider,
        llmModel: model,
        llmBaseUrl: v.values.llmBaseUrl,
        sttProvider: v.values.sttProvider || "auto",
        ttsProvider: v.values.ttsProvider || "auto",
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
        elevenLabsVoiceId: v.values.elevenLabsVoiceId,
        elevenLabsModelId: v.values.elevenLabsModelId,
        whisperUrl: v.values.whisperUrl,
        piperUrl: v.values.piperUrl,
      });
      setLoading(false);
    })();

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
    const nextDefault = next === "auto" ? "" : defaultLlmModel(next);
    setCustomLlmModel(false);
    if (next !== "auto") setAdvancedOpen(true);
    setValues((s) => ({
      ...s,
      llmProvider: next,
      llmModel: nextDefault,
      ...(next === "sarvam"
        ? { sarvamLlmModel: s.sarvamLlmModel || nextDefault }
        : {}),
    }));
  }

  function hasAnyLlmKey(): boolean {
    return (
      !secretNeeded(view, secrets, "groqApiKey") ||
      !secretNeeded(view, secrets, "openaiApiKey") ||
      !secretNeeded(view, secrets, "llmApiKey") ||
      !secretNeeded(view, secrets, "anthropicApiKey") ||
      !secretNeeded(view, secrets, "geminiApiKey") ||
      !secretNeeded(view, secrets, "sarvamApiKey") ||
      Boolean((values.llmBaseUrl ?? "").trim()) ||
      llmProvider === "ollama"
    );
  }

  function validateRequired(): string | null {
    if (!llmProvider) return "LLM provider is required.";
    if (!sttProvider) return "STT provider is required.";
    if (!ttsProvider) return "TTS provider is required.";
    if (llmProvider !== "auto" && !(values.llmModel ?? "").trim()) {
      return "LLM model is required when a specific provider is selected.";
    }
    if (needsLlmBaseUrl && !(values.llmBaseUrl ?? "").trim()) {
      return "LLM base URL is required for OpenAI-compatible.";
    }
    if (llmProvider === "auto") {
      if (!hasAnyLlmKey()) {
        return "Paste at least one LLM key (Groq works great for demos).";
      }
    } else if (needsGroqKey && secretNeeded(view, secrets, "groqApiKey")) {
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
      // Demo default: keep Auto so the server picks from pasted keys.
      if (!patch.llmProvider) patch.llmProvider = "auto";
      if (!patch.sttProvider) patch.sttProvider = "auto";
      if (!patch.ttsProvider) patch.ttsProvider = "auto";
      if ((patch.llmProvider || "auto") === "auto") {
        patch.llmModel = "";
      }
      if (llmProvider === "sarvam" && values.llmModel) {
        patch.sarvamLlmModel = values.llmModel;
      }

      const signedIn = Boolean(getCachedUser());
      if (signedIn) {
        const wallet = await saveWallet(patch);
        // Keep provider prefs locally; secrets live encrypted in the wallet.
        saveSessionCredentialDraft({
          ...Object.fromEntries(
            Object.entries(patch).filter(
              ([k, v]) =>
                typeof v === "string" &&
                ![
                  "githubToken",
                  "groqApiKey",
                  "openaiApiKey",
                  "anthropicApiKey",
                  "geminiApiKey",
                  "llmApiKey",
                  "deepgramApiKey",
                  "cartesiaApiKey",
                  "sarvamApiKey",
                  "assemblyAiApiKey",
                  "elevenLabsApiKey",
                ].includes(k),
            ),
          ),
        });
        clearSessionSecrets();
        setView({
          writeProtected: false,
          secrets: wallet.secrets,
          values: {
            ...draftAsView().values,
            ...wallet.values,
          },
        });
        setSecrets({});
        setOk(
          "Saved to your Google-linked key wallet (encrypted on the server). Voice sessions load them automatically.",
        );
      } else {
        saveSessionCredentialDraft(patch);
        setView(draftAsView());
        setSecrets({});
        setOk(
          "Saved in this browser. Sign in with Google to keep keys in your wallet across devices.",
        );
      }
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
    const revealed = Boolean(revealedSecrets[key]);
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
          <div className="relative min-w-0 flex-1">
            <Input
              id={`sec-${key}`}
              type={revealed ? "text" : "password"}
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
              className="h-10 min-h-0 rounded-2xl px-3 pr-10 text-[14px]"
            />
            <button
              type="button"
              className="absolute right-1.5 top-1/2 inline-flex size-7 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-mute transition-colors hover:bg-fill hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
              aria-label={revealed ? `Hide ${label}` : `Show ${label}`}
              onClick={() =>
                setRevealedSecrets((s) => ({ ...s, [key]: !s[key] }))
              }
            >
              {revealed ? (
                <EyeOff className="size-3.5" strokeWidth={2} aria-hidden />
              ) : (
                <Eye className="size-3.5" strokeWidth={2} aria-hidden />
              )}
            </button>
          </div>
          {meta?.set ? (
            <button
              type="button"
              className="h-10 shrink-0 cursor-pointer rounded-lg bg-fill px-3 text-[11px] font-semibold tracking-[-0.01em] text-mute transition-colors hover:bg-accent-soft hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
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
      className="cc-backdrop fixed inset-0 z-50 flex items-end justify-center bg-ink/40 p-0 sm:items-center sm:p-6"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="cc-modal flex max-h-[min(92dvh,52rem)] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl border border-rule bg-elevated shadow-[0_24px_80px_rgba(16,20,28,0.22)] sm:rounded-md"
      >
        <div
          className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-rule sm:hidden"
          aria-hidden
        />
        <div className="flex shrink-0 items-center gap-3 border-b border-rule px-4 py-3.5 sm:px-5 sm:py-4">
          <div className="min-w-0 flex-1">
            <h2
              id={titleId}
              className="font-display text-[18px] font-semibold tracking-[-0.03em] text-ink"
            >
              Settings
            </h2>
            <p className="mt-0.5 hidden text-[12px] font-medium text-mute sm:block">
              Paste keys. Auto picks the working stack. Advanced is optional.
            </p>
          </div>
          <button
            type="button"
            className="touch-icon text-mute transition-colors hover:bg-fill hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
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
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-4 py-4 sm:space-y-6 sm:px-5">
                {getCachedUser() ? (
                  <p className="rounded-lg bg-fill px-3 py-2 text-[12px] font-medium leading-snug text-mute">
                    Signed in as{" "}
                    <span className="text-ink">
                      {getCachedUser()?.email}
                    </span>
                    . Keys save to your encrypted wallet and load on every
                    session. No re-typing for voice.
                  </p>
                ) : (
                  <p className="rounded-lg bg-fill px-3 py-2 text-[12px] font-medium leading-snug text-mute">
                    Sign in with Google (header) to store provider keys in your
                    wallet. Until then, keys stay in this browser only.
                  </p>
                )}
            {loading ? (
              <p className="flex items-center gap-2 text-[13px] text-mute">
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
                Loading…
              </p>
            ) : (
              <>
                <section className="space-y-3">
                  <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                    Demo keys
                  </h3>
                  <p className="text-[12px] font-medium text-mute">
                    Auto mode picks whatever keys you paste. No model shopping
                    required. Groq + Deepgram + Cartesia is the hosted demo
                    path.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {showGroqKey
                      ? secretField(
                          "groqApiKey",
                          "Groq API key",
                          "gsk_… for text + tools",
                          llmProvider === "auto" || needsGroqKey,
                        )
                      : null}
                    {showDeepgramKey
                      ? secretField(
                          "deepgramApiKey",
                          "Deepgram API key",
                          "Hosted listen (STT)",
                          needsDeepgramKey,
                        )
                      : null}
                    {showCartesiaKey
                      ? secretField(
                          "cartesiaApiKey",
                          "Cartesia API key",
                          "Hosted speak (TTS)",
                          needsCartesiaKey,
                        )
                      : null}
                  </div>

                  <button
                    type="button"
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-1 py-1.5 text-left text-[12px] font-semibold text-mute transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
                    aria-expanded={moreKeysOpen}
                    onClick={() => setMoreKeysOpen((v) => !v)}
                  >
                    <ChevronDown
                      className={cn(
                        "size-3.5 shrink-0 transition-transform",
                        moreKeysOpen && "rotate-180",
                      )}
                      aria-hidden
                    />
                    More keys (OpenAI, Anthropic, …)
                  </button>
                  {moreKeysOpen ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {showOpenAiKey
                        ? secretField(
                            "openaiApiKey",
                            "OpenAI API key",
                            "sk-…",
                            needsOpenAiKey,
                          )
                        : null}
                      {needsLlmCompatKey ||
                      needsOpenRouterKey ||
                      needsGeminiKey ||
                      (moreKeysOpen && llmProvider === "auto")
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
                      {showAnthropicKey
                        ? secretField(
                            "anthropicApiKey",
                            "Anthropic API key",
                            "sk-ant-…",
                            needsAnthropicKey,
                          )
                        : null}
                      {showGeminiKey
                        ? secretField(
                            "geminiApiKey",
                            "Gemini API key",
                            "AIza…",
                            needsGeminiKey &&
                              secretNeeded(view, secrets, "llmApiKey"),
                          )
                        : null}
                      {showAssemblyAiKey
                        ? secretField(
                            "assemblyAiApiKey",
                            "AssemblyAI API key",
                            "AssemblyAI",
                            needsAssemblyAiKey,
                          )
                        : null}
                      {showElevenLabsKey
                        ? secretField(
                            "elevenLabsApiKey",
                            "ElevenLabs API key",
                            "xi-…",
                            needsElevenLabsKey,
                          )
                        : null}
                      {showSarvamKey
                        ? secretField(
                            "sarvamApiKey",
                            "Sarvam API key",
                            "India BYOK",
                            needsSarvamKey,
                          )
                        : null}
                      {secretField(
                        "githubToken",
                        "GitHub token",
                        "Optional, higher rate limits",
                        false,
                      )}
                    </div>
                  ) : null}
                </section>

                <section className="space-y-3">
                  <button
                    type="button"
                    className="flex w-full cursor-pointer items-center gap-2 rounded-lg px-1 py-1.5 text-left transition-colors hover:bg-fill/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
                    aria-expanded={advancedOpen}
                    onClick={() => setAdvancedOpen((v) => !v)}
                  >
                    <div className="min-w-0 flex-1">
                      <h3 className="text-[13px] font-semibold tracking-[-0.02em] text-ink">
                        Advanced providers & models
                      </h3>
                      <p className="mt-0.5 text-[12px] font-medium text-mute">
                        {isAutoDemo
                          ? "Leave on Auto unless you want a specific vendor."
                          : "Pinned providers override Auto."}
                      </p>
                    </div>
                    <ChevronDown
                      className={cn(
                        "size-4 shrink-0 text-mute transition-transform",
                        advancedOpen && "rotate-180",
                      )}
                      aria-hidden
                    />
                  </button>
                  {advancedOpen ? (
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
                      {llmProvider !== "auto" ? (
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
                          {customLlmModel ||
                          llmProvider === "openai_compatible" ? (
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
                      ) : (
                        <p className="self-end text-[12px] font-medium text-mute sm:pb-2">
                          Auto picks the first keyed LLM and its default model.
                        </p>
                      )}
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
                          OpenRouter preset uses https://openrouter.ai/api/v1.
                          Set an LLM API key (or OpenAI key).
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
                  ) : null}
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

          <div className="safe-pb flex shrink-0 items-center justify-end gap-2 border-t border-rule px-4 pt-3 sm:px-5 sm:pb-3">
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
                "Save keys"
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
