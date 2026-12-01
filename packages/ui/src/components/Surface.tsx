import type * as React from "react";

export function ParvisCard({
  children,
  className = "",
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`rounded-[var(--parvis-radius-md)] border border-[var(--parvis-border)] bg-[var(--parvis-surface)] p-5 shadow-xs ${className}`.trim()}
    >
      {children}
    </div>
  );
}

export type BadgeTone = "neutral" | "violet" | "white" | "green" | "red" | "rose";

const badgeTones: Record<BadgeTone, string> = {
  neutral:
    "bg-[var(--parvis-surface-subtle)] text-[var(--parvis-ink-muted)] border-[var(--parvis-border)]",
  violet:
    "bg-[var(--parvis-liturgy-violet-soft)] text-[var(--parvis-liturgy-violet)] border-[#d7c6ea]",
  white:
    "bg-[var(--parvis-liturgy-white-soft)] text-[var(--parvis-liturgy-white)] border-[#e8d5a8]",
  green:
    "bg-[var(--parvis-liturgy-green-soft)] text-[var(--parvis-liturgy-green)] border-[#bddbc9]",
  red: "bg-[var(--parvis-liturgy-red-soft)] text-[var(--parvis-liturgy-red)] border-[#ebbebe]",
  rose: "bg-[var(--parvis-liturgy-rose-soft)] text-[var(--parvis-liturgy-rose)] border-[#e9c4d3]",
};

export function ParvisBadge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: React.ReactNode;
  tone?: BadgeTone;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badgeTones[tone]} ${className}`.trim()}
    >
      {children}
    </span>
  );
}

export function ParvisSectionHeader({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--parvis-border)] pb-4">
      <div>
        <h1 className="font-[family-name:var(--parvis-font-serif)] text-2xl font-semibold tracking-tight text-[var(--parvis-ink)]">
          {title}
        </h1>
        {description ? (
          <p className="mt-1 text-sm text-[var(--parvis-ink-muted)]">{description}</p>
        ) : null}
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </div>
  );
}
