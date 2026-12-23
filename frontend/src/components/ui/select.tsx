"use client";

import * as React from "react";
import { Select as SelectPrimitive } from "@base-ui/react/select";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

const EMPTY_SENTINEL = "__warka_select_empty__";

export interface SelectOption {
  value: string;
  label: React.ReactNode;
  disabled?: boolean;
}

export interface SelectProps {
  id?: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  onChange?: (event: React.ChangeEvent<HTMLSelectElement>) => void;
  options?: SelectOption[];
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  popupClassName?: string;
  children?: React.ReactNode;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
}

function extractText(node: React.ReactNode): string {
  if (typeof node === "string" || typeof node === "number") {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractText).join("");
  }
  if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return "";
}

function parseOptionChildren(children: React.ReactNode): SelectOption[] {
  const result: SelectOption[] = [];
  React.Children.forEach(children, (child) => {
    if (!child) return;
    if (Array.isArray(child)) {
      result.push(...parseOptionChildren(child));
      return;
    }
    if (React.isValidElement<{
      value?: string | number;
      disabled?: boolean;
      children?: React.ReactNode;
    }>(child)) {
      if (child.type === React.Fragment) {
        result.push(...parseOptionChildren(child.props.children));
        return;
      }
      if (child.type === "option") {
        const rawVal =
          child.props.value !== undefined
            ? String(child.props.value)
            : extractText(child.props.children);
        result.push({
          value: rawVal,
          label: child.props.children,
          disabled: child.props.disabled,
        });
      }
    }
  });
  return result;
}

function toInternalValue(val: string | undefined): string | undefined {
  if (val === undefined) return undefined;
  return val === "" ? EMPTY_SENTINEL : val;
}

function fromInternalValue(val: string | null): string {
  if (val === null || val === EMPTY_SENTINEL) return "";
  return val;
}

export function Select({
  id,
  name,
  value,
  defaultValue,
  onValueChange,
  onChange,
  options,
  placeholder,
  disabled = false,
  className,
  popupClassName,
  children,
  "aria-label": ariaLabel,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
}: SelectProps) {
  const parsedOptions = React.useMemo(
    () => options ?? parseOptionChildren(children),
    [options, children],
  );

  const selectedOption = React.useMemo(() => {
    if (value === undefined) return undefined;
    return parsedOptions.find((opt) => opt.value === value);
  }, [parsedOptions, value]);

  const handleInternalChange = React.useCallback(
    (nextInternal: string | null) => {
      const nextValue = fromInternalValue(nextInternal);
      onValueChange?.(nextValue);
      if (onChange) {
        onChange({
          target: { value: nextValue, name: name ?? "" },
          currentTarget: { value: nextValue, name: name ?? "" },
        } as unknown as React.ChangeEvent<HTMLSelectElement>);
      }
    },
    [onValueChange, onChange, name],
  );

  return (
    <SelectPrimitive.Root
      value={toInternalValue(value)}
      defaultValue={toInternalValue(defaultValue)}
      onValueChange={handleInternalChange}
      disabled={disabled}
      name={name}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-label={ariaLabel}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        className={cn(
          "group flex h-11 w-full min-w-0 cursor-pointer items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 py-2 text-left text-sm text-foreground transition-colors outline-none hover:border-primary/40 focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-2 aria-invalid:ring-destructive/20",
          className,
        )}
      >
        <SelectPrimitive.Value className="truncate">
          {selectedOption ? (
            selectedOption.label
          ) : placeholder ? (
            <span className="text-muted-foreground">{placeholder}</span>
          ) : (
            <span className="text-muted-foreground">Select...</span>
          )}
        </SelectPrimitive.Value>
        <SelectPrimitive.Icon className="shrink-0 text-muted-foreground transition-transform duration-150 group-data-[popup-open]:rotate-180">
          <ChevronDown className="size-4" aria-hidden="true" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>

      <SelectPrimitive.Portal>
        <SelectPrimitive.Positioner
          sideOffset={6}
          alignItemWithTrigger={false}
          className="z-[100] outline-none"
        >
          <SelectPrimitive.Popup
            className={cn(
              "max-h-64 min-w-[var(--anchor-width)] overflow-y-auto rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg outline-none",
              popupClassName,
            )}
          >
            <SelectPrimitive.List className="space-y-0.5">
              {parsedOptions.length === 0 ? (
                <div className="px-3 py-2 text-center text-xs text-muted-foreground">
                  No options available
                </div>
              ) : (
                parsedOptions.map((option) => {
                  const internalVal =
                    option.value === "" ? EMPTY_SENTINEL : option.value;
                  return (
                    <SelectPrimitive.Item
                      key={internalVal}
                      value={internalVal}
                      disabled={option.disabled}
                      className="flex min-h-9 cursor-pointer select-none items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-sm outline-none transition-colors data-[disabled]:pointer-events-none data-[disabled]:opacity-50 data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[selected]:bg-secondary/80 data-[selected]:font-medium data-[selected]:text-primary"
                    >
                      <SelectPrimitive.ItemText className="truncate">
                        {option.label}
                      </SelectPrimitive.ItemText>
                      <SelectPrimitive.ItemIndicator className="shrink-0 text-primary">
                        <Check className="size-4" aria-hidden="true" />
                      </SelectPrimitive.ItemIndicator>
                    </SelectPrimitive.Item>
                  );
                })
              )}
            </SelectPrimitive.List>
          </SelectPrimitive.Popup>
        </SelectPrimitive.Positioner>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

