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
        "w-full min-w-0 rounded-2xl border border-rule bg-elevated px-4 py-3.5 text-[16px] font-medium leading-normal tracking-[-0.011em] text-ink outline-none placeholder:font-medium placeholder:text-mute/70 focus:border-ink focus:shadow-[0_0_0_3px_var(--accent-soft)]",
        className,
      )}
      {...props}
    />
  );
});
