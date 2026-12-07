import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "../../lib/cn";

export type SelectOption = {
  value: string;
  label: string;
  disabled?: boolean;
};

type SelectProps = {
  id?: string;
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  size?: "sm" | "md";
  className?: string;
  "aria-label"?: string;
};

const triggerSize = {
  // ≥44px on mobile for touch; denser on sm+
  sm: "h-11 px-3 text-[16px] sm:h-9 sm:text-[13px]",
  md: "h-11 px-3.5 text-[16px] sm:h-10 sm:text-[14px]",
} as const;

/**
 * Styled listbox — Radix portal menu, not a native `<select>`.
 */
export function Select({
  id,
  value,
  onValueChange,
  options,
  placeholder = "Select…",
  disabled,
  required,
  size = "md",
  className,
  "aria-label": ariaLabel,
}: SelectProps) {
  // Radix needs the controlled value to match an Item exactly.
  const safeValue =
    value && options.some((o) => o.value === value) ? value : undefined;

  return (
    <SelectPrimitive.Root
      value={safeValue}
      onValueChange={onValueChange}
      disabled={disabled}
      required={required}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          "group flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-md border border-rule/80 bg-elevated font-semibold tracking-[-0.015em] text-ink outline-none",
          "transition-[border-color,box-shadow,background-color] duration-[160ms] [transition-timing-function:cubic-bezier(0.23,1,0.32,1)]",
          "hover:border-ink/35",
          "focus-visible:border-ink focus-visible:shadow-[0_0_0_3px_var(--accent-soft)]",
          "data-[placeholder]:font-medium data-[placeholder]:text-mute",
          "disabled:cursor-not-allowed disabled:opacity-50",
          "data-[state=open]:border-ink data-[state=open]:shadow-[0_0_0_3px_var(--accent-soft)]",
          "[&>span]:min-w-0 [&>span]:truncate [&>span]:text-left",
          triggerSize[size],
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon asChild>
          <ChevronDown
            className="size-3.5 shrink-0 text-mute transition-transform duration-[160ms] [transition-timing-function:cubic-bezier(0.23,1,0.32,1)] group-data-[state=open]:rotate-180"
            strokeWidth={2.25}
            aria-hidden
          />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          collisionPadding={12}
          className={cn(
            "z-50 max-h-[min(18rem,var(--radix-select-content-available-height))] w-[var(--radix-select-trigger-width)] overflow-hidden",
            "rounded-md border border-rule bg-elevated shadow-[0_12px_40px_rgba(0,0,0,0.16)]",
            "data-[state=open]:animate-none",
          )}
        >
          <SelectPrimitive.Viewport className="p-1 sm:p-1.5">
            {options.map((o) => (
              <SelectPrimitive.Item
                key={o.value}
                value={o.value}
                disabled={o.disabled}
                className={cn(
                  "relative flex min-h-11 cursor-pointer items-center gap-2 rounded-md py-2.5 pr-3 pl-8 text-[15px] font-semibold tracking-[-0.01em] text-ink outline-none select-none sm:min-h-0 sm:py-2 sm:text-[13px]",
                  "data-[highlighted]:bg-fill data-[highlighted]:text-ink",
                  "data-[disabled]:pointer-events-none data-[disabled]:opacity-40",
                  "data-[state=checked]:bg-accent-soft",
                )}
              >
                <span className="absolute left-2.5 inline-flex size-3.5 items-center justify-center">
                  <SelectPrimitive.ItemIndicator>
                    <Check
                      className="size-3.5 text-ink"
                      strokeWidth={2.5}
                      aria-hidden
                    />
                  </SelectPrimitive.ItemIndicator>
                </span>
                <SelectPrimitive.ItemText>
                  <span className="block truncate">{o.label}</span>
                </SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
