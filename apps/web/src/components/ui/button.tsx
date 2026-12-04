import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { motion, type HTMLMotionProps } from "motion/react";
import { forwardRef, useState } from "react";
import { HITSTOP_MS } from "../../lib/feel";
import { cn } from "../../lib/cn";
import { springSnappy } from "../../lib/motion";

const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-full font-sans text-[15px] font-semibold tracking-[-0.015em] outline-none transition-[background-color,box-shadow,color] focus-visible:ring-2 focus-visible:ring-blue/45 focus-visible:ring-offset-2 focus-visible:ring-offset-fog disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      variant: {
        solid: "bg-blue text-white hover:bg-blue-hover",
        ghost: "bg-transparent text-blue hover:bg-blue-soft",
        quiet: "bg-fill text-ink hover:opacity-90",
      },
      size: {
        md: "px-4 py-2",
        lg: "px-6 py-2.5 text-[17px]",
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
        whileHover={disabled || frozen ? undefined : { y: -1, scale: 1.015 }}
        whileTap={disabled ? undefined : { scale: 0.975, y: 0 }}
        animate={frozen ? { scale: 0.975 } : { scale: 1, y: 0 }}
        transition={springSnappy}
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
