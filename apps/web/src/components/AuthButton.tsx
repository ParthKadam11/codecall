import { LogOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  fetchAuthConfig,
  fetchMe,
  getCachedUser,
  loginWithGoogleCredential,
  logout,
  subscribeAuth,
  type AuthUser,
} from "../lib/auth";
import { renderGoogleButton } from "../lib/googleGis";
import {
  clearSessionSecrets,
  getSessionCredentialDraft,
  saveSessionCredentialDraft,
} from "../lib/sessionCredentials";
import { saveWallet } from "../lib/walletApi";
import { cn } from "../lib/cn";

type Props = {
  className?: string;
  onAuthChange?: (user: AuthUser | null) => void;
};

export function AuthButton({ className, onAuthChange }: Props) {
  const [user, setUser] = useState<AuthUser | null>(getCachedUser());
  const [enabled, setEnabled] = useState(false);
  const [clientId, setClientId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const btnHost = useRef<HTMLDivElement>(null);

  useEffect(() => {
    return subscribeAuth(() => {
      const next = getCachedUser();
      setUser(next);
      onAuthChange?.(next);
    });
  }, [onAuthChange]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const cfg = await fetchAuthConfig();
      if (cancelled) return;
      setEnabled(cfg.googleEnabled);
      setClientId(cfg.googleClientId);
      await fetchMe();
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!enabled || !clientId || user || !btnHost.current) return;
    let cancelled = false;
    void renderGoogleButton(btnHost.current, clientId, async (credential) => {
      if (cancelled) return;
      setBusy(true);
      setError(null);
      try {
        await loginWithGoogleCredential(credential);
        // Migrate any local draft into the encrypted wallet once.
        const draft = getSessionCredentialDraft();
        const patch = {
          ...draft.secrets,
          ...draft.values,
        };
        if (Object.keys(patch).length) {
          await saveWallet(patch);
          clearSessionSecrets();
          // Keep provider prefs locally for UI defaults.
          if (Object.keys(draft.values).length) {
            saveSessionCredentialDraft({ ...draft.values });
          }
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Sign-in failed");
      } finally {
        setBusy(false);
      }
    }).catch((err) => {
      setError(err instanceof Error ? err.message : "Google unavailable");
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, clientId, user]);

  if (!enabled) return null;

  if (user) {
    return (
      <div className={cn("flex items-center gap-1.5", className)}>
        {user.picture ? (
          <img
            src={user.picture}
            alt=""
            className="size-7 rounded-full border border-rule object-cover"
            referrerPolicy="no-referrer"
          />
        ) : (
          <span className="flex size-7 items-center justify-center rounded-full bg-fill text-[11px] font-bold text-ink">
            {(user.name || user.email).slice(0, 1).toUpperCase()}
          </span>
        )}
        <span className="hidden max-w-[9rem] truncate text-[12px] font-semibold text-mute sm:inline">
          {user.name || user.email}
        </span>
        <button
          type="button"
          className="flex size-8 cursor-pointer items-center justify-center rounded-md text-mute transition-colors hover:bg-fill hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
          aria-label="Sign out"
          disabled={busy}
          onClick={() => void logout()}
        >
          <LogOut className="size-3.5" strokeWidth={2} aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <div className={cn("flex flex-col items-end gap-1", className)}>
      <div ref={btnHost} className="min-h-8 min-w-[140px]" />
      {error ? (
        <span className="max-w-[14rem] text-right text-[10px] font-medium text-danger">
          {error}
        </span>
      ) : null}
    </div>
  );
}
