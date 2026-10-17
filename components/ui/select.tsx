"use client";

import * as React from "react";
import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils/cn";

// Radix items cannot use "" as a value; the empty choice ("All …", "—") maps to this.
const EMPTY = "__empty__";

export interface SelectOption {
  value: string;
  label: string;
}

/**
 * App-styled dropdown (trigger + floating list) used instead of the browser's native
 * <select> popup, so the open list looks the same everywhere. `value` "" = placeholder choice.
 */
export function Select({
  value,
  onValueChange,
  options,
  placeholder,
  emptyLabel,
  ariaLabel,
  id,
  name,
  disabled,
  highlightActive = false,
  className,
  contentClassName,
}: {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  /** Shown when nothing is chosen. */
  placeholder?: string;
  /** Adds a first item that clears the value (e.g. "All modes"). */
  emptyLabel?: string;
  ariaLabel?: string;
  id?: string;
  name?: string;
  disabled?: boolean;
  /** Tint the trigger when a non-empty value is chosen (filters). */
  highlightActive?: boolean;
  className?: string;
  contentClassName?: string;
}) {
  const items = emptyLabel !== undefined ? [{ value: EMPTY, label: emptyLabel }, ...options] : options;
  const current = value === "" ? (emptyLabel !== undefined ? EMPTY : undefined) : value;
  const selectedLabel = current === undefined ? undefined : items.find((o) => o.value === current)?.label;

  return (
    <SelectPrimitive.Root
      value={current}
      onValueChange={(v) => onValueChange(v === EMPTY ? "" : v)}
      disabled={disabled}
      name={name}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        className={cn(
          "group flex h-10 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-white pl-3 pr-2.5 text-left text-sm font-medium text-slate-700 shadow-[0_1px_2px_rgb(15_23_42/0.04)] outline-none transition-[border-color,box-shadow,background-color] duration-150",
          "hover:border-slate-300 focus-visible:border-primary/50 focus-visible:ring-2 focus-visible:ring-primary/30 data-[state=open]:border-primary/50 data-[state=open]:ring-2 data-[state=open]:ring-primary/20",
          "disabled:cursor-not-allowed disabled:opacity-50 data-[placeholder]:text-slate-400 md:h-9",
          highlightActive && value !== "" && "border-indigo-300 bg-indigo-50/60 text-indigo-800",
          className,
        )}
      >
        <span className="min-w-0 truncate">
          {/* Render the label ourselves so it also shows before hydration (Radix fills it only on the client). */}
          <SelectPrimitive.Value placeholder={placeholder ?? "Select…"}>{selectedLabel}</SelectPrimitive.Value>
        </span>
        <SelectPrimitive.Icon asChild>
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 transition-transform duration-200 group-data-[state=open]:rotate-180" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          collisionPadding={12}
          className={cn(
            "z-[70] max-h-[min(var(--radix-select-content-available-height),320px)] min-w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border border-slate-200 bg-white p-1.5 shadow-[0_12px_40px_-12px_rgb(15_23_42/0.35)]",
            "data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95",
            contentClassName,
          )}
        >
          <SelectPrimitive.Viewport className="max-h-[inherit] overflow-y-auto">
            {items.map((o) => (
              <SelectPrimitive.Item
                key={o.value}
                value={o.value}
                className={cn(
                  "relative flex min-h-[38px] cursor-pointer select-none items-center gap-2 rounded-lg py-2 pl-3 pr-9 text-sm text-slate-700 outline-none",
                  "data-[highlighted]:bg-slate-50 data-[highlighted]:text-slate-900 data-[state=checked]:bg-indigo-50 data-[state=checked]:font-semibold data-[state=checked]:text-indigo-700",
                  o.value === EMPTY && "text-slate-500",
                )}
              >
                <SelectPrimitive.ItemText>{o.label}</SelectPrimitive.ItemText>
                <SelectPrimitive.ItemIndicator className="absolute right-3 flex items-center">
                  <Check className="h-4 w-4 text-indigo-600" strokeWidth={2.5} />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
