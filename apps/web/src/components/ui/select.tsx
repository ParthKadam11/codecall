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
  sm: "h-9 rounded-xl px-3 text-[13px]",
  md: "h-10 rounded-2xl px-3.5 text-[14px]",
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
  return (
    <SelectPrimitive.Root
      value={value || undefined}
      onValueChange={onValueChange}
      disabled={disabled}
      required={required}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          "group flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 border border-rule/80 bg-elevated font-semibold tracking-[-0.015em] text-ink outline-none",
          "transition-[border-color,box-shadow,background-color] duration-150 ease-out",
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
            className="size-3.5 shrink-0 text-mute transition-transform duration-150 group-data-[state=open]:rotate-180"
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
            "rounded-2xl border border-rule/70 bg-elevated shadow-[0_12px_40px_rgba(0,0,0,0.16)]",
            "origin-[var(--radix-select-content-transform-origin)]",
            "data-[state=open]:opacity-100 data-[state=closed]:opacity-0",
            "transition-opacity duration-120 ease-out",
          )}
        >
          <SelectPrimitive.Viewport className="p-1.5">
            {options.map((o) => (
              <SelectPrimitive.Item
                key={o.value}
                value={o.value}
                disabled={o.disabled}
                className={cn(
                  "relative flex cursor-pointer items-center gap-2 rounded-xl py-2 pr-3 pl-8 text-[13px] font-semibold tracking-[-0.01em] text-ink outline-none select-none",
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
