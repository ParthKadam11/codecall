import { Moon, Sun } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTheme } from "../hooks/useTheme";
import { cn } from "../lib/cn";

/** Compact Aceternity-style icon theme switch. */
export function ThemeToggle({ className }: { className?: string }) {
  const { theme, toggle } = useTheme();
  const reduce = useReducedMotion();
  const dark = theme === "dark";

  return (
    <button
      type="button"
      onClick={toggle}
      className={cn(
        "relative flex size-8 cursor-pointer items-center justify-center rounded-full text-mute transition-colors hover:bg-fill hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink/25",
        className,
      )}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={theme}
          className="absolute inset-0 flex items-center justify-center"
          initial={reduce ? false : { opacity: 0, rotate: -50, scale: 0.5 }}
          animate={{ opacity: 1, rotate: 0, scale: 1 }}
          exit={{ opacity: 0, rotate: 50, scale: 0.5 }}
          transition={{ type: "spring", stiffness: 420, damping: 28 }}
        >
          {dark ? (
            <Sun className="size-3.5" strokeWidth={2} aria-hidden />
          ) : (
            <Moon className="size-3.5" strokeWidth={2} aria-hidden />
          )}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
