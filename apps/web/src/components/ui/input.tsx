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
        "w-full min-w-0 rounded-lg border border-rule/70 bg-elevated px-3.5 py-2.5 text-[15px] font-medium leading-normal tracking-[-0.011em] text-ink outline-none",
        "placeholder:font-medium placeholder:text-mute/65",
        "transition-[border-color,box-shadow] duration-150 ease-out",
        "hover:border-rule",
        "focus-visible:border-ink focus-visible:shadow-[0_0_0_3px_var(--accent-soft)]",
        className,
      )}
      {...props}
    />
  );
});
