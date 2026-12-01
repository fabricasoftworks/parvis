import { IDSchema } from "@parvis/core/drizzle";
import * as Schedule from "@parvis/core/schedule";
import {
  DAY_NAMES,
  formatTime12Hour,
  scheduleOverrideActionValues,
  scheduleTypeValues,
} from "@parvis/core/schedule";
import type { ScheduleOverrideAction, ScheduleType } from "@parvis/core/schedule";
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
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import * as Schema from "effect/Schema";
import * as React from "react";
import { loadAdminParishOverview, runAdminEffect } from "../lib/parish-server.ts";

const RuleIdInput = Schema.Struct({ id: IDSchema("scheduleRule") });
const OverrideIdInput = Schema.Struct({ id: IDSchema("scheduleOverride") });

const fetchSchedules = createServerFn({ method: "GET" }).handler(async () => {
  const { snapshot } = await loadAdminParishOverview();
  return {
    rules: snapshot.scheduleRules,
    overrides: snapshot.scheduleOverrides,
    churches: snapshot.churches,
  };
});

const createScheduleRuleFn = createServerFn({ method: "POST" })
  .validator((data: Schedule.CreateScheduleRuleInput) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(Schedule.CreateScheduleRuleInput)(data);
    const { data: created } = await runAdminEffect(Schedule.createRule(validated));
    return created;
  });

const deleteScheduleRuleFn = createServerFn({ method: "POST" })
  .validator((data: { readonly id: string }) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(RuleIdInput)(data);
    const { data: deletedId } = await runAdminEffect(Schedule.softDeleteRule(validated.id));
    return { deletedId };
  });

const createScheduleOverrideFn = createServerFn({ method: "POST" })
  .validator((data: Schedule.CreateScheduleOverrideInput) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(Schedule.CreateScheduleOverrideInput)(data);
    const { data: created } = await runAdminEffect(Schedule.createOverride(validated));
    return created;
  });

const deleteScheduleOverrideFn = createServerFn({ method: "POST" })
  .validator((data: { readonly id: string }) => data)
  .handler(async ({ data }) => {
    const validated = Schema.decodeSync(OverrideIdInput)(data);
    const { data: deletedId } = await runAdminEffect(Schedule.softDeleteOverride(validated.id));
    return { deletedId };
  });

export const Route = createFileRoute("/schedules")({
  loader: () => fetchSchedules(),
  component: SchedulesAdminPage,
});

