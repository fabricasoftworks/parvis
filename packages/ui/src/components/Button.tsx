import { Button as UiButton } from "@ui-sdk/react/button";
import type * as React from "react";

export type ParvisButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ParvisButtonSize = "sm" | "md";

export interface ParvisButtonProps extends Omit<
  React.ComponentProps<typeof UiButton>,
  "className"
> {
  variant?: ParvisButtonVariant;
  size?: ParvisButtonSize;
  className?: string;
}

const variantClasses: Record<ParvisButtonVariant, string> = {
  primary:
    "bg-[var(--parvis-accent)] text-[var(--parvis-accent-ink)] hover:opacity-92 border border-transparent",
  secondary:
    "bg-[var(--parvis-surface)] text-[var(--parvis-ink)] hover:bg-[var(--parvis-surface-subtle)] border border-[var(--parvis-border-strong)]",
  ghost:
    "bg-transparent text-[var(--parvis-ink-muted)] hover:bg-[var(--parvis-surface-subtle)] hover:text-[var(--parvis-ink)] border border-transparent",
  danger: "bg-[var(--parvis-liturgy-red)] text-white hover:opacity-92 border border-transparent",
};

const sizeClasses: Record<ParvisButtonSize, string> = {
  sm: "px-3 py-1.5 text-xs font-medium",
  md: "px-4 py-2 text-sm font-medium",
};

export function ParvisButton({
  variant = "primary",
  size = "md",
  className = "",
  ...props
}: ParvisButtonProps) {
  return (
    <UiButton
      {...props}
      className={`inline-flex items-center justify-center gap-2 rounded-[var(--parvis-radius-sm)] transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed data-[pending]:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--parvis-accent)] ${variantClasses[variant]} ${sizeClasses[size]} ${className}`.trim()}
    />
  );
}
