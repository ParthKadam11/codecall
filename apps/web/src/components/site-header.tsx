import { LogOut, Settings } from "lucide-react";
import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../hooks/useAuth";
import { logout } from "../lib/auth";
import { cn } from "../lib/cn";
import { BrandMark } from "./BrandMark";
import { SettingsModal } from "./SettingsModal";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { pathname } = useLocation();
  const { signedIn, ready, user } = useAuth();
  const isHome = pathname === "/";
  const isSignup = pathname === "/signup" || pathname === "/login";
  const isSession = pathname === "/session";
  const showAppChrome = !isHome && !isSignup;

  return (
    <>
      <header
        className={cn(
          "z-40 shrink-0 bg-fog",
          isHome
            ? "relative"
            : "sticky top-0 border-b border-rule/80 backdrop-blur-md",
        )}
      >
        <div className="shell flex h-12 flex-nowrap items-center justify-between gap-2 sm:h-14 sm:gap-4">
          <NavLink
            to="/"
            className="group flex min-w-0 shrink items-center gap-2 text-ink transition-opacity hover:opacity-75 focus-visible:rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25 sm:gap-2.5"
          >
            <BrandMark className="size-7 shrink-0" />
            <span className="truncate font-display text-[15px] font-bold tracking-[-0.03em] sm:text-[16px]">
              CodeCall
            </span>
          </NavLink>

          <div className="flex shrink-0 flex-nowrap items-center gap-1 sm:gap-2.5">
            <nav
              className="flex flex-nowrap items-center gap-0.5 text-[13px] font-semibold tracking-[-0.015em] sm:gap-1"
              aria-label="Primary"
            >
              {showAppChrome ? (
                <NavLink
                  to="/how"
                  className={({ isActive }) =>
                    cn(
                      "hidden rounded-md px-2 py-1.5 text-mute transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25 sm:inline-flex",
                      isActive && "text-ink",
                    )
                  }
                >
                  How it works
                </NavLink>
              ) : null}

              {!ready ? (
                <span className="inline-flex h-8 items-center px-2.5 text-mute">
                  …
                </span>
              ) : isHome ? (
                // Dashboard: Sign up only when logged out — never Open session
                !signedIn ? (
                  <NavLink
                    to="/signup"
                    className={({ isActive }) =>
                      cn(
                        "inline-flex h-8 items-center rounded-md border px-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25 sm:px-3",
                        isActive
                          ? "border-ink bg-ink text-fog"
                          : "border-ink text-ink hover:bg-ink hover:text-fog",
                      )
                    }
                  >
                    Sign up
                  </NavLink>
                ) : null
              ) : isSignup || !signedIn ? (
                // Login / signup flow: never show Open session
                <NavLink
                  to="/signup"
                  className={({ isActive }) =>
                    cn(
                      "inline-flex h-8 items-center rounded-md border px-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25 sm:px-3",
                      isActive || isSignup
                        ? "border-ink bg-ink text-fog"
                        : "border-ink text-ink hover:bg-ink hover:text-fog",
                    )
                  }
                >
                  Sign up
                </NavLink>
              ) : (
                <NavLink
                  to="/session"
                  className={({ isActive }) =>
                    cn(
                      "inline-flex h-8 items-center rounded-md border px-2.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25 sm:px-3",
                      isActive
                        ? "border-ink bg-ink text-fog"
                        : "border-ink text-ink hover:bg-ink hover:text-fog",
                    )
                  }
                >
                  <span className="sm:hidden">
                    {isSession ? "Session" : "Open"}
                  </span>
                  <span className="hidden sm:inline">Open session</span>
                </NavLink>
              )}
            </nav>

            {showAppChrome || (signedIn && !isHome) ? (
              <div className="flex shrink-0 items-center gap-1 sm:gap-1.5">
                {signedIn && user ? (
                  <>
                    {user.picture ? (
                      <img
                        src={user.picture}
                        alt=""
                        className="size-7 rounded-full border border-rule object-cover"
                        referrerPolicy="no-referrer"
                      />
                    ) : null}
                    <button
                      type="button"
                      className="flex size-8 cursor-pointer items-center justify-center rounded-md text-mute transition-colors hover:bg-fill hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
                      aria-label="Sign out"
                      onClick={() => void logout()}
                    >
                      <LogOut className="size-3.5" strokeWidth={2} aria-hidden />
                    </button>
                  </>
                ) : null}
                {showAppChrome ? (
                  <>
                    <ThemeToggle className="size-8" />
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="relative flex size-8 cursor-pointer items-center justify-center rounded-md text-mute transition-colors hover:bg-fill hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
                      aria-label="Open settings"
                    >
                      <Settings
                        className="size-3.5"
                        strokeWidth={2}
                        aria-hidden
                      />
                    </button>
                  </>
                ) : null}
              </div>
            ) : isSignup ? (
              <ThemeToggle className="size-8" />
            ) : null}
          </div>
        </div>
      </header>
      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
      />
    </>
  );
}
