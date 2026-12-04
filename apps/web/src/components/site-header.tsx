import { NavLink } from "react-router-dom";
import { cn } from "../lib/cn";
import { LiquidThemeToggle } from "./bencho/LiquidThemeToggle";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 bg-fog/85 backdrop-blur-xl">
      <div className="mx-auto flex h-12 max-w-5xl items-center justify-between px-5 sm:px-6">
        <NavLink
          to="/"
          className="font-display text-[17px] font-semibold tracking-[-0.03em] text-ink transition-opacity hover:opacity-70"
        >
          CodeCall
        </NavLink>
        <div className="flex items-center gap-2.5">
          <nav
            className="flex items-center gap-0.5 text-[13px] font-semibold tracking-[-0.01em]"
            aria-label="Primary"
          >
            <NavLink
              to="/how"
              className={({ isActive }) =>
                cn(
                  "rounded-full px-3 py-1.5 text-mute transition-colors hover:text-ink",
                  isActive && "text-ink",
                )
              }
            >
              How
            </NavLink>
            <NavLink
              to="/session"
              className={({ isActive }) =>
                cn(
                  "rounded-full px-3.5 py-1.5 transition-colors",
                  isActive
                    ? "bg-ink text-fog"
                    : "bg-blue text-white hover:bg-blue-hover",
                )
              }
            >
              Start
            </NavLink>
          </nav>
          <div className="origin-center scale-[0.62]">
            <LiquidThemeToggle />
          </div>
        </div>
      </div>
    </header>
  );
}
