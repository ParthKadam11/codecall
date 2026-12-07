import type { SettingsUpdate, SettingsView } from "@codecall/shared";
import { authHeaders, type AuthUser } from "./auth";
import { apiUrl } from "./apiBase";

export type WalletView = {
  user: AuthUser;
  secrets: SettingsView["secrets"];
  values: Partial<Record<string, string>>;
  ready: { llm: boolean; voice: boolean };
};

export async function fetchWallet(): Promise<WalletView> {
  const res = await fetch(apiUrl("/api/wallet"), {
    credentials: "include",
    headers: { ...authHeaders() },
  });
  const data = (await res.json()) as WalletView & {
    error?: string;
    message?: string;
  };
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? "Could not load wallet");
  }
  return data;
}

export async function saveWallet(patch: SettingsUpdate): Promise<WalletView> {
  const res = await fetch(apiUrl("/api/wallet"), {
    method: "PUT",
    credentials: "include",
    headers: {
      "content-type": "application/json",
      ...authHeaders(),
    },
    body: JSON.stringify(patch),
  });
  const data = (await res.json()) as WalletView & {
    error?: string;
    message?: string;
  };
  if (!res.ok) {
    throw new Error(data.message ?? data.error ?? "Could not save wallet");
  }
  return data;
}
