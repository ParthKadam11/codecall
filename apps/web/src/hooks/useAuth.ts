import { useEffect, useState } from "react";
import {
  fetchAuthConfig,
  fetchMe,
  getCachedUser,
  subscribeAuth,
  type AuthConfig,
  type AuthUser,
} from "../lib/auth";

let bootPromise: Promise<AuthConfig> | null = null;

function bootAuth(): Promise<AuthConfig> {
  if (!bootPromise) {
    bootPromise = (async () => {
      try {
        const cfg = await fetchAuthConfig();
        await fetchMe().catch(() => null);
        return cfg;
      } catch {
        // Don't cache a hard failure — server may still be booting on localhost.
        bootPromise = null;
        await fetchMe().catch(() => null);
        return { googleEnabled: false, googleClientId: null };
      }
    })();
  }
  return bootPromise;
}

export function useAuth() {
  const [user, setUser] = useState<AuthUser | null>(() => getCachedUser());
  const [ready, setReady] = useState(false);
  const [config, setConfig] = useState<AuthConfig | null>(null);

  useEffect(() => {
    let cancelled = false;
    void bootAuth().then((cfg) => {
      if (cancelled) return;
      setConfig(cfg);
      setUser(getCachedUser());
      setReady(true);
    });
    return subscribeAuth(() => {
      setUser(getCachedUser());
      setReady(true);
    });
  }, []);

  return {
    user,
    ready,
    signedIn: Boolean(user),
    googleEnabled: Boolean(config?.googleEnabled && config.googleClientId),
    googleClientId: config?.googleClientId ?? null,
  };
}
