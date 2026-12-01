import { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab } from "@ui-sdk/react/tabs";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { createParts } from "@ui-sdk/react/primitive";
import type * as React from "react";
import { searchFieldPrimitive } from "../primitives/search-field.ts";

export { Tabs, TabsIndicator, TabsList, TabsPanel, TabsTab };
export { Switch, SwitchThumb };

const searchParts = createParts(searchFieldPrimitive, {
  input: "input",
  clear: "button",
});

export interface ParvisSearchFieldProps {
  placeholder?: string;
  onQueryChange?: (value: string) => void;
  className?: string;
}

export function ParvisSearchField({
  placeholder = "Search parish records...",
  onQueryChange,
  className = "",
}: ParvisSearchFieldProps) {
  return (
    <searchParts.Root>
      <div
        className={`relative flex items-center rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] focus-within:border-[var(--parvis-accent)] ${className}`.trim()}
      >
        <searchParts.Input
          placeholder={placeholder}
          onChange={(e: React.ChangeEvent<HTMLInputElement>) => onQueryChange?.(e.target.value)}
          className="w-full bg-transparent px-3 py-2 text-sm text-[var(--parvis-ink)] placeholder:text-[var(--parvis-ink-subtle)] focus:outline-none"
        />
        <searchParts.Clear
          onClick={() => onQueryChange?.("")}
          className="mr-2 rounded px-1.5 py-0.5 text-xs text-[var(--parvis-ink-muted)] hover:bg-[var(--parvis-surface-subtle)] cursor-pointer"
        >
          Clear
        </searchParts.Clear>
      </div>
    </searchParts.Root>
  );
}
