import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { motion, type HTMLMotionProps } from "motion/react";
import { forwardRef, useState } from "react";
import { HITSTOP_MS } from "../../lib/feel";
import { cn } from "../../lib/cn";

const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-full text-[15px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-blue/40 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      variant: {
        solid: "bg-blue text-snow hover:bg-blue-hover",
        ghost:
          "bg-transparent text-blue hover:bg-black/[0.04]",
        quiet:
          "bg-[#e8e8ed] text-ink hover:bg-[#dcdce0]",
      },
      size: {
        md: "px-4 py-2",
        lg: "px-5 py-2.5 text-[17px]",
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
        whileHover={disabled || frozen ? undefined : { scale: 1.02 }}
        whileTap={disabled ? undefined : { scale: 0.98 }}
        animate={frozen ? { scale: 0.98 } : { scale: 1 }}
        transition={{ type: "spring", stiffness: 500, damping: 32 }}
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
