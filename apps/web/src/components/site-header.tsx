import { Mic } from "lucide-react";
import { NavLink } from "react-router-dom";
import { cn } from "../lib/cn";

const links = [
  { to: "/", label: "Home", end: true },
  { to: "/session", label: "Session" },
  { to: "/how", label: "How it works" },
] as const;

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-rule/70 bg-snow/80 backdrop-blur-xl">
      <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-5 sm:px-8 lg:px-10">
        <NavLink
          to="/"
          className="type-ui inline-flex items-center gap-2 text-[0.95rem] font-semibold tracking-[-0.03em] text-ink"
        >
          <span className="flex size-7 items-center justify-center border border-ink bg-ink text-snow">
            <Mic className="size-3.5" aria-hidden />
          </span>
          CodeCall
        </NavLink>

        <nav className="hidden items-center gap-1 sm:flex" aria-label="Primary">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={"end" in link ? link.end : false}
              className={({ isActive }) =>
                cn(
                  "type-ui rounded-sm px-3 py-1.5 text-[0.88rem] text-mute transition-colors hover:text-ink",
                  isActive && "bg-ink/[0.06] text-ink",
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <NavLink
          to="/session"
          className="type-ui border border-ink bg-ink px-3 py-1.5 text-[0.85rem] font-semibold text-snow transition-colors hover:border-cobalt hover:bg-cobalt"
        >
          Open session
        </NavLink>
      </div>

      <nav
        className="flex gap-1 overflow-x-auto border-t border-rule/50 px-5 py-2 sm:hidden"
        aria-label="Mobile"
      >
        {links.map((link) => (
          <NavLink
            key={link.to}
            to={link.to}
            end={"end" in link ? link.end : false}
            className={({ isActive }) =>
              cn(
                "type-ui whitespace-nowrap rounded-sm px-3 py-1.5 text-[0.85rem] text-mute",
                isActive && "bg-ink/[0.06] text-ink",
              )
            }
          >
            {link.label}
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
