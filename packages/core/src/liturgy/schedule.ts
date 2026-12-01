import * as Effect from "effect/Effect";
import type { ScheduleOverride, ScheduleRule, ScheduleType } from "../db/schema.ts";
import { InvalidIsoDateError } from "../errors.ts";

export type LiturgicalSeason =
  | "advent"
  | "christmas"
  | "ordinary_time"
  | "lent"
  | "triduum"
  | "easter";

export type LiturgicalColor = "violet" | "white" | "green" | "red" | "rose";

export interface LiturgicalDayInfo {
  readonly date: string;
  readonly season: LiturgicalSeason;
  readonly seasonLabel: string;
  readonly color: LiturgicalColor;
  readonly observance: string | null;
  readonly isHolyDayOfObligation: boolean;
}

export interface EffectiveScheduleEntry {
  readonly id: string;
  readonly sourceRuleId: string | null;
  readonly overrideId: string | null;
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

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Parse an ISO calendar date ("YYYY-MM-DD") into a UTC Date at noon as an Effect
 * with a typed InvalidIsoDateError channel.
 */
export const parseIsoDateEffect = Effect.fn("liturgy.parseIsoDate")(function* (isoDate: string) {
  const match = ISO_DATE_RE.exec(isoDate);
  if (match === null) {
    return yield* new InvalidIsoDateError({ input: isoDate });
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
});

/**
 * Parse an ISO calendar date ("YYYY-MM-DD") into a UTC Date at noon
 * so timezone/DST shifts never move the calendar day.
 */
export function parseIsoDate(isoDate: string): Date {
  const match = ISO_DATE_RE.exec(isoDate);
  if (match === null) {
    throw new InvalidIsoDateError({ input: isoDate });
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
}

export function formatIsoDate(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function addDays(isoDate: string, days: number): string {
  const d = parseIsoDate(isoDate);
  d.setUTCDate(d.getUTCDate() + days);
  return formatIsoDate(d);
}

/**
 * Anonymous Gregorian algorithm (Computus) for Easter Sunday.
 */
export function getEasterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * First Sunday of Advent: Sunday nearest to Nov 30 (between Nov 27 and Dec 3).
 */
export function getFirstSundayOfAdvent(year: number): string {
  const christmas = parseIsoDate(`${year}-12-25`);
  const christmasDow = christmas.getUTCDay(); // 0=Sun..6=Sat
  const fourthSundayOffset = christmasDow === 0 ? 7 : christmasDow;
  return addDays(`${year}-12-25`, -(fourthSundayOffset + 21));
}

/**
 * Determine the Catholic liturgical season, color, and major fixed/movable solemnities
 * for a given ISO date (General Roman Calendar / USCCB baseline).
 */
export function getLiturgicalDayInfo(isoDate: string): LiturgicalDayInfo {
  const date = parseIsoDate(isoDate);
  const year = date.getUTCFullYear();
  const mmdd = isoDate.slice(5);

  const easter = getEasterSunday(year);
  const ashWednesday = addDays(easter, -46);
  const palmSunday = addDays(easter, -7);
  const holyThursday = addDays(easter, -3);
  const goodFriday = addDays(easter, -2);
  const holySaturday = addDays(easter, -1);
  const ascension = addDays(easter, 39);
  const pentecost = addDays(easter, 49);
  const gaudeteSunday = addDays(getFirstSundayOfAdvent(year), 14);
  const laetareSunday = addDays(easter, -21);
  const firstAdvent = getFirstSundayOfAdvent(year);
  const baptismOfTheLord = getBaptismOfTheLord(year);

  // Determine base season & liturgical color
  let season: LiturgicalSeason = "ordinary_time";
  let seasonLabel = "Ordinary Time";
  let color: LiturgicalColor = "green";

  if (isoDate >= firstAdvent && isoDate < `${year}-12-25`) {
    season = "advent";
    seasonLabel = "Advent";
    color = isoDate === gaudeteSunday ? "rose" : "violet";
  } else if (isoDate >= `${year}-12-25` || isoDate <= baptismOfTheLord) {
    season = "christmas";
    seasonLabel = "Christmas Season";
    color = "white";
  } else if (isoDate >= ashWednesday && isoDate < holyThursday) {
    season = "lent";
    seasonLabel = "Lent";
    color = isoDate === palmSunday ? "red" : isoDate === laetareSunday ? "rose" : "violet";
  } else if (isoDate >= holyThursday && isoDate <= holySaturday) {
    season = "triduum";
    seasonLabel = "Sacred Paschal Triduum";
    color = isoDate === goodFriday ? "red" : "white";
  } else if (isoDate >= easter && isoDate <= pentecost) {
    season = "easter";
    seasonLabel = "Easter Season";
    color = isoDate === pentecost ? "red" : "white";
  }

  // Major solemnities & holy days of obligation (USCCB baseline)
  let observance: string | null = null;
  let isHolyDayOfObligation = false;

  if (mmdd === "01-01") {
    observance = "Solemnity of Mary, Mother of God";
    isHolyDayOfObligation = true;
    color = "white";
  } else if (mmdd === "08-15") {
    observance = "Assumption of the Blessed Virgin Mary";
    isHolyDayOfObligation = true;
    color = "white";
  } else if (mmdd === "11-01") {
    observance = "Solemnity of All Saints";
    isHolyDayOfObligation = true;
    color = "white";
  } else if (mmdd === "12-08") {
    observance = "Solemnity of the Immaculate Conception";
    isHolyDayOfObligation = true;
    color = "white";
  } else if (mmdd === "12-25") {
    observance = "Nativity of the Lord (Christmas)";
    isHolyDayOfObligation = true;
    color = "white";
  } else if (isoDate === ashWednesday) {
    observance = "Ash Wednesday";
  } else if (isoDate === palmSunday) {
    observance = "Palm Sunday of the Passion of the Lord";
  } else if (isoDate === holyThursday) {
    observance = "Holy Thursday";
  } else if (isoDate === goodFriday) {
    observance = "Good Friday of the Passion of the Lord";
  } else if (isoDate === easter) {
    observance = "Easter Sunday of the Resurrection of the Lord";
  } else if (isoDate === ascension) {
    observance = "Solemnity of the Ascension of the Lord";
    isHolyDayOfObligation = true;
    color = "white";
  } else if (isoDate === pentecost) {
    observance = "Pentecost Sunday";
    color = "red";
  } else if (isoDate === gaudeteSunday) {
    observance = "Gaudete Sunday (Third Sunday of Advent)";
  } else if (isoDate === laetareSunday) {
    observance = "Laetare Sunday (Fourth Sunday of Lent)";
  }

  return {
    date: isoDate,
    season,
    seasonLabel,
    color,
    observance,
    isHolyDayOfObligation,
  };
}

function getBaptismOfTheLord(year: number): string {
  // Sunday after Jan 6 (Epiphany) — simplified General Roman Calendar calculation
  const epiphany = parseIsoDate(`${year}-01-06`);
  const dow = epiphany.getUTCDay();
  const daysUntilSunday = dow === 0 ? 7 : 7 - dow;
  return addDays(`${year}-01-06`, daysUntilSunday);
}

/**
 * Resolve the exact effective schedule for a specific calendar date by applying
 * date-specific overrides (add / modify / cancel) onto active recurring rules.
 */
export function resolveEffectiveSchedule(
  isoDate: string,
  rules: readonly ScheduleRule[],
  overrides: readonly ScheduleOverride[],
  filterType?: ScheduleType,
): EffectiveScheduleEntry[] {
  const dayOfWeek = parseIsoDate(isoDate).getUTCDay();
  const dayOverrides = overrides.filter(
    (o) => o.date === isoDate && (!filterType || o.type === filterType),
  );

  const overrideByRuleId = new Map<string, ScheduleOverride>();
  const addedOverrides: ScheduleOverride[] = [];

  for (const override of dayOverrides) {
    if (override.action === "add") {
      addedOverrides.push(override);
    } else if (override.replacesRuleId) {
      overrideByRuleId.set(override.replacesRuleId, override);
    }
  }

  const entries: EffectiveScheduleEntry[] = [];

  const matchingRules = rules.filter(
    (r) => r.isActive && r.dayOfWeek === dayOfWeek && (!filterType || r.type === filterType),
  );

  for (const rule of matchingRules) {
    const override = overrideByRuleId.get(rule.id);
    if (!override) {
      entries.push({
        id: `${rule.id}:${isoDate}`,
        sourceRuleId: rule.id,
        overrideId: null,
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

export function formatTime12Hour(time24: string): string {
  const [rawH, rawM] = time24.split(":");
  const h = Number(rawH ?? 0);
  const m = String(Number(rawM ?? 0)).padStart(2, "0");
  const period = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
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

function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1);
}
