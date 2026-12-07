import type { SettingsUpdate } from "@codecall/shared";

const VALUES_KEY = "codecall-session-provider-values";

export type SessionCredentialDraft = {
  secrets: Partial<Record<string, string>>;
  values: Partial<Record<string, string>>;
};

type Listener = () => void;

let memorySecrets: Partial<Record<string, string>> = {};
const listeners = new Set<Listener>();

function readStoredValues(): Partial<Record<string, string>> {
  try {
    const raw = sessionStorage.getItem(VALUES_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed as Partial<Record<string, string>>;
  } catch {
    return {};
  }
}

function writeStoredValues(values: Partial<Record<string, string>>): void {
  try {
    sessionStorage.setItem(VALUES_KEY, JSON.stringify(values));
  } catch {
    /* ignore quota */
  }
}

function notify(): void {
  for (const l of listeners) l();
}

/** Provider picks only — never secrets. Survives tab refresh. */
export function getSessionProviderValues(): Partial<Record<string, string>> {
  return readStoredValues();
}

/** In-memory secrets for this tab — cleared on full reload. */
export function getSessionSecrets(): Partial<Record<string, string>> {
  return { ...memorySecrets };
}

export function getSessionCredentialDraft(): SessionCredentialDraft {
  return {
    secrets: getSessionSecrets(),
    values: getSessionProviderValues(),
  };
}

export function saveSessionCredentialDraft(patch: SettingsUpdate): void {
  const secrets = { ...memorySecrets };
  const values = { ...readStoredValues() };

  const secretKeys = [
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

  for (const key of secretKeys) {
    const v = patch[key];
    if (v === undefined) continue;
    if (v === "") delete secrets[key];
    else secrets[key] = v;
  }

  const valueKeys = [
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

  for (const key of valueKeys) {
    const v = patch[key];
    if (v === undefined) continue;
    if (v === "") delete values[key];
    else values[key] = String(v);
  }

  memorySecrets = secrets;
  writeStoredValues(values);
  notify();
}

export function clearSessionSecrets(): void {
  memorySecrets = {};
  notify();
}

export function subscribeSessionCredentials(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function hasLlmCredentialsReady(): boolean {
  const s = memorySecrets;
  const v = readStoredValues();
  const provider = (v.llmProvider || "groq").toLowerCase();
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
  return Boolean(
    s.groqApiKey ||
      s.openaiApiKey ||
      s.llmApiKey ||
      s.anthropicApiKey ||
      s.geminiApiKey ||
      s.sarvamApiKey,
  );
}

/** Build the WS set_credentials payload from the tab draft. */
export function toSetCredentialsEvent(clear = false): {
  type: "set_credentials";
  clear?: boolean;
  secrets?: Record<string, string>;
  values?: Record<string, string>;
} {
  const secrets = getSessionSecrets();
  const values = getSessionProviderValues();
  const secretOut: Record<string, string> = {};
  const valueOut: Record<string, string> = {};
  for (const [k, v] of Object.entries(secrets)) {
    if (v !== undefined) secretOut[k] = v;
  }
  for (const [k, v] of Object.entries(values)) {
    if (v !== undefined) valueOut[k] = v;
  }
  return {
    type: "set_credentials",
    ...(clear ? { clear: true } : {}),
    ...(Object.keys(secretOut).length ? { secrets: secretOut } : {}),
    ...(Object.keys(valueOut).length ? { values: valueOut } : {}),
  };
}
