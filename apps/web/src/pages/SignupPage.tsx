import { useEffect, useRef, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { motion, useReducedMotion } from "motion/react";
import { BrandMark } from "../components/BrandMark";
import { useAuth } from "../hooks/useAuth";
import { useTheme } from "../hooks/useTheme";
import { completeGoogleLogin } from "../lib/completeGoogleLogin";
import { renderGoogleButton } from "../lib/googleGis";
import { easeOutExpo } from "../lib/motion";

export function SignupPage() {
  const reduce = useReducedMotion();
  const navigate = useNavigate();
  const { theme } = useTheme();
  const { signedIn, ready, googleEnabled, googleClientId } = useAuth();
  const btnHost = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ready || !googleEnabled || !googleClientId || signedIn) return;
    if (!btnHost.current) return;
    let cancelled = false;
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
      { theme: theme === "dark" ? "filled_black" : "outline" },
    ).catch((err) => {
      setError(err instanceof Error ? err.message : "Google unavailable");
    });
    return () => {
      cancelled = true;
    };
  }, [ready, googleEnabled, googleClientId, signedIn, navigate, theme]);

  if (ready && signedIn) {
    return <Navigate to="/session" replace />;
  }

  return (
    <main className="shell flex flex-1 flex-col">
      <section className="page-fill page-y grid flex-1 grid-cols-1 gap-10 md:grid-cols-2 md:gap-12 md:items-center">
        <motion.div
          className="flex flex-col justify-center gap-6 border-b border-rule/70 pb-10 md:border-b-0 md:border-r md:pb-0 md:pr-12"
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, ease: easeOutExpo }}
        >
          <div className="space-y-3">
            <BrandMark className="size-12 sm:size-14" />
            <p className="text-[13px] font-semibold tracking-[-0.02em] text-mute">
              Continue to CodeCall
            </p>
          </div>

          <div className="space-y-3">
            {googleEnabled ? (
              <>
                <div
                  ref={btnHost}
                  className={busy ? "pointer-events-none opacity-60" : undefined}
                />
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
        </motion.div>

        <motion.div
          className="flex flex-col justify-center gap-3 md:pl-0"
          initial={reduce ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05, duration: 0.5, ease: easeOutExpo }}
        >
          <h1 className="font-display text-[clamp(1.85rem,5vw,3rem)] font-bold leading-[1.05] tracking-[-0.04em] text-ink">
            Sign up to talk to any public repo
          </h1>
          <p className="type-body max-w-md text-[15px] text-mute sm:text-[16px]">
            Short spoken answers with real file cites. Bring your own keys —
            they stay in your wallet after you sign in.
          </p>
        </motion.div>
      </section>
    </main>
  );
}
