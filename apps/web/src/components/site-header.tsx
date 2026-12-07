import { Settings } from "lucide-react";
import { useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { cn } from "../lib/cn";
import { BrandMark } from "./BrandMark";
import { SettingsModal } from "./SettingsModal";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const { pathname } = useLocation();
  const isHome = pathname === "/";
  const showAppChrome = !isHome;

  return (
    <>
      <header
        className={cn(
          "z-40 bg-fog",
          isHome
            ? "relative"
            : "sticky top-0 border-b border-rule/80 backdrop-blur-md",
        )}
      >
        <div className="shell flex h-12 items-center justify-between gap-4 sm:h-14">
          <NavLink
            to="/"
            className="group flex items-center gap-2.5 text-ink transition-opacity hover:opacity-75 focus-visible:rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
          >
            <BrandMark className="size-7" />
            <span className="font-display text-[15px] font-bold tracking-[-0.03em] sm:text-[16px]">
              CodeCall
            </span>
          </NavLink>

          <div className="flex items-center gap-2 sm:gap-2.5">
            <nav
              className="flex items-center gap-1 text-[13px] font-semibold tracking-[-0.015em]"
              aria-label="Primary"
            >
              {showAppChrome ? (
                <NavLink
                  to="/how"
                  className={({ isActive }) =>
                    cn(
                      "rounded-md px-2.5 py-1.5 text-mute transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25",
                      isActive && "text-ink",
                    )
                  }
                >
                  How it works
                </NavLink>
              ) : null}
              <NavLink
                to="/session"
                className={({ isActive }) =>
                  cn(
                    "inline-flex h-8 items-center rounded-md border px-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25",
                    isActive
                      ? "border-ink bg-ink text-fog"
                      : "border-ink text-ink hover:bg-ink hover:text-fog",
                  )
                }
              >
                Open session
              </NavLink>
            </nav>

            {showAppChrome ? (
              <div className="flex items-center gap-0.5">
                <ThemeToggle className="size-8" />
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="relative flex size-8 cursor-pointer items-center justify-center rounded-md text-mute transition-colors hover:bg-fill hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
                  aria-label="Open settings"
                >
                  <Settings className="size-3.5" strokeWidth={2} aria-hidden />
                </button>
              </div>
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
