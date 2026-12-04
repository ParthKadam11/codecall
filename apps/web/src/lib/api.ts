import type { IndexRepoResponse } from "@codecall/shared";

export async function indexRepo(url: string): Promise<
  IndexRepoResponse & {
    canonicalUrl?: string;
    fileCount?: number;
    skipped?: number;
    cacheHit?: boolean;
    sha?: string;
  }
> {
  const res = await fetch("/api/repos", {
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

export async function fetchHealth() {
  const res = await fetch("/health");
  if (!res.ok) throw new Error("Health check failed");
  return res.json() as Promise<{
    ok: boolean;
    providers: {
      path: string;
      stt: string;
      tts: string;
      llm: string;
      groqConfigured?: boolean;
      deepgramConfigured?: boolean;
      cartesiaConfigured?: boolean;
    };
    budget: {
      activeVoiceSessions: number;
      maxVoiceSessions: number;
      voiceUsdToday: number;
      voiceBudgetUsd: number;
    };
  }>;
}
