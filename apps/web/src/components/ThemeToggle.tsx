import { Moon, Sun } from "lucide-react";
import { useTheme } from "../hooks/useTheme";
import { cn } from "../lib/cn";

/** Compact theme switch. Both icons stay mounted and crossfade in place. */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const dark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        "relative text-mute transition-[transform,background-color,color,opacity] duration-[160ms] [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] hover:bg-fill hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25 active:scale-[0.97]",
        !className?.includes("touch-icon") && "touch-icon",
        className,
      )}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
    >
      <Sun
        className={cn(
          "pointer-events-none absolute inset-0 m-auto size-4 transition-opacity duration-[160ms] [transition-timing-function:cubic-bezier(0.23,1,0.32,1)]",
          dark ? "opacity-100" : "opacity-0",
        )}
        strokeWidth={2}
        aria-hidden
      />
      <Moon
        className={cn(
          "pointer-events-none absolute inset-0 m-auto size-4 transition-opacity duration-[160ms] [transition-timing-function:cubic-bezier(0.23,1,0.32,1)]",
          dark ? "opacity-0" : "opacity-100",
        )}
        strokeWidth={2}
        aria-hidden
      />
    </button>
  );
}
