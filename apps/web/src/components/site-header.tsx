import { Settings } from "lucide-react";
import { useState } from "react";
import { NavLink } from "react-router-dom";
import { cn } from "../lib/cn";
import { BrandMark } from "./BrandMark";
import { SettingsModal } from "./SettingsModal";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  const [settingsOpen, setSettingsOpen] = useState(false);

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-rule/40 bg-fog/85 backdrop-blur-xl">
        <div className="mx-auto flex h-12 max-w-5xl items-center justify-between px-5 sm:px-6">
          <NavLink
            to="/"
            className="group flex items-center gap-2.5 text-ink transition-opacity hover:opacity-70 focus-visible:rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
          >
            <BrandMark className="size-7" />
            <span className="font-display text-[17px] font-semibold tracking-[-0.03em]">
              CodeCall
            </span>
          </NavLink>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <nav
              className="flex items-center gap-0.5 text-[13px] font-semibold tracking-[-0.01em]"
              aria-label="Primary"
            >
              <NavLink
                to="/how"
                className={({ isActive }) =>
                  cn(
                    "rounded-full px-3 py-1.5 text-mute transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25",
                    isActive && "bg-fill/80 text-ink",
                  )
                }
              >
                How
              </NavLink>
              <NavLink
                to="/session"
                className={({ isActive }) =>
                  cn(
                    "rounded-full px-3.5 py-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25",
                    isActive
                      ? "bg-fill text-ink"
                      : "bg-accent text-fog hover:bg-accent-hover",
                  )
                }
              >
                Start
              </NavLink>
            </nav>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="relative flex size-8 cursor-pointer items-center justify-center rounded-full text-mute transition-colors hover:bg-fill hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25"
              aria-label="Open settings"
            >
              <Settings className="size-3.5" strokeWidth={2} aria-hidden />
            </button>
            <ThemeToggle />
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
