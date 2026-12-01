import { DAY_NAMES, formatTime12Hour } from "@parvis/core/schedule";
import {
  ParvisBadge,
  ParvisButton,
  ParvisCard,
  ParvisSearchField,
  ParvisSectionHeader,
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
} from "@parvis/ui";
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import * as React from "react";
import { loadAdminParishOverview } from "../lib/parish-server.ts";

const fetchSchedules = createServerFn({ method: "GET" }).handler(async () => {
  const { snapshot } = await loadAdminParishOverview();
  return {
    rules: snapshot.scheduleRules,
    overrides: snapshot.scheduleOverrides,
  };
});

export const Route = createFileRoute("/schedules")({
  loader: () => fetchSchedules(),
  component: SchedulesAdminPage,
});

function SchedulesAdminPage() {
  const { rules, overrides } = Route.useLoaderData();
  const [query, setQuery] = React.useState("");

  const filteredRules = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rules;
    return rules.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.language.toLowerCase().includes(q) ||
        r.location.toLowerCase().includes(q) ||
        DAY_NAMES[r.dayOfWeek]?.toLowerCase().includes(q),
    );
  }, [query, rules]);

  return (
    <div className="space-y-6">
      <ParvisSectionHeader
        title="Mass, Confession & Adoration"
        description="Recurring weekly schedule rules paired with date-specific Holy Day and weather overrides."
        action={<ParvisButton>New Schedule Rule</ParvisButton>}
      />

      <Tabs defaultValue="recurring" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <TabsList className="inline-flex rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border)] bg-[var(--parvis-surface-subtle)] p-1">
            <TabsTab
              value="recurring"
              className="rounded px-3 py-1.5 text-xs font-medium text-[var(--parvis-ink-muted)] data-[selected]:bg-[var(--parvis-surface)] data-[selected]:text-[var(--parvis-ink)] data-[selected]:shadow-xs cursor-pointer"
            >
              Recurring Weekly ({rules.length})
            </TabsTab>
            <TabsTab
              value="overrides"
              className="rounded px-3 py-1.5 text-xs font-medium text-[var(--parvis-ink-muted)] data-[selected]:bg-[var(--parvis-surface)] data-[selected]:text-[var(--parvis-ink)] data-[selected]:shadow-xs cursor-pointer"
            >
              Holy Day &amp; Date Overrides ({overrides.length})
            </TabsTab>
          </TabsList>

          <ParvisSearchField
            placeholder="Filter by day, language, or chapel..."
            onQueryChange={setQuery}
            className="w-full sm:w-72"
          />
        </div>

        <TabsPanel value="recurring">
          <ParvisCard className="p-0 overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[var(--parvis-border)] bg-[var(--parvis-surface-subtle)] text-xs uppercase tracking-wider text-[var(--parvis-ink-subtle)]">
                <tr>
                  <th className="px-4 py-3">Day</th>
                  <th className="px-4 py-3">Time</th>
                  <th className="px-4 py-3">Liturgy</th>
                  <th className="px-4 py-3">Language &amp; Location</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--parvis-border)]">
                {filteredRules.map((rule) => (
                  <tr key={rule.id} className="hover:bg-[var(--parvis-bg)]">
                    <td className="px-4 py-3 font-medium">{DAY_NAMES[rule.dayOfWeek]}</td>
                    <td className="px-4 py-3">
                      {formatTime12Hour(rule.startTime)}
                      {rule.endTime ? ` – ${formatTime12Hour(rule.endTime)}` : ""}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{rule.title}</span>
                        <ParvisBadge>{rule.type}</ParvisBadge>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[var(--parvis-ink-muted)]">
                      {rule.language} · {rule.location}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ParvisCard>
        </TabsPanel>

        <TabsPanel value="overrides">
          <div className="space-y-3">
            {overrides.map((ovr) => (
              <ParvisCard key={ovr.id}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-semibold">
                      {ovr.date} · {ovr.title ?? ovr.type}
                    </p>
                    <p className="mt-1 text-xs text-[var(--parvis-ink-muted)]">
                      {ovr.startTime ? `${formatTime12Hour(ovr.startTime)} · ` : ""}
                      {ovr.location ?? "Main Church"} · {ovr.reason}
                    </p>
                  </div>
                  <ParvisBadge tone="violet">{ovr.action}</ParvisBadge>
                </div>
              </ParvisCard>
            ))}
          </div>
        </TabsPanel>
      </Tabs>
    </div>
  );
}
