// The weekly promise: "I'll go 4 days this week." Only gym visits count, and the crew can see it.
import { sql } from "./db";
import { allowed } from "./accounts";
import { daysWent, planOf, type Person } from "./club";
import { stateOf, weekOf, type ClubPlan } from "./club-rules";
import { addDays, plural, today } from "./rules";
import { Stop } from "./store";
type Who = Pick<Person, "id" | "member_id">;
export type PromiseCard = { which: "this" | "next"; target: number; done: number; least: number; most: number };

function room(plan: ClubPlan, went: Set<string>, week: string[], day: string) {
  const states = week.map((d) => stateOf(plan, went, d, day)), done = states.filter((s) => s === "went").length;
  return { done, most: done + states.filter((s) => s === "today" || s === "next").length };
}
// What the Today screen shows. On Sunday, next week can be promised too.
export async function promiseCards(personId: string, plan: ClubPlan, went: Set<string>, day: string): Promise<PromiseCard[]> {
  const week = weekOf(day), next = weekOf(addDays(week[6], 1)), rows = await sql`select week, days, made_on from club_promises where person_id = ${personId} and week in ${sql([week[0], next[0]])}`;
  const card = (which: "this" | "next", w: string[]): PromiseCard => { const r = rows.find((x) => x.week === w[0]), { done, most } = room(plan, went, w, day); return { which, target: r?.days ?? 0, done, most, least: Math.max(1, done, r && r.made_on !== day ? r.days : 0) }; };
  const now = card("this", week), cards = now.target || (now.most > now.done && day !== week[6]) ? [now] : [], later = card("next", next);
  return day === week[6] && later.most ? [...cards, later] : cards;
}
export async function setPromise(p: Who, which: "this" | "next", n: number, day = today()) {
  const plan = await planOf(p.id); if (!plan) throw new Stop("Add your gym plan first.");
  const { went } = await daysWent(p), c = (await promiseCards(p.id, plan, went, day)).find((x) => x.which === which);
  if (!c) throw new Stop(which === "next" ? "You can promise next week on Sunday." : "This week is over. Promise next week on Sunday.");
  if (!Number.isInteger(n) || n < 1 || n > c.most) throw new Stop(`You can promise up to ${plural(c.most, "day")}.`);
  if (c.target && n < c.target && c.least > n) throw new Stop("A promise can go up, but not down.");
  if (!(await allowed(`club-promise:${p.id}`, 30, 60))) throw new Stop("Too many changes. Please wait an hour.");
  const week = weekOf(which === "next" ? addDays(weekOf(day)[6], 1) : day)[0];
  await sql`insert into club_promises (person_id, week, days, made_on) values (${p.id}, ${week}, ${n}, ${day}) on conflict (person_id, week) do update set days = excluded.days where club_promises.made_on = ${day} or excluded.days >= club_promises.days`;
}
