import { motion } from "motion/react";
import { forwardRef, useState, type ComponentPropsWithoutRef } from "react";
import { cn } from "../../lib/cn";

type InputProps = ComponentPropsWithoutRef<"input">;

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, onFocus, onBlur, ...props },
  ref,
) {
  const [focused, setFocused] = useState(false);

  return (
    <div className="relative w-full min-w-0">
      <input
        ref={ref}
        className={cn(
          "type-ui w-full border border-ink/85 bg-white/75 px-4 py-3.5 text-[1.02rem] text-ink outline-none backdrop-blur-sm transition-[border-color,background-color] duration-200 placeholder:text-mute/70 focus:border-cobalt focus:bg-white",
          className,
        )}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...props}
      />
      <motion.span
        aria-hidden
        className="pointer-events-none absolute inset-x-0 -bottom-px h-0.5 origin-left bg-cobalt"
        initial={false}
        animate={{ scaleX: focused ? 1 : 0, opacity: focused ? 1 : 0 }}
        transition={{ type: "spring", stiffness: 380, damping: 32 }}
      />
    </div>
  );
});
