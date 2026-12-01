import { formatTime12Hour, resolveEffectiveSchedule } from "@parvis/core/schedule";
import { ParvisBadge, ParvisButton, ParvisCard, ParvisSectionHeader } from "@parvis/ui";
import { Link, createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { loadAdminParishOverview } from "../lib/parish-server.ts";

const fetchOverview = createServerFn({ method: "GET" }).handler(async () => {
  return loadAdminParishOverview();
});

export const Route = createFileRoute("/")({
  loader: () => fetchOverview(),
  component: AdminOverviewPage,
});

function AdminOverviewPage() {
  const { snapshot, todayIso, liturgy, source } = Route.useLoaderData();
  const todayEntries = resolveEffectiveSchedule(
    todayIso,
    snapshot.scheduleRules,
    snapshot.scheduleOverrides,
  );

  const sourceLabel =
    source === "d1"
      ? "Cloudflare D1"
      : source === "turso"
        ? "Turso (libSQL)"
        : "Local SQLite (.parvis-dev.db)";

  return (
    <div className="space-y-8">
      <ParvisSectionHeader
        title={snapshot.profile.name}
        description={`${snapshot.profile.diocese ?? "Catholic Parish"} · Data source: ${sourceLabel}`}
        action={
          <div className="flex items-center gap-2">
            <ParvisBadge tone={liturgy.color}>
              {liturgy.seasonLabel}
              {liturgy.observance ? ` · ${liturgy.observance}` : ""}
            </ParvisBadge>
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <ParvisCard>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--parvis-ink-subtle)]">
            Active Schedule Rules
          </p>
          <p className="mt-2 font-[family-name:var(--parvis-font-serif)] text-3xl font-semibold">
            {snapshot.scheduleRules.length}
          </p>
          <p className="mt-1 text-xs text-[var(--parvis-ink-muted)]">
            {snapshot.scheduleOverrides.length} upcoming Holy Day overrides
          </p>
        </ParvisCard>

        <ParvisCard>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--parvis-ink-subtle)]">
            Weekly Bulletins
          </p>
          <p className="mt-2 font-[family-name:var(--parvis-font-serif)] text-3xl font-semibold">
            {snapshot.bulletins.length}
          </p>
          <p className="mt-1 text-xs text-[var(--parvis-ink-muted)]">
            Latest: {snapshot.bulletins[0]?.publishedForDate ?? "None"}
          </p>
        </ParvisCard>

        <ParvisCard>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--parvis-ink-subtle)]">
            Groups &amp; Ministries
          </p>
          <p className="mt-2 font-[family-name:var(--parvis-font-serif)] text-3xl font-semibold">
            {snapshot.groups.length}
          </p>
          <p className="mt-1 text-xs text-[var(--parvis-ink-muted)]">
            {snapshot.groups.filter((g) => g.subsiteEnabled).length} with sub-site hubs
          </p>
        </ParvisCard>

        <ParvisCard>
          <p className="text-xs font-medium uppercase tracking-wider text-[var(--parvis-ink-subtle)]">
            Active Notices
          </p>
          <p className="mt-2 font-[family-name:var(--parvis-font-serif)] text-3xl font-semibold">
            {snapshot.announcements.length}
          </p>
          <p className="mt-1 text-xs text-[var(--parvis-ink-muted)]">
            {snapshot.announcements.filter((a) => a.isPinned).length} pinned on homepage
          </p>
        </ParvisCard>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <ParvisCard>
          <div className="flex items-center justify-between border-b border-[var(--parvis-border)] pb-3">
            <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
              Today&apos;s Effective Schedule ({todayIso})
            </h2>
            <Link to="/schedules">
              <ParvisButton variant="ghost" size="sm">
                Manage →
              </ParvisButton>
            </Link>
          </div>
          {todayEntries.length === 0 ? (
            <p className="mt-4 text-sm text-[var(--parvis-ink-muted)]">
              No scheduled Masses, Confessions, or Adoration today.
            </p>
          ) : (
            <ul className="mt-4 space-y-2.5 text-sm">
              {todayEntries.map((entry) => (
                <li
                  key={entry.id}
                  className="flex items-center justify-between gap-3 rounded-[var(--parvis-radius-sm)] bg-[var(--parvis-surface-subtle)] px-3 py-2"
                >
                  <div>
                    <span className="font-semibold">{formatTime12Hour(entry.startTime)}</span> ·{" "}
                    {entry.title}
                    <p className="text-xs text-[var(--parvis-ink-muted)]">
                      {entry.location} · {entry.language}
                    </p>
                  </div>
                  <ParvisBadge>{entry.type}</ParvisBadge>
                </li>
              ))}
            </ul>
          )}
        </ParvisCard>

        <ParvisCard>
          <div className="flex items-center justify-between border-b border-[var(--parvis-border)] pb-3">
            <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
              Upcoming Holy Day Overrides
            </h2>
            <Link to="/schedules">
              <ParvisButton variant="secondary" size="sm">
                Add Override
              </ParvisButton>
            </Link>
          </div>
          <ul className="mt-4 space-y-3 text-sm">
            {snapshot.scheduleOverrides.map((ovr) => (
              <li
                key={ovr.id}
                className="border-b border-[var(--parvis-border)] pb-3 last:border-0 last:pb-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="font-semibold">
                    {ovr.date} · {ovr.title ?? ovr.type}
                  </p>
                  <ParvisBadge tone="violet">{ovr.action}</ParvisBadge>
                </div>
                <p className="mt-0.5 text-xs text-[var(--parvis-ink-muted)]">
                  {ovr.startTime ? `${formatTime12Hour(ovr.startTime)} · ` : ""}
                  {ovr.reason}
                </p>
              </li>
            ))}
          </ul>
        </ParvisCard>
      </div>
    </div>
  );
}
