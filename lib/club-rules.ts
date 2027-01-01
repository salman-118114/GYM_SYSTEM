// How a gym fee is split into days. Shared by the server and the screens; nothing here touches the database.
import { addDays, daysBetween } from "./rules";
export type ClubPlan = { fee: number; starts: string; ends: string; rest: number[]; counted_from: string; before: number };
export type DayState = "went" | "cut" | "today" | "rest" | "next" | "old" | "out";
export const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const weekday = (day: string) => new Date(day + "T00:00:00Z").getUTCDay();
export const days = (from: string, to: string) => Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => addDays(from, i));
// The last day of a plan of some months: 31 January plus 1 month ends on 27 or 28 February, not in March.
export function planEnd(starts: string, months: number) {
  const [y, m, d] = starts.split("-").map(Number), last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return addDays(new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10), -1);
}
const isRest = (p: ClubPlan, day: string) => p.rest.includes(weekday(day));
export const gymDays = (p: Pick<ClubPlan, "starts" | "ends" | "rest">) => days(p.starts, p.ends).filter((d) => !p.rest.includes(weekday(d))).length;

export function stateOf(p: ClubPlan, went: Set<string>, day: string, now: string): DayState {
  if (day < p.starts || day > p.ends) return "out";
  if (day < p.counted_from) return "old";
  if (went.has(day)) return "went";
  if (isRest(p, day)) return "rest";
  return day < now ? "cut" : day === now ? "today" : "next";
}
// Every gym day is worth the same part of the fee. Going uses that part. Missing the day cuts it, once the day is over.
export function tally(p: ClubPlan, went: Set<string>, now: string) {
  const all = days(p.starts, p.ends), total = gymDays(p), old = all.filter((d) => d < p.counted_from && !isRest(p, d)).length;
  let used = Math.min(p.before, old), missed = old - used, visits = p.before, streak = 0;
  for (const d of all) {
    const s = stateOf(p, went, d, now);
    if (s === "went") { visits++; streak++; if (!isRest(p, d)) used++; }
    else if (s === "cut") { missed++; streak = 0; }
  }
  const part = (n: number) => Math.round((p.fee * n) / total), cut = part(missed), usedMoney = part(used + missed) - cut;
  return { total, used, missed, visits, streak, perDay: Math.max(1, part(1)), cut, usedMoney, left: p.fee - cut - usedMoney, daysLeft: total - used - missed, perVisit: visits ? Math.round(p.fee / visits) : null, nextVisit: Math.round(p.fee / (visits + 1)), over: now > p.ends, early: now < p.starts };
}
