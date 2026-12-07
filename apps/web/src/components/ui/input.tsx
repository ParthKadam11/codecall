import { forwardRef, type ComponentPropsWithoutRef } from "react";
import { cn } from "../../lib/cn";

type InputProps = ComponentPropsWithoutRef<"input">;

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      className={cn(
        "w-full min-w-0 rounded-md border border-rule bg-elevated px-3.5 py-2.5 text-base font-medium leading-normal tracking-[-0.011em] text-ink outline-none sm:text-[15px]",
        "placeholder:font-medium placeholder:text-mute/65",
        "transition-[border-color,box-shadow] duration-[160ms] [transition-timing-function:cubic-bezier(0.23,1,0.32,1)]",
        "hover:border-rule",
        "focus-visible:border-ink focus-visible:shadow-[0_0_0_3px_var(--accent-soft)]",
        className,
      )}
      {...props}
    />
  );
});