function SchedulesAdminPage() {
  const { rules, overrides, churches } = Route.useLoaderData();
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [activeForm, setActiveForm] = React.useState<"none" | "rule" | "override">("none");
  const [busy, setBusy] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState<string | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // New rule form state
  const [ruleType, setRuleType] = React.useState<ScheduleType>("mass");
  const [ruleTitle, setRuleTitle] = React.useState("Sunday Mass");
  const [ruleDayOfWeek, setRuleDayOfWeek] = React.useState(0);
  const [ruleStartTime, setRuleStartTime] = React.useState("09:00");
  const [ruleEndTime, setRuleEndTime] = React.useState("");
  const [ruleLanguage, setRuleLanguage] = React.useState("English");
  const [ruleLocation, setRuleLocation] = React.useState("Main Church");
  const [ruleChurchId, setRuleChurchId] = React.useState("");

  // New override form state
  const [overrideDate, setOverrideDate] = React.useState("2026-12-08");
  const [overrideType, setOverrideType] = React.useState<ScheduleType>("mass");
  const [overrideAction, setOverrideAction] = React.useState<ScheduleOverrideAction>("add");
  const [overrideTitle, setOverrideTitle] = React.useState("Immaculate Conception Holy Day Mass");
  const [overrideStartTime, setOverrideStartTime] = React.useState("19:00");
  const [overrideLocation, setOverrideLocation] = React.useState("Main Church");
  const [overrideReason, setOverrideReason] = React.useState(
    "Solemnity of the Immaculate Conception (Holy Day of Obligation)",
  );
  const [overrideChurchId, setOverrideChurchId] = React.useState("");

  const churchNameById = React.useMemo(
    () => new Map(churches.map((c) => [c.id, c.name])),
    [churches],
  );

  const filteredRules = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return rules;
    }
    return rules.filter(
      (r) =>
        r.title.toLowerCase().includes(q) ||
        r.language.toLowerCase().includes(q) ||
        r.location.toLowerCase().includes(q) ||
        DAY_NAMES[r.dayOfWeek]?.toLowerCase().includes(q),
    );
  }, [query, rules]);

  async function handleCreateRule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await createScheduleRuleFn({
        data: {
          churchId: ruleChurchId !== "" ? ruleChurchId : null,
          type: ruleType,
          title: ruleTitle.trim(),
          dayOfWeek: ruleDayOfWeek,
          startTime: ruleStartTime,
          endTime: ruleEndTime.trim() !== "" ? ruleEndTime.trim() : null,
          language: ruleLanguage.trim() || "English",
          location: ruleLocation.trim() || "Main Church",
        },
      });
      setActiveForm("none");
      setStatusMessage(`Added "${ruleTitle.trim()}" to the recurring weekly schedule.`);
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to save schedule rule.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteRule(id: string, title: string) {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await deleteScheduleRuleFn({ data: { id } });
      setStatusMessage(`Archived recurring rule "${title}".`);
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to archive schedule rule.");
    } finally {
      setBusy(false);
    }
  }

  async function handleCreateOverride(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await createScheduleOverrideFn({
        data: {
          churchId: overrideChurchId !== "" ? overrideChurchId : null,
          date: overrideDate,
          type: overrideType,
          action: overrideAction,
          title: overrideTitle.trim() !== "" ? overrideTitle.trim() : null,
          startTime: overrideStartTime.trim() !== "" ? overrideStartTime.trim() : null,
          location: overrideLocation.trim() !== "" ? overrideLocation.trim() : null,
          reason: overrideReason.trim(),
        },
      });
      setActiveForm("none");
      setStatusMessage(`Saved schedule override for ${overrideDate}.`);
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to save override.");
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteOverride(id: string, date: string) {
    setBusy(true);
    setErrorMessage(null);
    setStatusMessage(null);
    try {
      await deleteScheduleOverrideFn({ data: { id } });
      setStatusMessage(`Archived schedule override for ${date}.`);
      await router.invalidate();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Failed to archive override.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <ParvisSectionHeader
        title="Mass, Confession & Adoration"
        description="Recurring weekly schedule rules paired with date-specific Holy Day and weather overrides."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <ParvisButton
              variant="secondary"
              onClick={() => setActiveForm((prev) => (prev === "override" ? "none" : "override"))}
            >
              {activeForm === "override" ? "Close Override Form" : "Add Holy Day Override"}
            </ParvisButton>
            <ParvisButton
              onClick={() => setActiveForm((prev) => (prev === "rule" ? "none" : "rule"))}
            >
              {activeForm === "rule" ? "Close Rule Form" : "New Schedule Rule"}
            </ParvisButton>
          </div>
        }
      />

      {statusMessage !== null && (
        <div className="rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border)] bg-[var(--parvis-surface-subtle)] px-4 py-2.5 text-sm text-[var(--parvis-ink)]">
          {statusMessage}
        </div>
      )}

      {errorMessage !== null && (
        <div className="rounded-[var(--parvis-radius-sm)] border border-red-300 bg-red-50 px-4 py-2.5 text-sm text-red-900">
          {errorMessage}
        </div>
      )}

      {activeForm === "rule" && (
        <ParvisCard>
          <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
            Add Recurring Schedule Rule
          </h2>
          <form
            onSubmit={(e) => {
              void handleCreateRule(e);
            }}
            className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Liturgy Type
              <select
                value={ruleType}
                onChange={(e) => {
                  const found = scheduleTypeValues.find((v) => v === e.target.value);
                  if (found !== undefined) {
                    setRuleType(found);
                  }
                }}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              >
                {scheduleTypeValues.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Title
              <input
                type="text"
                required
                value={ruleTitle}
                onChange={(e) => setRuleTitle(e.target.value)}
                placeholder="Sunday Mass"
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Day of Week
              <select
                value={String(ruleDayOfWeek)}
                onChange={(e) => setRuleDayOfWeek(Number(e.target.value))}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              >
                {DAY_NAMES.map((day, index) => (
                  <option key={day} value={String(index)}>
                    {day}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Start Time (24h HH:MM)
              <input
                type="time"
                required
                value={ruleStartTime}
                onChange={(e) => setRuleStartTime(e.target.value)}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              End Time (optional)
              <input
                type="time"
                value={ruleEndTime}
                onChange={(e) => setRuleEndTime(e.target.value)}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Language
              <input
                type="text"
                required
                value={ruleLanguage}
                onChange={(e) => setRuleLanguage(e.target.value)}
                placeholder="English"
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Location / Chapel
              <input
                type="text"
                required
                value={ruleLocation}
                onChange={(e) => setRuleLocation(e.target.value)}
                placeholder="Main Church"
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            {churches.length > 0 && (
              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Church Building (Pastorate)
                <select
                  value={ruleChurchId}
                  onChange={(e) => setRuleChurchId(e.target.value)}
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                >
                  <option value="">Default parish church</option>
                  {churches.map((church) => (
                    <option key={church.id} value={church.id}>
                      {church.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
              <ParvisButton type="submit" disabled={busy}>
                {busy ? "Saving..." : "Save Recurring Rule"}
              </ParvisButton>
              <ParvisButton
                type="button"
                variant="ghost"
                onClick={() => setActiveForm("none")}
                disabled={busy}
              >
                Cancel
              </ParvisButton>
            </div>
          </form>
        </ParvisCard>
      )}

      {activeForm === "override" && (
        <ParvisCard>
          <h2 className="font-[family-name:var(--parvis-font-serif)] text-lg font-semibold">
            Add Holy Day or Date Override
          </h2>
          <form
            onSubmit={(e) => {
              void handleCreateOverride(e);
            }}
            className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Date
              <input
                type="date"
                required
                value={overrideDate}
                onChange={(e) => setOverrideDate(e.target.value)}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Action
              <select
                value={overrideAction}
                onChange={(e) => {
                  const found = scheduleOverrideActionValues.find((v) => v === e.target.value);
                  if (found !== undefined) {
                    setOverrideAction(found);
                  }
                }}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              >
                {scheduleOverrideActionValues.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Liturgy Type
              <select
                value={overrideType}
                onChange={(e) => {
                  const found = scheduleTypeValues.find((v) => v === e.target.value);
                  if (found !== undefined) {
                    setOverrideType(found);
                  }
                }}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              >
                {scheduleTypeValues.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Title
              <input
                type="text"
                value={overrideTitle}
                onChange={(e) => setOverrideTitle(e.target.value)}
                placeholder="Holy Day Mass"
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Start Time (optional for cancellations)
              <input
                type="time"
                value={overrideStartTime}
                onChange={(e) => setOverrideStartTime(e.target.value)}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
              Location
              <input
                type="text"
                value={overrideLocation}
                onChange={(e) => setOverrideLocation(e.target.value)}
                placeholder="Main Church"
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            <label className="block text-xs font-medium text-[var(--parvis-ink-muted)] sm:col-span-2">
              Reason (shown to parishioners)
              <input
                type="text"
                required
                value={overrideReason}
                onChange={(e) => setOverrideReason(e.target.value)}
                className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
              />
            </label>

            {churches.length > 0 && (
              <label className="block text-xs font-medium text-[var(--parvis-ink-muted)]">
                Church Building
                <select
                  value={overrideChurchId}
                  onChange={(e) => setOverrideChurchId(e.target.value)}
                  className="mt-1 block w-full rounded-[var(--parvis-radius-sm)] border border-[var(--parvis-border-strong)] bg-[var(--parvis-surface)] px-3 py-2 text-sm text-[var(--parvis-ink)]"
                >
                  <option value="">All / Primary church</option>
                  {churches.map((church) => (
                    <option key={church.id} value={church.id}>
                      {church.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-3">
              <ParvisButton type="submit" disabled={busy}>
                {busy ? "Saving..." : "Save Override"}
              </ParvisButton>
              <ParvisButton
                type="button"
                variant="ghost"
                onClick={() => setActiveForm("none")}
                disabled={busy}
              >
                Cancel
              </ParvisButton>
            </div>
          </form>
        </ParvisCard>
      )}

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
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--parvis-border)]">
                {filteredRules.map((rule) => {
                  const churchName =
                    rule.churchId !== null ? churchNameById.get(rule.churchId) : undefined;
                  return (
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
                        {churchName !== undefined ? ` (${churchName})` : ""}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <ParvisButton
                          variant="ghost"
                          size="sm"
                          disabled={busy}
                          onClick={() => {
                            void handleDeleteRule(rule.id, rule.title);
                          }}
                        >
                          Archive
                        </ParvisButton>
                      </td>
                    </tr>
                  );
                })}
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
                  <div className="flex items-center gap-2">
                    <ParvisBadge tone="violet">{ovr.action}</ParvisBadge>
                    <ParvisButton
                      variant="ghost"
                      size="sm"
                      disabled={busy}
                      onClick={() => {
                        void handleDeleteOverride(ovr.id, ovr.date);
                      }}
                    >
                      Archive
                    </ParvisButton>
                  </div>
                </div>
              </ParvisCard>
            ))}
          </div>
        </TabsPanel>
      </Tabs>
    </div>
  );
}
