import { NavLink } from "react-router-dom";
import { cn } from "../lib/cn";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 bg-fog/80 backdrop-blur-xl">
      <div className="mx-auto flex h-12 max-w-5xl items-center justify-between px-5 sm:px-6">
        <NavLink
          to="/"
          className="text-[17px] font-semibold tracking-[-0.02em] text-ink"
        >
          CodeCall
        </NavLink>
        <nav className="flex items-center gap-5 text-[13px]" aria-label="Primary">
          <NavLink
            to="/how"
            className={({ isActive }) =>
              cn("text-mute transition-colors hover:text-ink", isActive && "text-ink")
            }
          >
            How
          </NavLink>
          <NavLink
            to="/session"
            className={({ isActive }) =>
              cn(
                "rounded-full px-3.5 py-1.5 font-medium transition-colors",
                isActive
                  ? "bg-ink text-snow"
                  : "bg-blue text-snow hover:bg-blue-hover",
              )
            }
          >
            Start
          </NavLink>
        </nav>
      </div>
    </header>
  );
}
