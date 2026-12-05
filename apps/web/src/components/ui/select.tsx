import { ChevronDown } from "lucide-react";
import { forwardRef, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { cn } from "../../lib/cn";

type SelectProps = Omit<ComponentPropsWithoutRef<"select">, "size"> & {
  size?: "sm" | "md";
  /** Optional leading adornment inside the control */
  leading?: ReactNode;
};

const sizeClass = {
  sm: "h-8 rounded-full pl-2.5 pr-7 text-[12px]",
  md: "h-10 rounded-2xl pl-3 pr-9 text-[14px]",
} as const;

const chevronClass = {
  sm: "right-2 size-3",
  md: "right-3 size-3.5",
} as const;

/**
 * Native select with product chrome: shared radius/focus with Input,
 * custom chevron, no browser default arrow.
 */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  function Select(
    { className, size = "md", leading, children, disabled, ...props },
    ref,
  ) {
    return (
      <div className={cn("relative w-full min-w-0", disabled && "opacity-50")}>
        {leading ? (
          <span className="pointer-events-none absolute top-1/2 left-2.5 z-[1] -translate-y-1/2 text-mute">
            {leading}
          </span>
        ) : null}
        <select
          ref={ref}
          disabled={disabled}
          className={cn(
            "w-full min-w-0 cursor-pointer appearance-none border border-rule/70 bg-elevated font-medium tracking-[-0.011em] text-ink outline-none",
            "transition-[border-color,box-shadow,background-color] duration-150 ease-out",
            "hover:border-rule",
            "focus-visible:border-ink focus-visible:shadow-[0_0_0_3px_var(--accent-soft)]",
            "disabled:cursor-not-allowed",
            sizeClass[size],
            leading && (size === "sm" ? "pl-7" : "pl-9"),
            className,
          )}
          {...props}
        >
          {children}
        </select>
        <ChevronDown
          className={cn(
            "pointer-events-none absolute top-1/2 -translate-y-1/2 text-mute",
            chevronClass[size],
          )}
          strokeWidth={2.25}
          aria-hidden
        />
      </div>
    );
  },
);
