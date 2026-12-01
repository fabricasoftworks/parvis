import * as Effect from "effect/Effect";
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

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

export const parseIsoDateEffect = Effect.fn("schedule.parseIsoDate")(function* (isoDate: string) {
  const match = ISO_DATE_RE.exec(isoDate);
  if (match === null) {
    return yield* new InvalidIsoDateError({ input: isoDate });
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
});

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
  const christmasDow = christmas.getUTCDay();
  const fourthSundayOffset = christmasDow === 0 ? 7 : christmasDow;
  return addDays(`${year}-12-25`, -(fourthSundayOffset + 21));
}

function getBaptismOfTheLord(year: number): string {
  const epiphany = parseIsoDate(`${year}-01-06`);
  const dow = epiphany.getUTCDay();
  const daysUntilSunday = dow === 0 ? 7 : 7 - dow;
  return addDays(`${year}-01-06`, daysUntilSunday);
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
  const firstAdvent = getFirstSundayOfAdvent(year);
  const gaudeteSunday = addDays(firstAdvent, 14);
  const laetareSunday = addDays(easter, -21);
  const baptismOfTheLord = getBaptismOfTheLord(year);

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
