import LunarLib from "lunar-javascript";

// ─── Types ─────────────────────────────────────────────────
export type CalendarType = "gregorian" | "lunar" | "persian";

export interface DateResult {
  type: CalendarType;
  year: number;
  /** 항상 1~12 (윤달 여부는 leap) */
  month: number;
  day: number;
  label: string;
  /** 음력 윤달 여부 */
  leap?: boolean;
  /** 부가 정보 (요일, 간지 등) */
  note?: string;
}

/** 사용자에게 보여 줄 수 있는 입력 오류 */
export class DateInputError extends Error {}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const GAN = "갑을병정무기경신임계";
const JI = "자축인묘진사오미신유술해";
const ANIMALS = ["쥐", "소", "호랑이", "토끼", "용", "뱀", "말", "양", "원숭이", "닭", "개", "돼지"];

/** 음력 연도의 간지와 띠: 2024 → "갑진년 · 용띠" */
export function ganzhi(lunarYear: number): string {
  const g = (((lunarYear - 4) % 10) + 10) % 10;
  const j = (((lunarYear - 4) % 12) + 12) % 12;
  return `${GAN[g]}${JI[j]}년 · ${ANIMALS[j]}띠`;
}

function weekday(y: number, m: number, d: number): string {
  return `${WEEKDAYS[new Date(y, m - 1, d).getDay()]}요일`;
}

export type OutputFormat =
  | "yyyy년 mm월 dd일"
  | "yyyy-mm-dd"
  | "yyyy/mm/dd"
  | "dd/mm/yyyy"
  | "mm/dd/yyyy";

// ─── Format helpers ──────────────────────────────────────────
export function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

export function formatDate(
  year: number,
  month: number,
  day: number,
  fmt: OutputFormat,
  label?: string,
  leap?: boolean
): string {
  const y = String(year);
  const m = pad2(month);
  const d = pad2(day);
  let s = "";
  switch (fmt) {
    case "yyyy년 mm월 dd일":
      s = `${y}년 ${m}월 ${d}일`;
      break;
    case "yyyy-mm-dd":
      s = `${y}-${m}-${d}`;
      break;
    case "yyyy/mm/dd":
      s = `${y}/${m}/${d}`;
      break;
    case "dd/mm/yyyy":
      s = `${d}/${m}/${y}`;
      break;
    case "mm/dd/yyyy":
      s = `${m}/${d}/${y}`;
      break;
  }
  if (leap) s += " (윤달)";
  return label ? `${label}: ${s}` : s;
}

// ─── Gregorian → Lunar (음력) ────────────────────────────────
export function gregorianToLunar(date: Date): DateResult {
  const lunar = LunarLib.Lunar.fromDate(date);
  const month = lunar.getMonth(); // 윤달이면 음수
  return {
    type: "lunar",
    year: lunar.getYear(),
    month: Math.abs(month),
    day: lunar.getDay(),
    label: "음력",
    leap: month < 0,
    note: ganzhi(lunar.getYear()),
  };
}

// ─── Gregorian → Persian (페르시아력 / 태양력) ────────────────
// jalaali-js dynamic import (it is CommonJS)
let jalaaliMod: typeof import("jalaali-js") | null = null;
async function loadJalaali() {
  if (jalaaliMod) return jalaaliMod;
  jalaaliMod = await import("jalaali-js");
  return jalaaliMod;
}

export async function gregorianToPersian(date: Date): Promise<DateResult> {
  const j = await loadJalaali();
  const r = j.toJalaali(date.getFullYear(), date.getMonth() + 1, date.getDate());
  return {
    type: "persian",
    year: r.jy,
    month: r.jm,
    day: r.jd,
    label: "페르시아력",
  };
}

// ─── Lunar → Gregorian ─────────────────────────────────────
export function lunarToGregorian(year: number, month: number, day: number, leap = false): DateResult {
  let solar;
  try {
    solar = LunarLib.Lunar.fromYmd(year, leap ? -month : month, day).getSolar();
  } catch {
    throw new DateInputError(
      leap ? `음력 ${year}년에는 윤${month}월이 없거나 ${day}일이 없습니다.` : `음력 ${year}년 ${month}월 ${day}일은 존재하지 않는 날짜입니다.`,
    );
  }
  return {
    type: "gregorian",
    year: solar.getYear(),
    month: solar.getMonth(),
    day: solar.getDay(),
    label: "양력",
    note: weekday(solar.getYear(), solar.getMonth(), solar.getDay()),
  };
}

// ─── Persian → Gregorian ────────────────────────────────────
export async function persianToGregorian(
  year: number,
  month: number,
  day: number
): Promise<DateResult> {
  const j = await loadJalaali();
  if (!j.isValidJalaaliDate(year, month, day)) {
    throw new DateInputError(`페르시아력 ${year}년 ${month}월 ${day}일은 존재하지 않는 날짜입니다.`);
  }
  const r = j.toGregorian(year, month, day);
  return {
    type: "gregorian",
    year: r.gy,
    month: r.gm,
    day: r.gd,
    label: "양력",
    note: weekday(r.gy, r.gm, r.gd),
  };
}

// ─── Unified convert ─────────────────────────────────────────
export interface ConvertInput {
  type: CalendarType;
  year: number;
  month: number;
  day: number;
  /** 음력 입력일 때 윤달 여부 */
  leap?: boolean;
}

export async function convertDate(input: ConvertInput): Promise<DateResult[]> {
  const { type, year, month, day, leap = false } = input;
  if (![year, month, day].every(Number.isInteger) || year < 1 || month < 1 || month > 12 || day < 1 || day > 31) {
    throw new DateInputError("년·월·일을 올바르게 입력하세요. (월 1~12, 일 1~31)");
  }
  const results: DateResult[] = [];

  if (type === "gregorian") {
    const d = new Date(year, month - 1, day);
    d.setFullYear(year); // 0~99년이 1900년대로 해석되는 것 방지
    if (d.getMonth() !== month - 1) throw new DateInputError(`양력 ${year}년 ${month}월 ${day}일은 존재하지 않는 날짜입니다.`);
    results.push({ type: "gregorian", year, month, day, label: "양력", note: weekday(year, month, day) });
    results.push(gregorianToLunar(d));
    results.push(await gregorianToPersian(d));
  } else if (type === "lunar") {
    const g = lunarToGregorian(year, month, day, leap);
    results.push({ type: "lunar", year, month, day, label: "음력", leap, note: ganzhi(year) });
    results.push(g);
    results.push(await gregorianToPersian(new Date(g.year, g.month - 1, g.day)));
  } else if (type === "persian") {
    const g = await persianToGregorian(year, month, day);
    results.push({ type: "persian", year, month, day, label: "페르시아력" });
    results.push(g);
    results.push(gregorianToLunar(new Date(g.year, g.month - 1, g.day)));
  }

  return results;
}
