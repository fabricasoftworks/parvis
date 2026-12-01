import { parseIsoDate } from "./liturgy.ts";
import type { ScheduleOverride, ScheduleRule, ScheduleType } from "./schedule.sql.ts";

export interface EffectiveScheduleEntry {
  readonly id: string;
  readonly sourceRuleId: string | null;
  readonly overrideId: string | null;
  readonly churchId: string | null;
  readonly date: string;
  readonly type: ScheduleType;
  readonly title: string;
  readonly startTime: string;
  readonly endTime: string | null;
  readonly language: string;
  readonly location: string;
  readonly notes: string | null;
  readonly isVigil: boolean;
  readonly status: "regular" | "modified" | "added" | "cancelled";
  readonly overrideReason: string | null;
}

export interface ResolveScheduleOptions {
  readonly filterType?: ScheduleType | undefined;
  readonly churchId?: string | undefined;
}

export const DAY_NAMES = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;

export function formatTime12Hour(time24: string): string {
  const [rawH, rawM] = time24.split(":");
  const h = Number(rawH ?? 0);
  const m = String(Number(rawM ?? 0)).padStart(2, "0");
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

/**
 * Resolve the exact effective schedule for a specific calendar date by applying
 * active date-specific overrides (`add` / `modify` / `cancel`) onto active recurring rules.
 * Supports filtering by liturgy type and/or specific church in multi-church pastorates.
 */
export function resolveEffectiveSchedule(
  isoDate: string,
  rules: ReadonlyArray<ScheduleRule>,
  overrides: ReadonlyArray<ScheduleOverride>,
  filterOrOptions?: ScheduleType | ResolveScheduleOptions,
): Array<EffectiveScheduleEntry> {
  const options: ResolveScheduleOptions =
    typeof filterOrOptions === "string" ? { filterType: filterOrOptions } : (filterOrOptions ?? {});

  const { filterType, churchId } = options;
  const dayOfWeek = parseIsoDate(isoDate).getUTCDay();

  const matchesChurch = (entryChurchId: string | null) =>
    churchId === undefined || entryChurchId === churchId;

  const dayOverrides = overrides.filter(
    (o) =>
      o.deletedAt === null &&
      o.date === isoDate &&
      (filterType === undefined || o.type === filterType) &&
      matchesChurch(o.churchId),
  );

  const overrideByRuleId = new Map<string, ScheduleOverride>();
  const addedOverrides: Array<ScheduleOverride> = [];

  for (const override of dayOverrides) {
    if (override.action === "add") {
      addedOverrides.push(override);
    } else if (override.replacesRuleId !== null) {
      overrideByRuleId.set(override.replacesRuleId, override);
    }
  }

  const entries: Array<EffectiveScheduleEntry> = [];

  const matchingRules = rules.filter(
    (r) =>
      r.deletedAt === null &&
      r.isActive &&
      r.dayOfWeek === dayOfWeek &&
      (filterType === undefined || r.type === filterType) &&
      matchesChurch(r.churchId),
  );

  for (const rule of matchingRules) {
    const override = overrideByRuleId.get(rule.id);
    if (override === undefined) {
      entries.push({
        id: `${rule.id}:${isoDate}`,
        sourceRuleId: rule.id,
        overrideId: null,
        churchId: rule.churchId,
        date: isoDate,
        type: rule.type,
        title: rule.title,
        startTime: rule.startTime,
        endTime: rule.endTime,
        language: rule.language,
        location: rule.location,
        notes: rule.notes,
        isVigil: rule.isVigil,
        status: "regular",
        overrideReason: null,
      });
    } else if (override.action === "cancel") {
      entries.push({
        id: `${rule.id}:${isoDate}:cancelled`,
        sourceRuleId: rule.id,
        overrideId: override.id,
        churchId: rule.churchId,
        date: isoDate,
        type: rule.type,
        title: override.title ?? rule.title,
        startTime: rule.startTime,
        endTime: rule.endTime,
        language: rule.language,
        location: rule.location,
        notes: rule.notes,
        isVigil: rule.isVigil,
        status: "cancelled",
        overrideReason: override.reason,
      });
    } else if (override.action === "modify") {
      entries.push({
        id: `${rule.id}:${isoDate}:modified`,
        sourceRuleId: rule.id,
        overrideId: override.id,
        churchId: override.churchId ?? rule.churchId,
        date: isoDate,
        type: override.type,
        title: override.title ?? rule.title,
        startTime: override.startTime ?? rule.startTime,
        endTime: override.endTime ?? rule.endTime,
        language: override.language ?? rule.language,
        location: override.location ?? rule.location,
        notes: rule.notes,
        isVigil: rule.isVigil,
        status: "modified",
        overrideReason: override.reason,
      });
    }
  }

  for (const added of addedOverrides) {
    entries.push({
      id: `override:${added.id}`,
      sourceRuleId: null,
      overrideId: added.id,
      churchId: added.churchId,
      date: isoDate,
      type: added.type,
      title: added.title ?? `Special ${capitalize(added.type)}`,
      startTime: added.startTime ?? "09:00",
      endTime: added.endTime,
      language: added.language ?? "English",
      location: added.location ?? "Main Church",
      notes: null,
      isVigil: false,
      status: "added",
      overrideReason: added.reason,
    });
  }

  return entries.toSorted((a, b) => a.startTime.localeCompare(b.startTime));
}
