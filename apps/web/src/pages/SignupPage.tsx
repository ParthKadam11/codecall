import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { BrandMark } from "../components/BrandMark";
import { useAuth } from "../hooks/useAuth";
import { useTheme } from "../hooks/useTheme";
import { completeGoogleLogin } from "../lib/completeGoogleLogin";
import { renderGoogleButton } from "../lib/googleGis";
import { contentEnter } from "../lib/motion";
import { cn } from "../lib/cn";

function GoogleMark({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 48 48"
      aria-hidden
      focusable="false"
    >
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

export function SignupPage() {
  const reduce = useReducedMotion();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const { signedIn, ready, googleEnabled, googleClientId } = useAuth();
  const btnHost = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [gisReady, setGisReady] = useState(false);
  const dark = theme === "dark";

  useEffect(() => {
    if (!ready || !googleEnabled || !googleClientId || signedIn) return;
    if (!btnHost.current) return;
    let cancelled = false;
    setGisReady(false);
    void renderGoogleButton(
      btnHost.current,
      googleClientId,
      async (credential) => {
        if (cancelled) return;
        setBusy(true);
        setError(null);
        try {
          await completeGoogleLogin(credential);
          navigate("/session", { replace: true });
        } catch (err) {
          setError(err instanceof Error ? err.message : "Sign-in failed");
        } finally {
          setBusy(false);
        }
      },
      { theme: dark ? "filled_black" : "outline" },
    )
      .then(() => {
        if (!cancelled) setGisReady(true);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : "Google unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, [ready, googleEnabled, googleClientId, signedIn, navigate, dark]);

  if (ready && signedIn) {
    return <Navigate to="/session" replace />;
  }

  return (
    <main className="shell flex flex-1 flex-col">
      <motion.section
        className="page-fill page-y grid flex-1 grid-cols-1 gap-10 md:grid-cols-2 md:items-center md:gap-12"
        initial={reduce ? false : contentEnter.initial}
        animate={contentEnter.animate}
      >
        <div className="flex flex-col justify-center gap-6 border-b border-rule/70 pb-10 md:border-b-0 md:border-r md:pb-0 md:pr-12">
          <div className="space-y-3">
            <BrandMark className="size-12 sm:size-14" />
            <p className="text-[13px] font-semibold tracking-[-0.02em] text-mute">
              Continue to CodeCall
            </p>
          </div>

          <div className="space-y-3">
            {googleEnabled ? (
              <>
                {/*
                  Custom face for dark mode: GIS iframe stays clickable on top
                  (near-invisible) so we never show Google's white outline chip.
                */}
                <div
                  className={cn(
                    "relative h-10 w-[220px]",
                    busy && "pointer-events-none opacity-60",
                  )}
                >
                  <div
                    className={cn(
                      "pointer-events-none absolute inset-0 flex items-center justify-center gap-2.5 rounded-md border text-[14px] font-semibold tracking-[-0.015em]",
                      dark
                        ? "border-rule bg-[#131314] text-[#e3e3e3]"
                        : "border-rule bg-elevated text-ink",
                      !gisReady && "opacity-70",
                    )}
                    aria-hidden
                  >
                    <GoogleMark className="size-4 shrink-0" />
                    Sign in with Google
                  </div>
                  <div
                    ref={btnHost}
                    className="absolute inset-0 z-10 overflow-hidden opacity-[0.011] [&_div]:!h-full [&_div]:!w-full [&_iframe]:!h-full [&_iframe]:!min-h-full [&_iframe]:!w-full"
                  />
                </div>
                <p className="max-w-xs text-[13px] font-medium leading-snug text-mute">
                  Sign in with Google to open a session and keep provider keys in
                  your encrypted wallet.
                </p>
              </>
            ) : (
              <p className="max-w-sm rounded-md bg-fill px-3 py-3 text-[13px] font-medium leading-snug text-mute">
                Google sign-in is not configured on this server yet. Set{" "}
                <code className="font-mono text-[12px] text-ink">
                  GOOGLE_CLIENT_ID
                </code>{" "}
                and reload.
              </p>
            )}
            {error ? (
              <p role="alert" className="text-[12px] font-medium text-danger">
                {error}
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col justify-center gap-3">
          <h1 className="font-display text-[clamp(1.85rem,5vw,3rem)] font-bold leading-[1.05] tracking-[-0.04em] text-ink">
            Sign up to talk to any public repo
          </h1>
          <p className="type-body max-w-md text-[15px] text-mute sm:text-[16px]">
            Short spoken answers with real file cites. Bring your own keys.
            They stay in your wallet after you sign in.
          </p>
        </div>
      </motion.section>
    </main>
  );
}
