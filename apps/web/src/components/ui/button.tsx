import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { motion, type HTMLMotionProps } from "motion/react";
import { forwardRef, useState } from "react";
import { HITSTOP_MS } from "../../lib/feel";
import { cn } from "../../lib/cn";

const buttonVariants = cva(
  "type-ui inline-flex cursor-pointer items-center justify-center gap-2 border text-[0.95rem] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-2 focus-visible:ring-offset-fog disabled:pointer-events-none disabled:opacity-35",
  {
    variants: {
      variant: {
        solid: "border-ink bg-ink text-snow hover:bg-cobalt hover:border-cobalt",
        ghost: "border-ink/80 bg-transparent text-ink hover:bg-ink hover:text-snow",
        signal:
          "border-cobalt bg-cobalt text-snow hover:bg-ink hover:border-ink",
      },
      size: {
        md: "px-4 py-3",
        lg: "px-5 py-3.5 font-semibold",
      },
    },
    defaultVariants: {
      variant: "ghost",
      size: "md",
    },
  },
);

type ButtonProps = HTMLMotionProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
    /** Brief hold at pressed scale so the click feels solid (hitstop). */
    hitstop?: boolean;
  };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      className,
      variant,
      size,
      asChild = false,
      disabled,
      hitstop = true,
      onPointerDown,
      ...props
    },
    ref,
  ) {
    const [frozen, setFrozen] = useState(false);

    if (asChild) {
      return (
        <Slot
          className={cn(buttonVariants({ variant, size }), className)}
          ref={ref}
          {...(props as object)}
        />
      );
    }

    return (
      <motion.button
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        disabled={disabled}
        whileHover={disabled || frozen ? undefined : { y: -2 }}
        whileTap={
          disabled
            ? undefined
            : frozen
              ? { scale: 0.96, y: 1 }
              : { scale: 0.96, y: 1 }
        }
        animate={frozen ? { scale: 0.96, y: 1 } : { scale: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 520, damping: 28 }}
        onPointerDown={(e) => {
          onPointerDown?.(e);
          if (!hitstop || disabled || e.button !== 0) return;
          setFrozen(true);
          window.setTimeout(() => setFrozen(false), HITSTOP_MS);
        }}
        {...props}
      />
    );
  },
);
