import type { SettingsUpdate } from "@codecall/shared";

const VALUES_KEY = "codecall-session-provider-values";
const SECRETS_KEY = "codecall-session-secrets";

export type SessionCredentialDraft = {
  secrets: Partial<Record<string, string>>;
  values: Partial<Record<string, string>>;
};

type Listener = () => void;

const SECRET_KEYS = [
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
] as const;

const VALUE_KEYS = [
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

const listeners = new Set<Listener>();

function readJsonRecord(key: string): Partial<Record<string, string>> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const out: Partial<Record<string, string>> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function writeJsonRecord(
  key: string,
  values: Partial<Record<string, string>>,
): void {
  try {
    if (Object.keys(values).length === 0) {
      localStorage.removeItem(key);
      return;
    }
    localStorage.setItem(key, JSON.stringify(values));
  } catch {
    /* ignore quota / private mode */
  }
}

function readStoredValues(): Partial<Record<string, string>> {
  // Prefer localStorage; migrate any older sessionStorage copy once.
  const local = readJsonRecord(VALUES_KEY);
  if (Object.keys(local).length) return local;
  try {
    const raw = sessionStorage.getItem(VALUES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    const migrated = parsed as Partial<Record<string, string>>;
    writeJsonRecord(VALUES_KEY, migrated);
    sessionStorage.removeItem(VALUES_KEY);
    return migrated;
  } catch {
    return {};
  }
}

function notify(): void {
  for (const l of listeners) l();
}

function hasSecret(
  secrets: Partial<Record<string, string>>,
  ...keys: string[]
): boolean {
  return keys.some((k) => Boolean((secrets[k] || "").trim()));
}

/** Prefer providers that match keys the visitor actually saved. */
export function normalizeProviderValues(
  values: Partial<Record<string, string>>,
  secrets: Partial<Record<string, string>>,
): Partial<Record<string, string>> {
  const next = { ...values };
  const stt = (next.sttProvider || "auto").toLowerCase();
  const tts = (next.ttsProvider || "auto").toLowerCase();
  const llm = (next.llmProvider || "auto").toLowerCase();

  const sttOk =
    stt === "auto" ||
    stt === "browser_lite" ||
    (stt === "deepgram" && hasSecret(secrets, "deepgramApiKey")) ||
    (stt === "openai" && hasSecret(secrets, "openaiApiKey", "llmApiKey")) ||
    (stt === "assemblyai" && hasSecret(secrets, "assemblyAiApiKey")) ||
    (stt === "sarvam" && hasSecret(secrets, "sarvamApiKey")) ||
    (stt === "whisper_http" && Boolean((next.whisperUrl || "").trim()));

  const ttsOk =
    tts === "auto" ||
    tts === "browser_lite" ||
    (tts === "cartesia" && hasSecret(secrets, "cartesiaApiKey")) ||
    (tts === "openai" && hasSecret(secrets, "openaiApiKey", "llmApiKey")) ||
    (tts === "elevenlabs" && hasSecret(secrets, "elevenLabsApiKey")) ||
    (tts === "sarvam" && hasSecret(secrets, "sarvamApiKey")) ||
    (tts === "piper_http" && Boolean((next.piperUrl || "").trim()));

  const llmOk =
    llm === "auto" ||
    llm === "ollama" ||
    (llm === "groq" && hasSecret(secrets, "groqApiKey")) ||
    (llm === "openai" &&
      (hasSecret(secrets, "openaiApiKey", "llmApiKey") ||
        Boolean((next.llmBaseUrl || "").trim()))) ||
    (llm === "openrouter" && hasSecret(secrets, "llmApiKey", "openaiApiKey")) ||
    (llm === "openai_compatible" && Boolean((next.llmBaseUrl || "").trim())) ||
    (llm === "anthropic" && hasSecret(secrets, "anthropicApiKey")) ||
    (llm === "gemini" && hasSecret(secrets, "geminiApiKey", "llmApiKey")) ||
    (llm === "sarvam" && hasSecret(secrets, "sarvamApiKey"));

  if (!sttOk) next.sttProvider = "auto";
  if (!ttsOk) next.ttsProvider = "auto";
  if (!llmOk) next.llmProvider = "auto";
  if (!next.sttProvider) next.sttProvider = "auto";
  if (!next.ttsProvider) next.ttsProvider = "auto";
  if (!next.llmProvider) next.llmProvider = "auto";
  // Auto mode: don't pin a vendor-specific model id.
  if ((next.llmProvider || "auto").toLowerCase() === "auto") {
    delete next.llmModel;
  }
  return next;
}

/** Provider picks — survives refresh in this browser. */
export function getSessionProviderValues(): Partial<Record<string, string>> {
  return readStoredValues();
}

/** Secrets — stored in this browser only (localStorage). */
export function getSessionSecrets(): Partial<Record<string, string>> {
  return readJsonRecord(SECRETS_KEY);
}

export function getSessionCredentialDraft(): SessionCredentialDraft {
  return {
    secrets: getSessionSecrets(),
    values: getSessionProviderValues(),
  };
}

export function saveSessionCredentialDraft(patch: SettingsUpdate): void {
  const secrets = { ...getSessionSecrets() };
  const values = { ...readStoredValues() };

  for (const key of SECRET_KEYS) {
    const v = patch[key];
    if (v === undefined) continue;
    const trimmed = v.trim();
    if (trimmed === "") delete secrets[key];
    else secrets[key] = trimmed;
  }

  for (const key of VALUE_KEYS) {
    const v = patch[key];
    if (v === undefined) continue;
    const trimmed = String(v).trim();
    if (trimmed === "") delete values[key];
    else values[key] = trimmed;
  }

  const normalized = normalizeProviderValues(values, secrets);
  writeJsonRecord(SECRETS_KEY, secrets);
  writeJsonRecord(VALUES_KEY, normalized);
  notify();
}

export function clearSessionSecrets(): void {
  writeJsonRecord(SECRETS_KEY, {});
  notify();
}

export function subscribeSessionCredentials(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function hasLlmCredentialsReady(): boolean {
  const s = getSessionSecrets();
  const v = readStoredValues();
  const provider = (v.llmProvider || "auto").toLowerCase();
  if (provider === "ollama") return true;
  if (provider === "openai_compatible" && (v.llmBaseUrl || "").trim()) {
    return true;
  }
  if (provider === "groq") return Boolean(s.groqApiKey);
  if (provider === "openai") {
    return Boolean(s.openaiApiKey || s.llmApiKey);
  }
  if (provider === "openrouter") {
    return Boolean(s.llmApiKey || s.openaiApiKey);
  }
  if (provider === "anthropic") return Boolean(s.anthropicApiKey);
  if (provider === "gemini") {
    return Boolean(s.geminiApiKey || s.llmApiKey);
  }
  if (provider === "sarvam") return Boolean(s.sarvamApiKey);
  // auto (and unknown): any keyed LLM works
  return Boolean(
    s.groqApiKey ||
      s.openaiApiKey ||
      s.llmApiKey ||
      s.anthropicApiKey ||
      s.geminiApiKey ||
      s.sarvamApiKey ||
      (v.llmBaseUrl || "").trim(),
  );
}

export function hasVoiceCredentialsReady(): boolean {
  const s = getSessionSecrets();
  const v = readStoredValues();
  const stt = (v.sttProvider || "auto").toLowerCase();
  const tts = (v.ttsProvider || "auto").toLowerCase();

  const sttReady =
    stt === "browser_lite" ||
    (stt === "deepgram" && hasSecret(s, "deepgramApiKey")) ||
    (stt === "openai" && hasSecret(s, "openaiApiKey", "llmApiKey")) ||
    (stt === "assemblyai" && hasSecret(s, "assemblyAiApiKey")) ||
    (stt === "sarvam" && hasSecret(s, "sarvamApiKey")) ||
    (stt === "whisper_http" && Boolean((v.whisperUrl || "").trim())) ||
    (stt === "auto" &&
      (hasSecret(
        s,
        "deepgramApiKey",
        "openaiApiKey",
        "llmApiKey",
        "assemblyAiApiKey",
        "sarvamApiKey",
      ) ||
        Boolean((v.whisperUrl || "").trim())));

  const ttsReady =
    tts === "browser_lite" ||
    (tts === "cartesia" && hasSecret(s, "cartesiaApiKey")) ||
    (tts === "openai" && hasSecret(s, "openaiApiKey", "llmApiKey")) ||
    (tts === "elevenlabs" && hasSecret(s, "elevenLabsApiKey")) ||
    (tts === "sarvam" && hasSecret(s, "sarvamApiKey")) ||
    (tts === "piper_http" && Boolean((v.piperUrl || "").trim())) ||
    (tts === "auto" &&
      (hasSecret(
        s,
        "cartesiaApiKey",
        "openaiApiKey",
        "llmApiKey",
        "elevenLabsApiKey",
        "sarvamApiKey",
      ) ||
        Boolean((v.piperUrl || "").trim())));

  return sttReady && ttsReady;
}

/** Build the WS set_credentials payload from the browser draft. */
export function toSetCredentialsEvent(clear = false): {
  type: "set_credentials";
  clear?: boolean;
  secrets?: Record<string, string>;
  values?: Record<string, string>;
} {
  const secrets = getSessionSecrets();
  const values = normalizeProviderValues(getSessionProviderValues(), secrets);
  const secretOut: Record<string, string> = {};
  const valueOut: Record<string, string> = {};
  for (const [k, v] of Object.entries(secrets)) {
    if (v !== undefined && v !== "") secretOut[k] = v;
  }
  for (const [k, v] of Object.entries(values)) {
    if (v !== undefined && v !== "") valueOut[k] = v;
  }
  return {
    type: "set_credentials",
    ...(clear ? { clear: true } : {}),
    ...(Object.keys(secretOut).length ? { secrets: secretOut } : {}),
    ...(Object.keys(valueOut).length ? { values: valueOut } : {}),
  };
}
