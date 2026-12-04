import { NavLink } from "react-router-dom";
import { cn } from "../lib/cn";
import { BrandMark } from "./BrandMark";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 bg-fog/85 backdrop-blur-xl">
      <div className="mx-auto flex h-12 max-w-5xl items-center justify-between px-5 sm:px-6">
        <NavLink
          to="/"
          className="group flex items-center gap-2.5 text-ink transition-opacity hover:opacity-70"
        >
          <BrandMark className="size-7" />
          <span className="font-display text-[17px] font-semibold tracking-[-0.03em]">
            CodeCall
          </span>
        </NavLink>
        <div className="flex items-center gap-2">
          <nav
            className="flex items-center gap-0.5 text-[13px] font-semibold tracking-[-0.01em]"
            aria-label="Primary"
          >
            <NavLink
              to="/how"
              className={({ isActive }) =>
                cn(
                  "rounded-full px-3 py-1.5 text-mute transition-opacity hover:text-ink",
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
                  "rounded-full px-3.5 py-1.5 transition-opacity",
                  isActive
                    ? "bg-fill text-ink"
                    : "bg-accent text-fog hover:bg-accent-hover",
                )
              }
            >
              Start
            </NavLink>
          </nav>
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
