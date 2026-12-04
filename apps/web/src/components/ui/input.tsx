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
        "w-full min-w-0 rounded-[12px] border border-rule bg-snow px-3.5 py-2.5 text-[15px] text-ink outline-none transition-[border-color,box-shadow] placeholder:text-mute/80 focus:border-blue focus:shadow-[0_0_0_3px_rgba(0,113,227,0.2)]",
        className,
      )}
      {...props}
    />
  );
});
