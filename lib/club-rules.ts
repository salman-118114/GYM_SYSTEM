// How a gym fee is split into days. Shared by the server and the screens; nothing here touches the database.
import { addDays, daysBetween } from "./rules";
export type ClubPlan = { fee: number; starts: string; ends: string; rest: number[]; counted_from: string; before: number };
export type DayState = "went" | "cut" | "today" | "rest" | "next" | "old" | "out" | "won";
// What wins a missed day back on a rest day, and for how long.
export const MOVES = { walk: { name: "Walk", did: "walk", minutes: 30 }, run: { name: "Light run", did: "light run", minutes: 15 }, room: { name: "Room workout", did: "room workout", minutes: 20 } };
export type MoveKind = keyof typeof MOVES;
const NONE = new Set<string>();
export const WEEK = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const weekday = (day: string) => new Date(day + "T00:00:00Z").getUTCDay();
export const days = (from: string, to: string) => Array.from({ length: Math.max(0, daysBetween(from, to) + 1) }, (_, i) => addDays(from, i));
// The last day of a plan of some months: 31 January plus 1 month ends on 27 or 28 February, not in March.
export function planEnd(starts: string, months: number) {
  const [y, m, d] = starts.split("-").map(Number), last = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return addDays(new Date(Date.UTC(y, m - 1 + months, Math.min(d, last))).toISOString().slice(0, 10), -1);
}
// Monday to Sunday.
export const weekOf = (day: string) => { const monday = addDays(day, -((weekday(day) + 6) % 7)); return days(monday, addDays(monday, 6)); };
const isRest = (p: ClubPlan, day: string) => p.rest.includes(weekday(day));
export const gymDays = (p: Pick<ClubPlan, "starts" | "ends" | "rest">) => days(p.starts, p.ends).filter((d) => !p.rest.includes(weekday(d))).length;

export function stateOf(p: ClubPlan, went: Set<string>, day: string, now: string, moved = NONE): DayState {
  if (day < p.starts || day > p.ends) return "out";
  if (day < p.counted_from) return "old";
  if (went.has(day)) return "went";
  if (isRest(p, day)) return moved.has(day) ? "won" : "rest";
  return day < now ? "cut" : day === now ? "today" : "next";
}
// Gym days missed in a row up to yesterday. Any visit or rest-day move ends the run.
export function awayFor(p: ClubPlan, went: Set<string>, now: string, moved = NONE) {
  let missed = 0, since = ""; if (stateOf(p, went, now, now, moved) === "went") return { missed, since };
  for (let d = addDays(now, -1); ; d = addDays(d, -1)) { const s = stateOf(p, went, d, now, moved); if (s === "cut") { missed++; since = d; } else if (s !== "rest") return { missed, since }; }
}
// Every gym day is worth the same part of the fee. Going uses that part. Missing the day cuts it, once the day is over.
export function tally(p: ClubPlan, went: Set<string>, now: string, moved = NONE) {
  const all = days(p.starts, p.ends), total = gymDays(p), old = all.filter((d) => d < p.counted_from && !isRest(p, d)).length;
  let used = Math.min(p.before, old), missed = old - used, visits = p.before, streak = 0, extra = 0;
  for (const d of all) {
    const s = stateOf(p, went, d, now, moved);
    if (s === "went") { visits++; streak++; if (isRest(p, d)) extra++; else used++; }
    else if (s === "won") extra++;
    else if (s === "cut") { missed++; streak = 0; }
  }
  const part = (n: number) => Math.round((p.fee * n) / total), won = Math.min(extra, missed), lost = missed - won, cut = part(lost), usedMoney = part(used + missed) - cut;
  // `won`: missed days won back by moving on a rest day, or by going to the gym on one. `lost`: still cut.
  return { total, used, missed, won, lost, visits, streak, perDay: Math.max(1, part(1)), cut, usedMoney, left: p.fee - cut - usedMoney, daysLeft: total - used - missed, perVisit: visits ? Math.round(p.fee / visits) : null, nextVisit: Math.round(p.fee / (visits + 1)), over: now > p.ends, early: now < p.starts };
}
