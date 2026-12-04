import { Moon, Sun } from "lucide-react";
import { useTheme } from "../hooks/useTheme";
import { cn } from "../lib/cn";

/** Compact theme switch — both icons stay mounted and crossfade in place. */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        "relative flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-mute transition-colors hover:bg-fill hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25",
        className,
      )}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
    >
      <Sun
        className={cn(
          "pointer-events-none absolute size-3.5 transition-opacity duration-200",
          dark ? "opacity-100" : "opacity-0",
        )}
        strokeWidth={2}
        aria-hidden
      />
      <Moon
        className={cn(
          "pointer-events-none absolute size-3.5 transition-opacity duration-200",
          dark ? "opacity-0" : "opacity-100",
        )}
        strokeWidth={2}
        aria-hidden
      />
    </button>
  );
}
