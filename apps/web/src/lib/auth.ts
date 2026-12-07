import { apiUrl } from "./apiBase";

const SESSION_TOKEN_KEY = "codecall-session-token";

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  picture: string;
};

export type AuthConfig = {
  googleEnabled: boolean;
  googleClientId: string | null;
};

type Listener = () => void;
const listeners = new Set<Listener>();

let cachedUser: AuthUser | null | undefined;

function notify(): void {
  for (const l of listeners) l();
}

export function getSessionToken(): string | null {
  try {
    return sessionStorage.getItem(SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setSessionToken(token: string | null): void {
  try {
    if (!token) sessionStorage.removeItem(SESSION_TOKEN_KEY);
    else sessionStorage.setItem(SESSION_TOKEN_KEY, token);
  } catch {
    /* ignore */
  }
}

export function subscribeAuth(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getCachedUser(): AuthUser | null {
  return cachedUser ?? null;
}

export async function fetchAuthConfig(): Promise<AuthConfig> {
  const res = await fetch(apiUrl("/api/auth/config"), {
    credentials: "include",
  });
  if (!res.ok) return { googleEnabled: false, googleClientId: null };
  return res.json() as Promise<AuthConfig>;
}

export async function fetchMe(): Promise<AuthUser | null> {
  const headers: Record<string, string> = {};
  const token = getSessionToken();
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await fetch(apiUrl("/api/auth/me"), {
    credentials: "include",
    headers,
  });
  if (!res.ok) {
    cachedUser = null;
    notify();
    return null;
  }
  const data = (await res.json()) as { user: AuthUser | null };
  cachedUser = data.user;
  notify();
  return data.user;
}

export async function loginWithGoogleCredential(
  credential: string,
): Promise<AuthUser> {
  const res = await fetch(apiUrl("/api/auth/google"), {
    method: "POST",
    credentials: "include",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ credential }),
  });
  const data = (await res.json()) as {
    user?: AuthUser;
    sessionToken?: string;
    message?: string;
    error?: string;
  };
  if (!res.ok || !data.user) {
    throw new Error(data.message ?? data.error ?? "Google sign-in failed");
  }
  if (data.sessionToken) setSessionToken(data.sessionToken);
  cachedUser = data.user;
  notify();
  return data.user;
}

export async function logout(): Promise<void> {
  const headers: Record<string, string> = {};
  const token = getSessionToken();
  if (token) headers.authorization = `Bearer ${token}`;
  await fetch(apiUrl("/api/auth/logout"), {
    method: "POST",
    credentials: "include",
    headers,
  }).catch(() => undefined);
  setSessionToken(null);
  cachedUser = null;
  notify();
}

export function authHeaders(): Record<string, string> {
  const token = getSessionToken();
  return token ? { authorization: `Bearer ${token}` } : {};
}
