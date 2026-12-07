import type {
  IndexRepoResponse,
  ProviderOption,
  ProviderSelection,
  SettingsUpdate,
  SettingsView,
} from "@codecall/shared";
import { getAdminToken } from "./adminToken";
import { apiUrl } from "./apiBase";

export async function indexRepo(url: string): Promise<
  IndexRepoResponse & {
    canonicalUrl?: string;
    fileCount?: number;
    skipped?: number;
    cacheHit?: boolean;
    sha?: string;
  }
> {
  const res = await fetch(apiUrl("/api/repos"), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ url }),
  });
  const data = (await res.json()) as IndexRepoResponse & {
    error?: string;
    message?: unknown;
    canonicalUrl?: string;
    fileCount?: number;
    skipped?: number;
    cacheHit?: boolean;
    sha?: string;
  };
  if (!res.ok) {
    const msg =
      typeof data.message === "string"
        ? data.message
        : data.error ?? `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data;
}

export type HealthProviders = {
  path: string;
  stt: string;
  tts: string;
  llm: string;
  llmModel?: string;
  groqConfigured?: boolean;
  deepgramConfigured?: boolean;
  cartesiaConfigured?: boolean;
  whisperConfigured?: boolean;
  piperConfigured?: boolean;
  available?: ProviderOption[];
  selection?: ProviderSelection;
  envDefaults?: { stt: string; tts: string; llm: string };
};

export async function fetchHealth() {
  const res = await fetch(apiUrl("/health"));
  if (!res.ok) throw new Error("Health check failed");
  return res.json() as Promise<{
    ok: boolean;
    providers: HealthProviders;
    budget: {
      activeVoiceSessions: number;
      maxVoiceSessions: number;
      voiceUsdToday: number;
      voiceBudgetUsd: number;
    };
  }>;
}

export async function fetchProviders() {
  const res = await fetch(apiUrl("/api/providers"));
  if (!res.ok) throw new Error("Providers fetch failed");
  return res.json() as Promise<{
    selection: ProviderSelection;
    available: ProviderOption[];
    envDefaults: { stt: string; tts: string; llm: string };
  }>;
}

export async function fetchSettings(): Promise<SettingsView> {
  const res = await fetch(apiUrl("/api/settings"));
  if (!res.ok) throw new Error("Settings fetch failed");
  return res.json() as Promise<SettingsView>;
}

export async function saveSettings(
  patch: SettingsUpdate,
): Promise<SettingsView> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  const token = getAdminToken();
  if (token) headers.authorization = `Bearer ${token}`;

  const res = await fetch(apiUrl("/api/settings"), {
    method: "PUT",
    headers,
    body: JSON.stringify(patch),
  });
  const data = (await res.json()) as SettingsView & {
    error?: string;
    message?: string;
  };
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? "Save failed");
  }
  return data;
}
