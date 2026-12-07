import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "../../lib/cn";

const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-2 rounded-md font-sans text-[14px] font-semibold tracking-[-0.015em] outline-none transition-[transform,background-color,color] duration-[160ms] [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] focus-visible:ring-2 focus-visible:ring-ink/25 focus-visible:ring-offset-2 focus-visible:ring-offset-fog active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40",
  {
    variants: {
      variant: {
        solid: "bg-accent text-fog hover:bg-accent-hover",
        outline:
          "border border-ink/15 bg-fog text-ink hover:border-ink/35 hover:bg-fill",
        ghost: "bg-transparent text-ink hover:bg-accent-soft",
        quiet: "bg-fill text-ink hover:brightness-[0.97]",
      },
      size: {
        md: "min-h-11 px-3.5 py-2.5 sm:min-h-0 sm:py-2",
        lg: "h-11 px-5 text-[15px]",
      },
    },
    defaultVariants: {
      variant: "ghost",
      size: "md",
    },
  },
);

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  };

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    { className, variant, size, asChild = false, ...props },
    ref,
  ) {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      />
    );
  },
);
